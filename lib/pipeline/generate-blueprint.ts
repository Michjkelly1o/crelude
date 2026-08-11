/**
 * **Split pipeline** (three OpenAI `json_schema` calls + server assembly):
 * 1. **Step A** â€” scope, `requested_tools_raw` / `requested_capabilities_raw`; server builds `canonical_stack`.
 * 2. **Step B** â€” `hero_metrics` + narrative `breakdown_markdown` (no Financial/Stack body).
 * 3. **Server** â€” [`injectAssembledStackSections`](./assemble-markdown.ts) appends catalog-backed Financial Forecast + Recommended Stack.
 * 4. **Step C** â€” `workflow_graph` (labels aligned to stack).
 *
 * On failure (`{ ok: false }`):
 * - **`zod`** â€” A/B/C output failed our Zod parse, or valid request with empty `canonical_stack`.
 * - **`merge`** â€” Merged `TechBlueprintResponse` failed `techBlueprintResponseSchema` (rare).
 *
 * The app `api/generate` route maps a failed run to **422** + `OUTPUT_INVALID` (see route file header comment for other codes).
 */

import { z } from 'zod';

import {
  displayLabelsForRequestedToolsRaw,
  filterRequestedToolsRawAgainstUserPrompt,
  pruneDroppedToolsCoveredByStack,
  resolveRequestedToolsRaw,
  supplementRequestedToolsRawFromPrompt,
  type RequestedToolResolutionTrace,
} from '@/lib/catalog/normalize-stack';
// Server-only: this file is the LLM pipeline and reads `estimatedCost`
// for the MVP-cost roll-up (computeTotalMvpCost). Other call sites here
// only need slim fields, but a single import path keeps the diff
// minimal — `getToolByIdFull` is a strict superset.
import { getToolByIdFull as getToolById } from '@/lib/catalog/lookup-server';
import { recordResolutionTrace } from '@/lib/catalog/telemetry';
import { recommendCatalogStack } from '@/lib/pipeline/recommend-stack';
import { buildUserMessage } from '@/lib/ai-prompts';
import { AIAbortedError, AIStructuredError, generateStructured } from '@/lib/ai';
import { normalizeDependencySlot } from '@/lib/workflow-contract';
import {
  architectAdvisoryFieldSchema,
  heroMetricsSchema,
  techBlueprintResponseSchema,
  workflowGraphSchema,
} from '@/lib/schemas/blueprint';
import {
  canonicalStackArraySchema,
  type CanonicalStackEntry,
  isCatalogStackIdEntry,
} from '@/lib/schemas/project-plan';
import type { TechBlueprintResponseParsed } from '@/lib/schemas/blueprint';

import { appendOptionalArchitectPolish, composeDeterministicArchitectNote } from './architect-note';
import { lintBreakdownNarrative } from './narrative-lint';
import { assertStackExplainable } from './architect-invariants';
import { evaluateArchitectRules } from './architect-rules';
import type { ArchitectRuleEvent } from './rule-events';
import { formatForecastUsd, injectAssembledStackSections, stripEmDashes } from './assemble-markdown';
import {
  PIPELINE_STEP_A_SYSTEM,
  PIPELINE_STEP_B_SYSTEM,
  PIPELINE_STEP_C_SYSTEM,
} from './prompts';
import {
  PIPELINE_STEP_A_JSON_SCHEMA,
  PIPELINE_STEP_B_JSON_SCHEMA,
  PIPELINE_STEP_C_JSON_SCHEMA,
} from './response-schemas';

/** Step A model output before server-side resolution to `canonical_stack`. */
const pipelineStepARawResponseSchema = z
  .object({
    is_valid_architecture_request: z.boolean(),
    blueprint_title: z.union([z.string().max(200), z.null()]),
    rejection_message: z.union([z.string().max(8_000), z.null()]),
    // Phase 8.1 — explicit reason enum. Optional + default null so older
    // pre-deployment Step A outputs (or non-strict providers that omit it)
    // still parse; the force-valid logic treats absent === 'ambiguous'.
    rejection_reason: z
      .union([z.enum(['out_of_scope', 'unsafe', 'ambiguous']), z.null()])
      .optional()
      .default(null),
    architect_advisory: z.union([z.string().max(2_000), z.null()]),
    dropped_user_tools: z.array(z.string().max(200)).max(40),
    requested_tools_raw: z.array(z.string().max(200)).max(64),
    requested_capabilities_raw: z.array(z.string().max(120)).max(40),
  })
  // Audit § 3.5 — enforce the prose contract: when `is_valid: false`,
  // `rejection_reason` MUST be one of the enum values, never null.
  // The downstream rescue path branches on the reason; a null value
  // there means the LLM ignored the prompt. Failing validation forces
  // a repair-message retry where the model must commit to a reason.
  .superRefine((data, ctx) => {
    if (data.is_valid_architecture_request === false && data.rejection_reason === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['rejection_reason'],
        message:
          'rejection_reason MUST be one of "out_of_scope" | "unsafe" | "ambiguous" when is_valid_architecture_request is false — pick the closest fit; null is not permitted on the reject path.',
      });
    }
  });

const pipelineStepAResponseSchema = pipelineStepARawResponseSchema.extend({
  canonical_stack: canonicalStackArraySchema,
});

const pipelineStepBWorkflowPlanItemSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  // Audit § 2.9 — was `z.union([z.string(), z.null()])`. Null intents
  // let Step C fabricate vague subtexts. Required string now; the
  // existing repair-message loop will prompt the model to re-emit the
  // workflow_plan with intents when it forgets.
  intent: z.string().min(1).max(500),
  node_type: z.enum(['input', 'process', 'output', 'decision']),
  /**
   * Semantic labels for the two outgoing branches of a `decision` node.
   * Only meaningful when `node_type === 'decision'`; ignored on every
   * other type. `forward` rides the main path to the next planned
   * step, `alt` rides the short-circuit to the OUTPUT node.
   *
   * Optional + nullable for two reasons:
   *   1. **Strict-schema compat** — OpenAI/DeepSeek strict mode requires
   *      every property to be in `required`, so we type it as
   *      `object | null` on the JSON-schema side and let the LLM emit
   *      `null` for non-decision items.
   *   2. **Backwards compat** — Step B outputs cached before this
   *      field shipped (the L2 cache on `blueprints.step_b_cache`) still
   *      parse cleanly with this missing.
   *
   * `enforceFlowEdges` reads these and falls back to "Yes" / "No" when
   * the label is null/undefined/blank — see lines 420-490.
   */
  decision_labels: z
    .object({
      forward: z.string().min(1).max(24),
      alt: z.string().min(1).max(24),
    })
    .nullish(),
});

/**
 * Phase 6.3 — explicit slot assignment per tool. Step B nominates one slot
 * per CANONICAL_STACK tool ("Stripe → payment", "Supabase → storage"); Step C
 * reads these instead of guessing from tool names. Optional because:
 *  (a) backwards-compat: a cached Step B output from before this field shipped
 *      is still parseable.
 *  (b) some tools (Supabase = storage OR auth) legitimately serve multiple
 *      slots — Step C is allowed to override the suggestion at the step where
 *      the tool plays the other role.
 */
const pipelineStepBToolSlotAssignmentSchema = z.object({
  tool_id: z.string(),
  slot: z.enum(['model', 'memory', 'vector', 'tool', 'storage', 'payment', 'auth', 'integration', 'other']),
});

export type PipelineStepBToolSlotAssignment = z.infer<typeof pipelineStepBToolSlotAssignmentSchema>;

const pipelineStepBResponseSchema = z.object({
  hero_metrics: heroMetricsSchema,
  tool_justifications: z.array(z.object({
    tool_id: z.string(),
    justification: z.string(),
  })).default([]),
  breakdown_markdown: z.string().min(1).max(80_000),
  architect_advisory: architectAdvisoryFieldSchema,
  workflow_plan: z.array(pipelineStepBWorkflowPlanItemSchema).max(50).optional().default([]),
  tool_slot_assignments: z.array(pipelineStepBToolSlotAssignmentSchema).max(40).optional().default([]),
});

type WorkflowPlanItem = z.infer<typeof pipelineStepBWorkflowPlanItemSchema>;

/** Intermediate Step C output â€” primary nodes with tools_used; compiled before final validation. */
const stepCToolUsedSchema = z.object({
  catalog_id: z.union([z.string().min(1).max(200), z.null()])
    .optional()
    .transform((v) => v ?? null),
  custom_name: z.union([z.string().min(1).max(200), z.null()])
    .optional()
    .transform((v) => v ?? null),
  slot: z.string().min(1).max(50),
});

const stepCIntermediateNodeSchema = z.object({
  id: z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/),
  position: z.object({ x: z.number(), y: z.number() }).optional().default({ x: 0, y: 0 }),
  data: z.object({
    label: z.string().min(1).max(400),
    subtext: z.union([z.string().max(2_000), z.null(), z.undefined()]).transform((s) => s ?? ''),
  }),
  type: z.enum(['input', 'default', 'output', 'decision', 'process']),
  tools_used: z.array(stepCToolUsedSchema).optional().default([]),
});

export const stepCIntermediateSchema = z
  .object({
    workflow_graph: z.object({
      nodes: z.array(stepCIntermediateNodeSchema).max(50),
      flow_edges: z.array(z.object({
        id: z.string().min(1).max(80),
        source: z.string().min(1).max(80),
        target: z.string().min(1).max(80),
        animated: z.boolean(),
        label: z.union([z.string().max(200), z.null()]),
      })).max(75).optional().default([]),
    }),
  })
  // Audit § 1.2 — reject Step C outputs that ship floating phases.
  // Every primary node with `type ∈ {process, default}` MUST carry at
  // least one tool in `tools_used`. `input` / `output` are entry-exit
  // markers and `decision` is the documented "no tools" type, so those
  // three are exempt.
  //
  // Without this guard the renderer drew a labelled phase with no logos
  // and no branching — readers parsed it as "incomplete blueprint."
  // Failing validation here flips the response into the retry path, where
  // the inferred repair hint (see `inferRepairHint` for the
  // 'tools_used' / 'at least one tool' branch) tells the model exactly
  // how to recover.
  .superRefine((data, ctx) => {
    const nodes = data.workflow_graph.nodes;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if ((n.type === 'process' || n.type === 'default') && n.tools_used.length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['workflow_graph', 'nodes', i, 'tools_used'],
          message: `node "${n.id}" (type=${n.type}) must have at least one tool in tools_used, or be reclassified as a decision node — every workflow step must be backed by a catalog tool`,
        });
      }
    }
  });

/**
 * Compiles the Step C intermediate graph into a final WorkflowGraph.
 *
 * For each primary node's `tools_used` array:
 * 1. Looks up the canonical display label from the stack.
 * 2. Creates a `role: "tool"` WorkflowNode.
 * 3. Creates a `kind: "dependency"` WorkflowEdge (tool → primary).
 * 4. Strips `tools_used` so the final graph matches `workflowGraphSchema`.
 */

/**
 * Enforces the structural contract of a workflow plan after Step B:
 * - Exactly ONE `input` node — always the FIRST entry.
 * - Exactly ONE `output` node — always the LAST entry.
 * - All middle nodes become `process` (or stay `decision`).
 * This prevents the LLM from tagging a mid-flow node as `output`.
 */
function sanitizeWorkflowPlan(plan: WorkflowPlanItem[]): WorkflowPlanItem[] {
  if (plan.length === 0) {
    // Fallback if LLM omits the workflow plan completely
    return [
      { id: 'input', title: 'User Input', intent: 'Collect initial requirements.', node_type: 'input' },
      { id: 'output', title: 'Output Result', intent: 'Deliver final results to the user.', node_type: 'output' }
    ];
  }
  return plan.map((item, idx) => {
    if (idx === 0) return { ...item, node_type: 'input' as const };
    if (idx === plan.length - 1) return { ...item, node_type: 'output' as const };
    // Middle nodes: decision stays decision, anything else → process
    const midType = item.node_type === 'decision' ? 'decision' as const : 'process' as const;
    return { ...item, node_type: midType };
  });
}

/**
 * Phase rank constants for deterministic architectural ordering.
 *
 * Phases (lower = earlier in the flow):
 *  0  - INPUT           (always first — locked)
 *  1  - AUTH            (authentication / identity verification)
 *  2  - PAYMENT_GATE    (billing check before premium features)
 *  3  - DATA_COLLECT    (web scraping / data ingestion — feeds into AI)
 *  4  - AI_FEATURE      (LLM inference / core processing / content generation)
 *  5  - STORAGE         (persist results to database)
 *  6  - INTEGRATION     (sync to external systems / automation triggers)
 *  7  - OBSERVE         (monitoring, analytics, deploy hooks)
 *  8  - NOTIFICATION    (email / SMS / push — always near the end)
 *  9  - OUTPUT          (always last — locked)
 * 99  - UNKNOWN         (no keyword match — preserve original order among unknowns)
 */
type PhaseRank = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 99;

/**
 * Phase 8.2 — multilingual phase classifier.
 *
 * The Step B prompt instructs the LLM to ALWAYS emit `workflow_plan.id`
 * + `title` in English snake_case / Title Case regardless of input
 * language. The regex below is the DEFENSE-IN-DEPTH fallback: if the
 * LLM does produce a non-English title (DeepSeek occasionally does on
 * pure non-English prompts), the keyword set still catches the most
 * common European + Bahasa Indonesia phrasings so `enforceArchitecturalOrder`
 * keeps producing the right phase order.
 *
 * Adding a language: append vocabulary inline to each rule's regex.
 * Vocabularies stay flat / regex-friendly; we don't lemmatize, we just
 * enumerate the noun/verb stems users actually type. The order of rules
 * matters (payment comes before AI to avoid 'process'-in-'payment
 * processing' false-positives) — keep that invariant.
 */
function classifyStepPhase(item: WorkflowPlanItem): PhaseRank {
  // Locked positions
  if (item.node_type === 'input') return 0;
  if (item.node_type === 'output') return 9;

  // Combine all text signals for keyword matching
  const text = `${item.id} ${item.title} ${item.intent ?? ''}`.toLowerCase();

  // AUTH — must happen before anything else
  // EN: auth/login/signup/verify/session/credential/identity/register/onboard
  // ES: autenticar/inicio/sesión/registro/credencial
  // FR: authentification/connexion/inscription/identifiant/session
  // DE: anmelden/anmeldung/registrierung/sitzung
  // PT: autenticar/login/cadastro/sessão/registro
  // ID: masuk/daftar/autentikasi/sesi
  if (/\b(auth\w*|login|sign.?up|sign.?in|authenticat\w*|verif\w*|session|credential|identity|register|onboard|autentic\w*|sesi[oó]n|inicio|conexi[oó]n|inscription|connexion|anmelden|anmeldung|registrierung|sitzung|cadastro|sess[aã]o|masuk|daftar|sesi)\b/.test(text)) return 1;

  // PAYMENT / SUBSCRIPTION GATE — before premium features
  // EN: payment/billing/checkout/subscription/gate/paywall
  // ES: pago/cobro/suscripción/facturación
  // FR: paiement/abonnement/facturation/caisse
  // DE: zahlung/abonnement/abrechnung/kasse
  // PT: pagamento/assinatura/cobrança/checkout
  // ID: pembayaran/langganan/tagihan/transaksi
  if (/\b(payment|billing|checkout|subscription|stripe|lemon[\s-]?squee?z|paddle|pay(?:ment|wall|gate)?|purchase|tier|upgrade|gate|paywall|monetiz|revenue|pago|cobro|suscripci[oó]n|facturaci[oó]n|paiement|abonnement|facturation|caisse|zahlung|abonnement|abrechnung|kasse|pagamento|assinatura|cobran[çc]a|pembayaran|langganan|tagihan|transaksi)\b/.test(text)) return 2;

  // DATA COLLECTION / SCRAPING — feeds the AI
  // EN: scrape/crawl/collect/ingest/fetch/extract/harvest
  // ES/PT: recolectar/recoleção/extraer
  // FR: collecter/extraire/récolter
  // DE: sammeln/erfassen/abrufen
  // ID: kumpulkan/ambil/pengumpulan
  if (/\b(scrape|scraping|crawl|crawling|collect|ingest|fetch.?data|data.?collect|extract|harvest|apify|firecrawl|recolect\w*|recole[çc][aã]o|extraer|extra[ií]r|colectar|coletar|collecter|extraire|r[eé]colter|sammeln|erfassen|abrufen|kumpulkan|ambil|pengumpulan)\b/.test(text)) return 3;

  // AI / LLM / CORE FEATURE PROCESSING
  // EN: ai/generate/llm/model/inference/analyze/transform
  // ES: generar/inferencia/análisis
  // FR: générer/inférence/analyse
  // DE: generieren/analysieren/erzeugen
  // PT: gerar/inferência/análise
  // ID: hasilkan/buat/analisis
  if (/\b(ai|generat\w*|llm|model|inference|content.?plan|content.?creat\w*|gpt|deepseek|openai|anthropic|claude|gemini|completion|predict|build.?content|analyz|transform|caption|hashtag|post.?idea|suggest|recommend|compose|draft|craft|generar|inferencia|an[aá]lisis|g[eé]n[eé]rer|inf[eé]rence|analyse|generieren|analysieren|erzeugen|gerar|infer[eê]ncia|an[aá]lise|hasilkan|menganalisis|analisis|buat)\b/.test(text)) return 4;

  // STORAGE / DATABASE
  // EN: store/save/persist/database/record/cache
  // ES/PT: almacenar/guardar/persistir/base de datos
  // FR: stocker/enregistrer/base de données
  // DE: speichern/datenbank/ablegen
  // ID: simpan/database/penyimpanan
  if (/\b(store|storage|save|persist|database|db|airtable|supabase|record|insert|write|cache|archive|index|almacen\w*|guardar|persistir|base.?de.?datos|stocker|enregistrer|base.?de.?donn[eé]es|speichern|datenbank|ablegen|armazenar|salvar|simpan|penyimpanan|basis.?data)\b/.test(text)) return 5;

  // INTEGRATION / AUTOMATION / WEBHOOKS
  // EN: integrate/automate/sync/webhook/trigger/connect
  // ES: integrar/automatizar/sincronizar/desencadenar
  // FR: intégrer/automatiser/synchroniser/déclencher
  // DE: integrieren/automatisieren/synchronisieren/auslösen
  // PT: integrar/automatizar/sincronizar/disparar
  // ID: integrasi/otomatisasi/sinkronisasi/pemicu
  if (/\b(integrat\w*|automat\w*|sync|webhook|zapier|n8n|make\.?com|trigger|workflow|connect|dispatch|orchestrat\w*|integr\w*|automatiz\w*|sincroniz\w*|desencaden\w*|int[eé]grer|automatiser|synchroniser|d[eé]clencher|integrieren|automatisieren|synchronisieren|ausl[oö]sen|integrasi|otomatisasi|sinkronisasi|pemicu)\b/.test(text)) return 6;

  // OBSERVE / MONITORING / DEPLOY
  // EN: monitor/analytics/observability/log/deploy/metric/track
  // ES: monitorear/analítica/observabilidad/registro/desplegar
  // FR: surveiller/analyser/observer/journal/déployer
  // DE: überwachen/analyse/protokoll/bereitstellen
  // PT: monitorar/análise/observabilidade/registro/implantar
  // ID: pantau/analitik/log/penerapan
  if (/\b(monitor|analyt|observ|log|sentry|deploy|ci.?cd|release|metric|track|dashboar|monitorear|anal[ií]tica|observabilidad|registro|despleg\w*|surveiller|analyser|observer|journal|d[eé]ployer|[uü]berwachen|analyse|protokoll|bereitstellen|monitorar|an[aá]lise|observabilidade|implant\w*|pantau|analitik|penerapan)\b/.test(text)) return 7;

  // NOTIFICATION / DELIVERY — always near the end
  // EN: notify/email/send/alert/message
  // ES: notificar/correo/enviar/alerta
  // FR: notifier/courriel/envoyer/alerte
  // DE: benachrichtigen/e-mail/senden/warnung
  // PT: notificar/correio/enviar/alerta
  // ID: notifikasi/kirim/email/peringatan
  if (/\b(notif\w*|email|send(?:ing)?|alert|message|resend|sendgrid|twilio|sms|push|deliver\w*|mail|dispatch|notific\w*|correo|enviar|alerta|notifier|courriel|envoyer|alerte|benachrichtigen|senden|warnung|notificar|correio|notifikasi|kirim|peringatan)\b/.test(text)) return 8;

  // Unknown — preserve relative position
  return 99;
}

/**
 * Deterministically reorders `workflow_plan` middle steps to enforce correct
 * SaaS architectural phase ordering. INPUT (first) and OUTPUT (last) are
 * always preserved. Steps with the same phase rank keep their LLM-generated
 * relative order (stable sort). Payment steps are promoted to `decision` node
 * type since they act as a subscription/access gate.
 *
 * Handles current 10 categories + upcoming core_dev_tools & data_and_scraping.
 */
function enforceArchitecturalOrder(plan: WorkflowPlanItem[]): WorkflowPlanItem[] {
  if (plan.length <= 2) return plan; // only input + output, nothing to reorder

  const first = { ...plan[0], node_type: 'input' as const };
  const last = { ...plan[plan.length - 1], node_type: 'output' as const };
  const middle = plan.slice(1, plan.length - 1);

  // Assign phase rank + preserve original index for stable sort
  const ranked = middle.map((item, originalIndex) => ({
    item,
    rank: classifyStepPhase(item),
    originalIndex,
  }));

  // Stable sort: primary key = rank, secondary key = originalIndex
  ranked.sort((a, b) =>
    a.rank !== b.rank ? a.rank - b.rank : a.originalIndex - b.originalIndex
  );

  // Promote payment/gate steps to decision node type
  const reordered = ranked.map(({ item }) => {
    const isPaymentStep = classifyStepPhase(item) === 2;
    if (isPaymentStep && item.node_type !== 'decision') {
      return { ...item, node_type: 'decision' as const };
    }
    return item;
  });

  const result = [first, ...reordered, last];

  // Log reordering for debugging (only when order changed)
  const originalOrder = plan.map((s) => s.id).join('→');
  const newOrder = result.map((s) => s.id).join('→');
  if (originalOrder !== newOrder) {
    console.info('[pipeline] architectural reorder:', originalOrder, '→', newOrder);
  }

  return result;
}

/**
 * Replaces all primary→primary flow edges generated by the LLM (Step C) with a
 * deterministic sequential chain derived from `orderedPlan`.
 *
 * Why this is necessary: `enforceArchitecturalOrder` reorders the PLAN (node list),
 * and we pass that to Step C — but Step C still generates its own flow edges based on
 * whatever it "thinks" makes sense. ELK uses the EDGES to determine layout position,
 * not the node list order. So the only way to guarantee the correct visual sequence is
 * to discard Step C's flow edges and rebuild them from the enforced plan order.
 *
 * Tool dependency edges (tool → primary, `kind: "dependency"`) are always preserved.
 *
 * Decision nodes: receives a `forward` edge (along the planned next step) AND an `alt`
 * edge that short-circuits directly to the OUTPUT node — this creates the standard
 * paywall diamond pattern. Branch labels come from the plan item's
 * `decision_labels: { forward, alt }` (semantic, e.g. "Paid" / "Free"); when missing
 * or blank we fall back to "Yes" / "No" so older cached plans + thin model output
 * still render legibly. See the prompt's `## decision_labels` section.
 */
function enforceFlowEdges(
  graph: import('@/lib/types').WorkflowGraph,
  orderedPlan: WorkflowPlanItem[]
): import('@/lib/types').WorkflowGraph {
  if (orderedPlan.length < 2) return graph;

  // Identify which node IDs are primary nodes (from the ordered plan)
  const planIds = orderedPlan.map((p) => p.id);
  const planIdSet = new Set(planIds);

  // Keep only tool dependency edges; discard all primary→primary flow edges
  const keptEdges = graph.edges.filter((e) => {
    if (e.kind === 'dependency') return true; // always keep tool edges
    // Remove flow edges where BOTH endpoints are primary plan nodes
    return !(planIdSet.has(e.source) && planIdSet.has(e.target));
  });

  // Build new sequential flow edges from the ordered plan
  const newFlowEdges: import('@/lib/types').WorkflowEdge[] = [];
  const outputId = planIds[planIds.length - 1]; // last = output node

  for (let i = 0; i < planIds.length - 1; i++) {
    const sourceId = planIds[i];
    const targetId = planIds[i + 1];
    const item = orderedPlan[i];
    const isDecision = item.node_type === 'decision';

    // Semantic-label resolver: prefer plan-supplied labels, fall back to Yes/No.
    // `pickLabel` trims whitespace and treats empty strings as "missing" so the
    // fallback fires even if the model emitted a whitespace-only label.
    const forwardLabel = isDecision
      ? pickLabel(item.decision_labels?.forward, 'Yes')
      : null;
    const altLabel = isDecision
      ? pickLabel(item.decision_labels?.alt, 'No')
      : 'No';

    // Primary sequential edge (forward branch for decision nodes)
    newFlowEdges.push({
      id: `ef-${sourceId}-${targetId}`,
      source: sourceId,
      target: targetId,
      kind: 'flow',
      label: forwardLabel,
      animated: false,
      dependency_slot: null,
    });

    // Decision-node alt branch → short-circuits to output
    if (isDecision && targetId !== outputId) {
      newFlowEdges.push({
        id: `ef-${sourceId}-${outputId}-alt`,
        source: sourceId,
        target: outputId,
        kind: 'flow',
        label: altLabel,
        animated: false,
        dependency_slot: null,
      });
    }
  }

  const result = { ...graph, edges: [...keptEdges, ...newFlowEdges] };
  console.info(
    '[pipeline] enforceFlowEdges: rebuilt',
    newFlowEdges.length,
    'flow edges from plan order:',
    planIds.join(' → ')
  );
  return result;
}

/**
 * Trim + length-cap a candidate decision-branch label. Empty / whitespace-only
 * strings are treated as "missing" so the Yes/No fallback fires. Truncation
 * cap matches the Zod + JSON-schema bound (24 chars) so the renderer's edge
 * label never overflows the diamond's edge bisector.
 */
function pickLabel(candidate: string | undefined | null, fallback: 'Yes' | 'No'): string {
  if (typeof candidate !== 'string') return fallback;
  const trimmed = candidate.trim();
  if (trimmed.length === 0) return fallback;
  return trimmed.length <= 24 ? trimmed : trimmed.slice(0, 24);
}

// ── Catalog IDs for each critical phase that the LLM tends to skip ────────────────────────
const PAYMENT_CATALOG_IDS = new Set(['stripe', 'lemon-squeezy', 'paddle', 'chargebee', 'braintree']);
const AUTOMATION_CATALOG_IDS = new Set(['zapier', 'n8n', 'make-com']);
const NOTIFICATION_CATALOG_IDS = new Set(['resend', 'sendgrid', 'mailgun', 'twilio', 'postmark']);

/**
 * Scans the canonical stack for tools that belong to a phase not represented in the
 * workflow plan (e.g., stack has Lemon Squeezy but plan has no payment node).
 * Injects synthetic WorkflowPlanItems for each missing critical phase BEFORE Step C,
 * so Step C receives a complete plan and assigns tools to the correct dedicated nodes
 * instead of dumping them all on User Input.
 *
 * Currently handles: Payment Gate (decision) and Integration/Automation (process).
 */
function injectMissingPhaseNodes(
  plan: WorkflowPlanItem[],
  stack: CanonicalStackEntry[]
): WorkflowPlanItem[] {
  if (plan.length < 2) return plan;

  const stackCatalogIds = stack.filter(isCatalogStackIdEntry) as string[];

  // Ranks covered by existing middle nodes (excluding input/output)
  const coveredRanks = new Set(
    plan.slice(1, plan.length - 1).map((item) => classifyStepPhase(item))
  );

  const nodesToInject: WorkflowPlanItem[] = [];

  // ── Payment Gate ──────────────────────────────────────────────────────────────────────
  const hasPaymentTool = stackCatalogIds.some((id) => PAYMENT_CATALOG_IDS.has(id));
  if (hasPaymentTool && !coveredRanks.has(2)) {
    const toolId = stackCatalogIds.find((id) => PAYMENT_CATALOG_IDS.has(id));
    const toolName = toolId ? (getToolById(toolId as Parameters<typeof getToolById>[0])?.displayName ?? 'Billing') : 'Billing';
    // Inject a process node BEFORE the decision so payment tool deps have a card to live in.
    // Decision nodes can never carry dependencies — they only branch flow.
    nodesToInject.push({
      id: 'subscription_check',
      title: 'Subscription Check',
      intent: `Look up the user's current subscription state via ${toolName} so the gate has the data it needs to branch.`,
      node_type: 'process',
    });
    nodesToInject.push({
      id: 'payment_gate',
      title: 'Payment Gate',
      intent: `Branch on the verified subscription: paid users proceed to generation; unpaid users are redirected to the upgrade or paywall flow.`,
      node_type: 'decision',
    });
    console.info(`[pipeline] injected missing payment_gate (decision) + subscription_check (process) for tool: ${toolName}`);
  }

  // ── Integration / Automation ──────────────────────────────────────────────────────────
  const hasAutomationTool = stackCatalogIds.some((id) => AUTOMATION_CATALOG_IDS.has(id));
  if (hasAutomationTool && !coveredRanks.has(6)) {
    const toolId = stackCatalogIds.find((id) => AUTOMATION_CATALOG_IDS.has(id));
    const toolName = toolId ? (getToolById(toolId as Parameters<typeof getToolById>[0])?.displayName ?? 'Automation') : 'Automation';
    nodesToInject.push({
      id: 'integration_sync',
      title: 'Integration & Sync',
      intent: `Trigger downstream automation workflows via ${toolName} to sync generated content to external platforms, update CRMs, and fire webhooks.`,
      node_type: 'process',
    });
    console.info(`[pipeline] injected missing integration_sync node (tool: ${toolName})`);
  }

  if (nodesToInject.length === 0) return plan;

  // Merge injected nodes into middle and re-sort by phase rank
  const first = plan[0];
  const last = plan[plan.length - 1];
  const middle = [...plan.slice(1, plan.length - 1), ...nodesToInject];

  const ranked = middle.map((item, i) => ({ item, rank: classifyStepPhase(item), i }));
  ranked.sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.i - b.i));

  return [first, ...ranked.map((r) => r.item), last];
}

/**
 * If `targetPlanId` is a `decision` node, redirect to the nearest non-decision
 * primary node (predecessor first, then successor, then input fallback). Decision
 * nodes only branch flow — they never render dependency tools, so tools attached
 * to them silently vanish from the diagram. Keep this as a hard invariant.
 */
function redirectDependencyAwayFromDecision(
  targetPlanId: string,
  completePlan: WorkflowPlanItem[]
): string {
  const idx = completePlan.findIndex((p) => p.id === targetPlanId);
  if (idx < 0) return targetPlanId;
  if (completePlan[idx].node_type !== 'decision') return targetPlanId;

  for (let off = 1; off < completePlan.length; off++) {
    const prev = completePlan[idx - off];
    if (prev && prev.node_type !== 'decision') return prev.id;
    const next = completePlan[idx + off];
    if (next && next.node_type !== 'decision') return next.id;
  }
  return completePlan[0]?.id ?? targetPlanId;
}

function compileToolsUsed(
  intermediate: z.infer<typeof stepCIntermediateSchema>['workflow_graph'],
  stack: CanonicalStackEntry[],
  completePlan: WorkflowPlanItem[]
): import('@/lib/types').WorkflowGraph {
  const ZERO = { x: 0, y: 0 };

  const planMap = new Map<string, WorkflowPlanItem>();
  for (const item of completePlan) {
    planMap.set(item.id, item);
  }

  // Build a lookup: catalog_id â†’ display name, and custom_name â†’ display name
  const catalogLabelById = new Map<string, string>();
  const customLabelByName = new Map<string, string>();
  for (const e of stack) {
    if (isCatalogStackIdEntry(e)) {
      const tool = getToolById(e);
      catalogLabelById.set(e, tool?.displayName ?? e);
    } else {
      customLabelByName.set(e.name.toLowerCase(), e.name);
    }
  }

  const compiledNodes: import('@/lib/types').WorkflowNode[] = [];
  const compiledEdges: import('@/lib/types').WorkflowEdge[] = [];
  const existingNodeIds = new Set<string>();
  const existingEdgeIds = new Set<string>();
  const seenToolKeyMap = new Map<string, string>(); // catalog/custom key â†’ assigned nodeId

  // Build lookup of completePlan by rank
  const planItemsByRank = new Map<number, WorkflowPlanItem>();
  for (const item of completePlan) {
    planItemsByRank.set(classifyStepPhase(item), item);
  }

  // Create mapping from LLM node ID to completePlan item ID
  const llmToPlanId = new Map<string, string>();
  for (const node of intermediate.nodes) {
    // 1. Exact match
    const exactMatch = completePlan.find((p) => p.id === node.id);
    if (exactMatch) {
      llmToPlanId.set(node.id, exactMatch.id);
      continue;
    }
    // 2. Rank match
    const rank = classifyStepPhase({ id: node.id, title: node.data.label, intent: node.data.subtext, node_type: 'process' });
    const rankMatch = planItemsByRank.get(rank);
    if (rankMatch) {
      llmToPlanId.set(node.id, rankMatch.id);
      continue;
    }
    // 3. Fallback to input node
    llmToPlanId.set(node.id, completePlan[0]?.id ?? node.id);
  }

  // First pass: add primary nodes STRICTLY from completePlan
  for (const planItem of completePlan) {
    // Find if LLM had a matching node to extract its subtext
    const llmNode = intermediate.nodes.find((n) => llmToPlanId.get(n.id) === planItem.id);
    
    const rawSubtext = llmNode?.data?.subtext ?? '';
    // Replace placeholder subtexts with the plan's intent
    const isPlaceholder =
      rawSubtext.trim().length === 0 ||
      /^dependency$/i.test(rawSubtext.trim()) ||
      rawSubtext.trim().split(/\s+/).length <= 1;
    const subtext = isPlaceholder ? (planItem.intent ?? '') : rawSubtext;

    const primaryNode: import('@/lib/types').WorkflowNode = {
      id: planItem.id,
      position: ZERO,
      data: { label: planItem.title, subtext },
      type: planItem.node_type as import('@/lib/types').WorkflowNode['type'],
      role: 'primary',
    };
    compiledNodes.push(primaryNode);
    existingNodeIds.add(planItem.id);
  }

  // Second pass: for each LLM node, map its tools to the assigned primary node
  for (const node of intermediate.nodes) {
    const initialPlanId = llmToPlanId.get(node.id);
    if (!initialPlanId) continue; // safety fallback
    const targetPlanId = redirectDependencyAwayFromDecision(initialPlanId, completePlan);
    if (targetPlanId !== initialPlanId) {
      console.info(
        `[pipeline] redirected tool dependency away from decision node ${initialPlanId} → ${targetPlanId}`
      );
    }

    const toolsUsed = node.tools_used ?? [];
    for (const tu of toolsUsed) {
      const catalogId = tu.catalog_id?.trim() ?? null;
      const customName = tu.custom_name?.trim() ?? null;

      let displayLabel: string | null = null;
      let toolKey: string;

      if (catalogId) {
        displayLabel = catalogLabelById.get(catalogId) ?? catalogId;
        toolKey = `catalog:${catalogId}`;
      } else if (customName) {
        displayLabel = customLabelByName.get(customName.toLowerCase()) ?? customName;
        toolKey = `custom:${customName.toLowerCase()}`;
      } else {
        continue; // skip invalid entry
      }

      // Derive a stable node id
      const baseId = catalogId
        ? `tool-${catalogId.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
        : `tool-custom-${customName!.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

      let nodeId = baseId;
      if (!seenToolKeyMap.has(toolKey)) {
        // First occurrence: create the tool node
        let suffix = 0;
        while (existingNodeIds.has(nodeId)) {
          suffix += 1;
          nodeId = `${baseId}-${suffix}`;
        }
        existingNodeIds.add(nodeId);
        seenToolKeyMap.set(toolKey, nodeId);

        compiledNodes.push({
          id: nodeId,
          position: ZERO,
          data: { label: displayLabel, subtext: '' },
          type: 'default',
          role: 'tool',
        });
      } else {
        nodeId = seenToolKeyMap.get(toolKey)!;
      }

      // Create dependency edge linking the tool to the strictly enforced targetPlanId
      const slot = normalizeDependencySlot(tu.slot);
      let edgeId = `dep-${nodeId}-${targetPlanId}`;
      let en = 0;
      while (existingEdgeIds.has(edgeId)) {
        en += 1;
        edgeId = `dep-${nodeId}-${targetPlanId}-${en}`;
      }
      existingEdgeIds.add(edgeId);
      compiledEdges.push({
        id: edgeId,
        source: nodeId,
        target: targetPlanId,
        animated: false,
        label: null,
        kind: 'dependency',
        dependency_slot: slot,
      });
    }
  }

  // Note: We intentionally DO NOT add flow edges here.
  // The enforceFlowEdges function (run immediately after) will completely discard
  // and rebuild all primary flow edges based strictly on the completePlan order.

  // Final pass: strip em / en dashes from every visible label + subtext so the
  // workflow nodes match the no-em-dash contract enforced on the text blueprint.
  // See `docs/text-workflow-audit-06-2026.md` §Workflow.4.
  const sanitizedNodes = compiledNodes.map((n) => ({
    ...n,
    data: {
      ...n.data,
      label: stripEmDashes(n.data.label),
      subtext: stripEmDashes(n.data.subtext ?? ''),
    },
  }));

  return { nodes: sanitizedNodes, edges: compiledEdges };
}



function buildToolNodeLabelsList(entries: CanonicalStackEntry[]): string {
  return entries
    .map((e) => {
      if (isCatalogStackIdEntry(e)) {
        const t = getToolById(e);
        return t?.displayName ?? e;
      }
      return e.name;
    })
    .join('\n');
}

export function buildScratchpadRawForAlignment(entries: CanonicalStackEntry[]): unknown {
  return {
    _tool_audit_scratchpad: {
      step_4_locked_canonical_stack: entries.map((e) => (isCatalogStackIdEntry(e) ? e : e.name)),
    },
  };
}

function buildStepAUserMessage(inputText: string, comfortLevel: string, primaryGoal: string): string {
  return buildUserMessage(inputText, comfortLevel, primaryGoal);
}

function buildStepBUserMessage(
  inputText: string,
  comfortLevel: string,
  primaryGoal: string,
  stack: CanonicalStackEntry[],
  architectFlags: string[],
  ruleEvents: ArchitectRuleEvent[],
  droppedUserTools: string[]
): string {
  const flagsBlock =
    architectFlags.length === 0
      ? 'ARCHITECT_FLAGS_JSON: []'
      : `ARCHITECT_FLAGS_JSON (compact audit strings — context only; do NOT paste into architect_advisory):\n${JSON.stringify(architectFlags, null, 2)}`;
  const eventsBlock =
    ruleEvents.length === 0
      ? 'RULE_EVENTS_JSON: []'
      : `RULE_EVENTS_JSON (authoritative stack mutations — align narrative; do NOT contradict):\n${JSON.stringify(ruleEvents, null, 2)}`;
  const droppedBlock =
    droppedUserTools.length === 0
      ? 'DROPPED_USER_TOOLS_JSON: []'
      : `DROPPED_USER_TOOLS_JSON (product names the user typed that are NOT in the catalog — FORBIDDEN in breakdown_markdown copy; the server explains the omission separately in the Architect's Note):\n${JSON.stringify(droppedUserTools, null, 2)}`;
  return `${buildUserMessage(inputText, comfortLevel, primaryGoal)}

${eventsBlock}

${flagsBlock}

${droppedBlock}

CANONICAL_STACK_JSON (the ONLY tools that exist in this blueprint; do NOT write ## Financial Forecast or ## The Recommended Stack — the server injects them from this plan):
${JSON.stringify(stack)}`;
}

function buildStepCUserMessage(
  inputText: string,
  comfortLevel: string,
  primaryGoal: string,
  stack: CanonicalStackEntry[],
  workflowPlan: WorkflowPlanItem[],
  toolSlotAssignments: PipelineStepBToolSlotAssignment[] = []
): string {
  const stackIdentityList = stack
    .map((e) => (isCatalogStackIdEntry(e) ? e : `custom:${e.name}`))
    .join('\n');

  const planBlock =
    workflowPlan.length > 0
      ? `WORKFLOW_PLAN (use these steps EXACTLY as primary nodes — do NOT invent, rename, or skip any):\n${JSON.stringify(workflowPlan, null, 2)}`
      : 'WORKFLOW_PLAN: [] (no plan provided — derive steps logically from CANONICAL_STACK and user request)';

  // Phase 6.3 — Step B's pre-computed slot per tool. When this block is
  // present, use these slots as the default in `tools_used`; override only
  // when a tool legitimately fills a different slot at the specific step.
  const slotsBlock =
    toolSlotAssignments.length > 0
      ? `CANONICAL_STACK_SLOTS (pre-computed by Step B — use these slot values in tools_used unless the tool fills a different role at the specific step):
${JSON.stringify(toolSlotAssignments, null, 2)}`
      : 'CANONICAL_STACK_SLOTS: [] (no pre-assignments — infer slot from the routing rules below)';

  return `${buildUserMessage(inputText, comfortLevel, primaryGoal)}

${planBlock}

${slotsBlock}

CANONICAL_STACK — assign EVERY tool below to at least one primary step via tools_used.
Use the exact catalog_id (for catalog tools) or custom_name (for custom tools) shown here:
${stackIdentityList}

Full stack JSON (display names + context — do NOT use displayName in tools_used; use catalog_id/custom_name):
${JSON.stringify(stack, null, 2)}`;
}

export type SplitPipelineResult =
  | {
      ok: true;
      merged: TechBlueprintResponseParsed;
      canonicalStack: CanonicalStackEntry[];
      /** Raw-like object for [getStep4LockedCanonicalStack](../catalog/post-generate-alignment) / logging. */
      rawForAlignment: unknown;
    }
  | { ok: false; reason: 'zod' | 'merge' }
  /**
   * Caller's AbortSignal fired mid-pipeline (typically: SSE consumer closed
   * the tab, mobile network switch, browser refresh). NOT a real failure —
   * the route SHOULD NOT emit an `error` event to the (already-gone) client,
   * skip Supabase persistence, and just close the stream silently. Counted
   * separately from `zod` / `merge` in Sentry so a sustained spike is
   * visible. See audit § 1.2.
   */
  | { ok: false; reason: 'aborted' };

/**
 * Progress events emitted by `runSplitBlueprintPipeline` so the route
 * can stream honest progress to the loading skeleton. The `attempt`
 * field is 1-based; values ≥ 2 mean the outer retry loop re-ran the
 * step at a lower temperature.
 *
 * `step-done.usage` carries the per-step token counts from
 * `generateStructured`'s aggregated usage (sums across retries within
 * the step). The /api/generate route reads this in its `onProgress`
 * handler to accumulate pipeline-wide token totals for the dev test
 * harness — see `app/dev/test-harness`. SSE consumers in the browser
 * are free to ignore the field; it's additive and back-compatible.
 *
 * `null` means the provider didn't surface usage for that step (rare —
 * DeepSeek occasionally omits it on error responses). Treat null as
 * "unknown", not "zero".
 */
export type PipelineProgressEvent =
  | { type: 'step-start'; step: 'a' | 'b' | 'c'; attempt: number }
  | {
      type: 'step-done';
      step: 'a' | 'b' | 'c';
      attempt: number;
      ms: number;
      usage: import('@/lib/ai/types').AITokenUsage | null;
    };

export type PipelineProgressCallback = (event: PipelineProgressEvent) => void;

/**
 * Programmatic MVP cost from the catalog â€” zero hallucination.
 * Iterates the surviving canonical_stack, sums estimatedCost.{min,middle,max}.
 */
function computeTotalMvpCost(stack: CanonicalStackEntry[]): string {
  let totalMin = 0;
  let totalMiddle = 0;
  let totalMax = 0;
  for (const e of stack) {
    if (isCatalogStackIdEntry(e)) {
      const t = getToolById(e);
      if (t && t.estimatedCost) {
        totalMin += t.estimatedCost.min;
        totalMiddle += t.estimatedCost.middle;
        totalMax += t.estimatedCost.max;
      }
    }
    // custom entries have no cataloged cost â€” they contribute $0 (user must verify)
  }
  if (totalMin === 0 && totalMiddle === 0 && totalMax === 0) {
    return 'Forever Free (~$0)';
  }
  // Hero metric: show only the middle (Launch) value â€” clean and simple
  return `~$${formatForecastUsd(totalMiddle)}`;
}

/** Must match `techBlueprintResponseSchema` / `pipelineStepBResponseSchema` `breakdown_markdown` cap. */
const MAX_BREAKDOWN_IN_MERGED = 80_000;

const PIPELINE_ATTEMPTS = 3;

/**
 * Per-step provider call timeouts (audit § 1.4).
 *
 * Each step has a different latency profile, so tune separately rather
 * than letting them all share `DEFAULT_PER_CALL_TIMEOUT_MS`:
 *   - Step A — simple extractor, low maxTokens. p99 ~10s on Flash.
 *   - Step B — long narrative, high maxTokens. p99 ~22s on Flash, can
 *     drift higher on Pro for complex prompts; biggest absolute budget.
 *   - Step C — structured graph at low temp, low maxTokens. p99 ~10s.
 *     Has its own 5-attempt budget, so each attempt stays tight to
 *     avoid blowing the route's 120s envelope.
 *
 * These are PER-PROVIDER-CALL, not per-step wall-clock. Step A is one
 * call; Step B is one call; Step C can be up to 5 calls. Audit § 2.7
 * tracks the orthogonal "total elapsed across all steps & retries"
 * problem.
 */
// Per-step per-call timeout. Calibrated for DeepSeek-tier latency:
// `deepseek-v4-flash` routes through DeepSeek's reasoner-class
// infrastructure which often takes 40-80s for Step B's heavy
// structured output (hero_metrics + tool_justifications + workflow
// plan + breakdown markdown in one call). The original 35s cap caused
// the user-visible "Couldn't generate blueprint" 110s timeout because
// every Step B attempt aborted before the model could finish.
//
// New caps give the reasoner enough headroom while still bounding the
// total wall-clock so a stuck call eventually fails cleanly:
//   - A:  60s (1 round-trip, extraction-only — Step A doesn't need
//          the bump but a slow network adds latency too)
//   - B:  90s (the heavy one — reasoner output token budget is large)
//   - C:  45s (lighter than B but still structured)
//
// If the user switches to a faster provider (OpenAI gpt-4o-mini,
// Anthropic claude-haiku) these can return to the original 25/35/20s
// without code change — the route's `perCallTimeoutMs` passthrough is
// already in place.
// Step C bumped 45s → 90s because reasoning-class models (gpt-5
// family) emit hidden reasoning tokens before the actual structured
// output — the 45s ceiling was hitting timeouts on real prompts,
// pushing the pipeline into 3+ outer retries. Step C is structurally
// similar to Step B in workload (workflow graph + tool tagging), so
// matching B's 90s budget is the right calibration. Non-reasoning
// models (gpt-4o-mini) finish Step C in 10-20s and don't care that
// the cap is generous.
const PIPELINE_STEP_TIMEOUT_MS = {
  a: 60_000,
  b: 90_000,
  c: 90_000,
} as const;

/**
 * Wall-clock budget for the WHOLE pipeline (all outer retries combined),
 * audit § 2.7.
 *
 * The route's Vercel function declares `export const maxDuration = 300`
 * (300s on Vercel Pro, unlimited on local dev — Hobby tier caps at 60s
 * and won't work for this codebase regardless of budget). Past 300s the
 * platform kills the function mid-SSE and the client sees a hung
 * connection. Inside that envelope we also need ~15s for the post-
 * pipeline work: blueprint shape validation, alignment helpers,
 * Supabase persistence, the final `result` SSE emit. So the pipeline
 * itself gets 280s before we should refuse to start another outer
 * attempt.
 *
 * Each individual call is also bounded (per-step timeouts: A=60s,
 * B=90s, C=45s — bumped to fit DeepSeek's reasoner-tier latency), so
 * the cap below is the OUTER envelope — the absolute "we've already
 * spent too much; stop here" line. With B=90s × 3 inner retries =
 * 270s for a worst-case Step B, the outer cap kicks in before a second
 * outer attempt would push past Vercel's maxDuration.
 *
 * For faster providers (OpenAI / Anthropic), restore to ~110s with the
 * original per-step caps and the maxDuration in the route can drop
 * back to 120s.
 */
const PIPELINE_WALL_CLOCK_BUDGET_MS = 280_000;

/**
 * Decide whether the outer retry loop should refuse to start the NEXT
 * attempt because the current attempt's wall-clock spend predicts it
 * would blow the total budget. Exported for unit testing in isolation.
 *
 * Heuristic: estimate the next attempt's duration as the same as the
 * just-completed attempt's. Adaptive — a fast-failing zod error after
 * 5s leaves room for two more tries; a slow timeout-driven failure
 * after 80s short-circuits before the third try blows the envelope.
 *
 * `elapsedMs + lastAttemptMs > budgetMs` is the predicate. We refuse
 * to even START a new attempt if it would predictably exceed budget —
 * better to return the current failure with the correct `reason` than
 * to be killed mid-attempt with no response.
 */
export function shouldShortCircuitOuterRetry(args: {
  elapsedMs: number;
  lastAttemptMs: number;
  budgetMs: number;
}): boolean {
  return args.elapsedMs + args.lastAttemptMs > args.budgetMs;
}

/**
 * Reconcile `hero_metrics.blind_spots.value` (a string the LLM picks)
 * with the actual bullet count in the rendered markdown (audit § 2.4).
 *
 * Behavior:
 *   - Section exists with bullets / callouts → return the capped count.
 *   - Section exists but is empty            → return "0" (NOT null), so
 *                                              the caller's `?? originalValue`
 *                                              fallback can't leak a stale
 *                                              LLM claim.
 *   - Section missing entirely               → return null.
 */
function computeBlindSpotsFromMarkdown(markdown: string): string | null {
  const m = markdown.match(/##\s+Technical Blind Spots\s*\n([\s\S]*?)(?:\n##\s+|$)/i);
  if (!m?.[1]) return null;
  const section = m[1];
  const bulletMatches = section.match(/^\s*[-*]\s+/gm) ?? [];
  // Cap at 6 — prompt asks for 2–6; hero metric must match the capped card grid.
  if (bulletMatches.length > 0) return String(Math.min(6, bulletMatches.length));
  // U+26A0 U+FE0F warning sign — the prompt sometimes emits callouts
  // without a list marker. Recognize both shapes.
  const calloutMatches = section.match(/^\s*⚠️\s+/gm) ?? [];
  if (calloutMatches.length > 0) return String(Math.min(6, calloutMatches.length));
  // Section IS present but empty — the LLM wrote the heading then forgot
  // the content. Treat this as zero so the hero card doesn't claim "5
  // blind spots" above an empty list.
  return '0';
}

function formatZodIssues(e: z.ZodError): string {
  return e.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
}

function summarizeResolutionTrace(tr: RequestedToolResolutionTrace[]): string {
  return tr.map((t) => `${t.raw}â†’${t.matchedId ?? 'âˆ…'}(${t.method})`).join('; ');
}

function parseAndNormalizeStepA(
  j: unknown,
  ctx: { inputText: string }
):
  | { ok: true; stepA: z.infer<typeof pipelineStepAResponseSchema> }
  | { ok: false; errorSummary: string } {
  const raw = pipelineStepARawResponseSchema.safeParse(j);
  if (!raw.success) {
    return { ok: false, errorSummary: formatZodIssues(raw.error) };
  }
  const mergedRaw = supplementRequestedToolsRawFromPrompt(ctx.inputText, raw.data.requested_tools_raw);
  const filteredRaw = filterRequestedToolsRawAgainstUserPrompt(ctx.inputText, mergedRaw);
  const { entries, unresolvedMentions, trace: resTrace } = resolveRequestedToolsRaw(
    filteredRaw,
    {
      userPrompt: ctx.inputText,
      isValidRequest: raw.data.is_valid_architecture_request,
      extraDropped: raw.data.dropped_user_tools,
    }
  );
  const logWorthy = resTrace.some(
    (t) =>
      t.method === 'unresolved' ||
      t.method === 'baseline_fill' ||
      t.method === 'fuzzy' ||
      t.method === 'resolved_mention'
  );
  if (logWorthy) {
    console.warn('[pipeline] step A tool resolution', summarizeResolutionTrace(resTrace));
  }
  // Phase 8.5 — surface unresolved / fuzzy mentions to Sentry as both
  // breadcrumbs (post-incident context) AND a captureMessage on spike
  // (weekly catalog-improvement signal). Fire-and-forget — never throws.
  recordResolutionTrace(resTrace, { phase: 'step_a' });
  const stackParse = canonicalStackArraySchema.safeParse(entries);
  if (!stackParse.success) {
    return { ok: false, errorSummary: `canonical_stack: ${formatZodIssues(stackParse.error)}` };
  }
  const mergedDropped = [...new Set([...raw.data.dropped_user_tools, ...unresolvedMentions])];
  const prunedDropped = pruneDroppedToolsCoveredByStack(mergedDropped, [stackParse.data]);
  const stepA = {
    ...raw.data,
    requested_tools_raw: filteredRaw,
    dropped_user_tools: prunedDropped,
    canonical_stack: stackParse.data,
  };
  const final = pipelineStepAResponseSchema.safeParse(stepA);
  if (!final.success) {
    return { ok: false, errorSummary: formatZodIssues(final.error) };
  }
  return { ok: true, stepA: final.data };
}

/**
 * Pre-normalizes raw Step C JSON before Zod parsing.
 *
 * Fixes the most common LLM mistakes in `workflow_graph`:
 * 1. `kind: "dependency"` edge with `dependency_slot: null` â†’ default to `"other"`.
 * 2. `kind: "flow"` edge with a non-null `dependency_slot` â†’ force to `null`.
 * 3. Node `id` and edge `id`/`source`/`target` containing spaces or special chars
 *    â†’ sanitized to `[a-zA-Z0-9_-]+` (workflowNodeSchema / workflowEdgeSchema regex).
 *
 * Operates on the raw JSON object so failures are silent (Zod still validates the shape).
 */
/**
 * Pre-validation NODE normalization for Step C output.
 *
 * Renamed from `normalizeWorkflowGraphNodes` (audit § 2.8): the prior
 * version also normalized an `edges` field, but Step C's intermediate
 * schema uses `flow_edges`, so the edge branch silently no-op'd on
 * every real call. The downstream `enforceFlowEdges` (called in the
 * Step C path immediately after this) rebuilds primary flow edges from
 * scratch anyway, making the edge work load-bearing-by-mistake. Dropped
 * to remove the latent surface area; only node normalization remains.
 *
 * Still called by `applyStepCAutoFixes` for the rescue cases (raw
 * without a `workflow_graph`, or after node-level fixups complete).
 */
function normalizeWorkflowGraphNodes(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const obj = raw as Record<string, unknown>;
  const wg = obj.workflow_graph;
  if (!wg || typeof wg !== 'object') return raw;
  const wgObj = wg as Record<string, unknown>;

  /** Sanitize an id string to match /^[a-zA-Z0-9_-]+$/ */
  function sanitizeId(id: unknown): unknown {
    if (typeof id !== 'string') return id;
    return id.trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'node';
  }

  const nodes = wgObj.nodes;
  let normalizedNodes = nodes;
  const VALID_NODE_TYPES = new Set(['input', 'default', 'output', 'decision', 'process']);

  if (Array.isArray(nodes)) {
    normalizedNodes = nodes.map((node: unknown) => {
      if (!node || typeof node !== 'object') return node;
      const n = node as Record<string, unknown>;
      const newId = sanitizeId(n.id) as string;
      // Normalize invalid node type â†’ 'default'
      const nodeType = typeof n.type === 'string' && VALID_NODE_TYPES.has(n.type) ? n.type : 'default';
      // Normalize invalid node role â†’ 'primary'
      const nodeRole = n.role === 'tool' ? 'tool' : 'primary';
      return { ...n, id: newId, type: nodeType, role: nodeRole };
    });
  }

  return {
    ...obj,
    workflow_graph: { ...wgObj, nodes: normalizedNodes },
  };
}

/**
 * Pre-validation auto-fix for Step C output. Runs BEFORE the zod schema
 * sees the raw object so we can rescue tiny formatting mistakes that
 * would otherwise burn a full retry round-trip. Each pass is idempotent
 * and conservative — when in doubt, it leaves the input alone and lets
 * zod reject it (which triggers a normal retry with the repair message).
 *
 * Passes applied in order:
 *  1. Lowercase enum values (node `type`, edge `kind`) — LLMs sometimes
 *     emit `"Process"` / `"Flow"`.
 *  2. Inject missing `position: {x:0, y:0}` on nodes — common omission.
 *  3. Replace `null` with `""` on `data.subtext` — required string.
 *  4. Reorder nodes so the `input` is first and `output` is last when
 *     the LLM put them somewhere in the middle.
 *  5. Delegate the rest to `normalizeWorkflowGraphNodes` (id sanitization,
 *     dependency_slot defaults, etc.).
 *
 * Returns the original object reference on a no-op (Zod stays happy
 * either way; this just avoids unnecessary copies when nothing changes).
 */
function applyStepCAutoFixes(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const obj = raw as Record<string, unknown>;
  const wg = obj.workflow_graph;
  if (!wg || typeof wg !== 'object') return normalizeWorkflowGraphNodes(raw);

  const wgObj = wg as Record<string, unknown>;
  const nodesIn = wgObj.nodes;

  if (Array.isArray(nodesIn)) {
    const VALID_TYPES = ['input', 'process', 'output', 'decision', 'default'];
    const fixedNodes = nodesIn.map((node: unknown) => {
      if (!node || typeof node !== 'object') return node;
      const n = { ...(node as Record<string, unknown>) };

      // (1) lowercase node.type if it's a valid value with wrong casing
      if (typeof n.type === 'string') {
        const lower = n.type.toLowerCase();
        if (VALID_TYPES.includes(lower) && n.type !== lower) n.type = lower;
      }

      // (2) inject missing position
      if (!n.position || typeof n.position !== 'object') {
        n.position = { x: 0, y: 0 };
      }

      // (3) replace null subtext with empty string
      if (n.data && typeof n.data === 'object') {
        const d = { ...(n.data as Record<string, unknown>) };
        if (d.subtext === null) d.subtext = '';
        n.data = d;
      }

      return n;
    });

    // (4) reorder: input first, output last (only if both exist and are
    // misplaced). Decision/process nodes preserve their relative order.
    const inputIdx = fixedNodes.findIndex(
      (n) => typeof n === 'object' && n !== null && (n as { type?: string }).type === 'input',
    );
    const outputIdx = fixedNodes.findIndex(
      (n) => typeof n === 'object' && n !== null && (n as { type?: string }).type === 'output',
    );
    let reordered = fixedNodes;
    if (inputIdx > 0 || (outputIdx >= 0 && outputIdx < fixedNodes.length - 1)) {
      const input = inputIdx >= 0 ? fixedNodes[inputIdx] : null;
      const output = outputIdx >= 0 ? fixedNodes[outputIdx] : null;
      const middle = fixedNodes.filter((_, i) => i !== inputIdx && i !== outputIdx);
      reordered = [...(input ? [input] : []), ...middle, ...(output ? [output] : [])];
    }

    wgObj.nodes = reordered;
  }

  return normalizeWorkflowGraphNodes({ ...obj, workflow_graph: wgObj });
}


async function runSplitBlueprintPipelineOnce(
  input: { inputText: string; comfortLevel: string; primaryGoal: string },
  temperature: number,
  attempt: number,
  onProgress?: PipelineProgressCallback,
  signal?: AbortSignal,
  /** Dev-only — forwarded to every generateStructured call below. */
  devModelOverride?: string,
  /** Dev-only — forwarded as reasoning_effort to gpt-5/o-series models. */
  devReasoningEffort?: import('@/lib/ai').AIReasoningEffort,
): Promise<SplitPipelineResult> {
  const { inputText, comfortLevel, primaryGoal } = input;

  // Pre-flight abort check. If the caller already gave up we shouldn't
  // even emit `step-start`.
  if (signal?.aborted) {
    return { ok: false, reason: 'aborted' };
  }

  // Step A — the abstraction's retry compensator owns the repair loop now.
  let stepA: z.infer<typeof pipelineStepAResponseSchema>;
  try {
    onProgress?.({ type: 'step-start', step: 'a', attempt });
    const tStepA = performance.now();
    const result = await generateStructured({
      callSite: 'pipeline_step_a',
      jsonSchema: PIPELINE_STEP_A_JSON_SCHEMA,
      temperature,
      maxTokens: 4_096,
      perCallTimeoutMs: PIPELINE_STEP_TIMEOUT_MS.a,
      messages: [
        { role: 'system', content: PIPELINE_STEP_A_SYSTEM },
        { role: 'user', content: buildStepAUserMessage(inputText, comfortLevel, primaryGoal) },
      ],
      signal,
      modelOverride: devModelOverride,
      reasoningEffort: devReasoningEffort,
      validate: (raw) => {
        const r = parseAndNormalizeStepA(raw, { inputText });
        return r.ok
          ? { ok: true, value: r.stepA }
          : { ok: false, errorSummary: r.errorSummary };
      },
    });
    onProgress?.({
      type: 'step-done',
      step: 'a',
      attempt,
      ms: Math.round(performance.now() - tStepA),
      usage: result.usage,
    });
    if (result.truncated) {
      console.warn('[pipeline] step A response truncated (finish_reason=length); consider raising maxTokens');
    }
    stepA = result.parsed;
  } catch (err) {
    if (err instanceof AIAbortedError) {
      return { ok: false, reason: 'aborted' };
    }
    if (err instanceof AIStructuredError) {
      console.warn('[pipeline] step A failed after retries:', err.lastError);
      return { ok: false, reason: 'zod' };
    }
    throw err;
  }

  // Inter-step abort check. The signal could have fired during Step A's
  // post-processing (rule events, alignment, etc.) — bail before paying
  // for Step B.
  if (signal?.aborted) {
    return { ok: false, reason: 'aborted' };
  }

  if (!stepA.is_valid_architecture_request) {
    const hasStackSignal = stepA.canonical_stack.length > 0;
    const hasDroppedSignal = stepA.dropped_user_tools.some((s) => s.trim().length > 0);
    // Phase 8.1 — the LLM now declares a `rejection_reason`. Only the
    // `ambiguous` reason (and the legacy `null` for back-compat) is
    // eligible for force-valid rescue. `out_of_scope` and `unsafe`
    // rejections are HONORED even if a tool name slipped into the
    // canonical_stack — this is the "snake game + Pygame" loophole the
    // audit § 2.1 flagged.
    const reason = stepA.rejection_reason ?? null;
    const honorRejection =
      reason === 'out_of_scope' || reason === 'unsafe';
    const shouldRender404 =
      honorRejection || (!hasStackSignal && !hasDroppedSignal);

    if (shouldRender404) {
      const merged: TechBlueprintResponseParsed = {
        is_valid_architecture_request: false,
        blueprint_title: stepA.blueprint_title,
        rejection_message:
          stepA.rejection_message?.trim() ||
          'This request is outside the supported scope for Crelude.',
        hero_metrics: null,
        breakdown_markdown: null,
        workflow_graph: null,
        architect_advisory: null,
      };
      const final = techBlueprintResponseSchema.safeParse(merged);
      if (!final.success) {
        console.warn('[pipeline] invalid-merge (rejected request)', final.error.issues);
        return { ok: false, reason: 'merge' };
      }
      return { ok: true, merged: final.data, canonicalStack: [], rawForAlignment: {} };
    }

    console.warn('[pipeline] Step A marked invalid but catalog signal present; continuing as valid', {
      canonical_stack: stepA.canonical_stack.length,
      dropped_user_tools: stepA.dropped_user_tools.length,
      rejection_reason: reason,
    });

    let nextStack = stepA.canonical_stack;
    let nextDropped = stepA.dropped_user_tools;
    if (!hasStackSignal && hasDroppedSignal) {
      const { entries, unresolvedMentions, trace: resTrace } = resolveRequestedToolsRaw([], {
        userPrompt: inputText,
        isValidRequest: true,
        extraDropped: stepA.dropped_user_tools,
      });
      if (resTrace.some((t) => t.method === 'baseline_fill')) {
        console.warn('[pipeline] baseline fill after invalid Step A', summarizeResolutionTrace(resTrace));
      }
      recordResolutionTrace(resTrace, { phase: 'baseline_fill' });
      const stackParse = canonicalStackArraySchema.safeParse(entries);
      if (!stackParse.success) {
        console.warn('[pipeline] override baseline stack zod', formatZodIssues(stackParse.error));
        return { ok: false, reason: 'zod' };
      }
      if (stackParse.data.length === 0) {
        console.warn('[pipeline] override baseline stack empty after normalize');
        return { ok: false, reason: 'zod' };
      }
      nextStack = stackParse.data;
      nextDropped = pruneDroppedToolsCoveredByStack(
        [...new Set([...stepA.dropped_user_tools, ...unresolvedMentions])],
        [stackParse.data]
      );
    }

    stepA = {
      ...stepA,
      is_valid_architecture_request: true,
      canonical_stack: nextStack,
      dropped_user_tools: nextDropped,
      rejection_message: null,
    };
  }

  if (stepA.canonical_stack.length === 0) {
    console.warn('[pipeline] step A valid request but empty canonical_stack after normalize');
    return { ok: false, reason: 'zod' };
  }

  // Dynamic stack recommendation (2026-08). When the user named NO tools,
  // Step A returned an empty stack and the deterministic baseline filled it.
  // Let the model pick a stack tailored to THIS project from the catalog
  // instead — more dynamic + prompt-representative. Fully guardrailed: only
  // real catalog ids survive, and any failure keeps the deterministic
  // baseline already sitting in `stepA.canonical_stack`. Skipped entirely
  // when the user DID name tools (their picks must drive the stack).
  if (stepA.requested_tools_raw.length === 0 && !signal?.aborted) {
    const recommendedIds = await recommendCatalogStack({
      inputText,
      comfortLevel,
      primaryGoal,
      signal,
      devModelOverride,
      devReasoningEffort,
    });
    if (recommendedIds.length >= 3) {
      const { entries, trace: recTrace } = resolveRequestedToolsRaw(recommendedIds, {
        userPrompt: inputText,
        isValidRequest: true,
      });
      const recParse = canonicalStackArraySchema.safeParse(entries);
      if (recParse.success && recParse.data.length >= 3) {
        recordResolutionTrace(recTrace, { phase: 'baseline_fill' });
        stepA = { ...stepA, canonical_stack: recParse.data };
      } else {
        console.warn('[pipeline] stack recommendation produced no usable stack; keeping baseline');
      }
    }
  }

  const explicitStack = stepA.canonical_stack;
  const { flags: architectFlags, stack, events: ruleEvents } = evaluateArchitectRules(
    inputText,
    primaryGoal,
    explicitStack
  );

  const inv = assertStackExplainable(explicitStack, stack, ruleEvents);
  if (!inv.ok) {
    console.warn('[pipeline] stack explainability invariant failed', inv.reason);
    return { ok: false, reason: 'zod' };
  }
  if (ruleEvents.length > 0) {
    console.warn('[pipeline] architect rule events', {
      count: ruleEvents.length,
      types: ruleEvents.map((e) => e.type),
    });
  }

  // Inter-step abort check — bail before paying for Step B.
  if (signal?.aborted) {
    return { ok: false, reason: 'aborted' };
  }

  let pBData: z.infer<typeof pipelineStepBResponseSchema>;
  try {
    onProgress?.({ type: 'step-start', step: 'b', attempt });
    const tStepB = performance.now();
    const result = await generateStructured({
      callSite: 'pipeline_step_b',
      jsonSchema: PIPELINE_STEP_B_JSON_SCHEMA,
      temperature,
      // 12_000 was a "comfortable headroom" number from the pre-audit
      // narrative limits. Now that Executive Blueprint ≤ 240 chars,
      // each blind-spot bullet ≤ 120, each tool justification ≤ 120,
      // and rationale ≤ 200, Step B's response is comfortably under
      // 4K tokens in practice. The previous ceiling encouraged the
      // reasoning model to fill space — which on `deepseek-v4-pro`
      // means more "thinking" tokens and a slower wall time. The
      // truncation warning fires below if a response ever hits 6K.
      maxTokens: 6_000,
      perCallTimeoutMs: PIPELINE_STEP_TIMEOUT_MS.b,
      signal,
      modelOverride: devModelOverride,
      reasoningEffort: devReasoningEffort,
      messages: [
        { role: 'system', content: PIPELINE_STEP_B_SYSTEM },
        {
          role: 'user',
          content: buildStepBUserMessage(
            inputText,
            comfortLevel,
            primaryGoal,
            stack,
            architectFlags,
            ruleEvents,
            stepA.dropped_user_tools
          ),
        },
      ],
      validate: (raw) => {
        const r = pipelineStepBResponseSchema.safeParse(raw);
        return r.success
          ? { ok: true, value: r.data }
          : { ok: false, errorSummary: formatZodIssues(r.error) };
      },
    });
    if (result.truncated) {
      console.warn('[pipeline] step B response truncated (finish_reason=length); consider raising maxTokens');
    }
    pBData = result.parsed;
    onProgress?.({
      type: 'step-done',
      step: 'b',
      attempt,
      ms: Math.round(performance.now() - tStepB),
      usage: result.usage,
    });
  } catch (err) {
    if (err instanceof AIAbortedError) {
      return { ok: false, reason: 'aborted' };
    }
    if (err instanceof AIStructuredError) {
      console.warn('[pipeline] step B failed after retries:', err.lastError);
      return { ok: false, reason: 'zod' };
    }
    throw err;
  }

  // Phase 6.11 — observability: log when the LLM ignored the SERVER_COMPUTED
  // sentinel and emitted a real dollar amount in `total_mvp_cost.value`.
  // Behavior is unchanged either way (the server overwrites it with the
  // catalog-derived computed cost below); the warning is a canary for prompt
  // regressions, especially on non-strict providers (DeepSeek + Anthropic).
  const rawMvpCostValue = pBData.hero_metrics?.total_mvp_cost?.value;
  if (typeof rawMvpCostValue === 'string' && rawMvpCostValue.trim() !== 'SERVER_COMPUTED') {
    console.warn(
      '[pipeline] step B emitted a literal total_mvp_cost.value instead of the SERVER_COMPUTED sentinel — server will overwrite with the catalog-derived figure',
      { llmValue: rawMvpCostValue },
    );
  }

  // Map the new array format back to the expected Record format,
  // running each justification through the same dropped-tool linter so the
  // per-tool "Why" cards on the Recommended Stack section stay consistent.
  const justificationsRecord: Record<string, string> = {};
  const justificationIssues: { tool_id: string; tool: string; matchCount: number; sample: string }[] = [];
  for (const tj of pBData.tool_justifications) {
    const lint = lintBreakdownNarrative(tj.justification, stepA.dropped_user_tools);
    justificationsRecord[tj.tool_id] = lint.cleaned;
    for (const issue of lint.issues) {
      justificationIssues.push({ tool_id: tj.tool_id, ...issue });
    }
  }

  // Narrative linter: surgically remove any mention of dropped user-named tools
  // from breakdown_markdown before assembly. Prevents the "automated WhatsApp
  // reminders via Resend" inconsistency when the LLM echoes the user's prompt.
  const lintResult = lintBreakdownNarrative(
    pBData.breakdown_markdown,
    stepA.dropped_user_tools
  );
  if (lintResult.issues.length > 0) {
    console.warn(
      '[pipeline] step B narrative referenced dropped tools — auto-rewritten:',
      JSON.stringify(lintResult.issues, null, 2)
    );
  }
  if (justificationIssues.length > 0) {
    console.warn(
      '[pipeline] step B tool_justifications referenced dropped tools — auto-rewritten:',
      JSON.stringify(justificationIssues, null, 2)
    );
  }

  let breakdownWithAssembly = injectAssembledStackSections(
    lintResult.cleaned,
    stack,
    justificationsRecord
  );
  if (breakdownWithAssembly.length > MAX_BREAKDOWN_IN_MERGED) {
    console.warn(
      `[pipeline] breakdown after assembly ${breakdownWithAssembly.length} chars; truncating to ${MAX_BREAKDOWN_IN_MERGED}`
    );
    breakdownWithAssembly = breakdownWithAssembly.slice(0, MAX_BREAKDOWN_IN_MERGED);
  }

  // Sanitize workflow_plan: enforce input=first, output=last, no mid-flow output nodes
  const sanitizedPlan = sanitizeWorkflowPlan(pBData.workflow_plan ?? []);

  // Enforce architectural ordering: auth → payment gate → data collect → AI → storage → integration → notify
  // This is deterministic — corrects any LLM ordering mistakes server-side, 100% reliably.
  const orderedPlan = enforceArchitecturalOrder(sanitizedPlan);

  // Build completePlan: inject synthetic nodes for phases the LLM skipped but the stack requires.
  // e.g.: stack has Lemon Squeezy → inject payment_gate decision node
  //        stack has Zapier       → inject integration_sync process node
  // Must run BEFORE Step C so the LLM sees these nodes and assigns the right tools to them.
  const completePlan = injectMissingPhaseNodes(orderedPlan, stack);

  // Inter-step abort check — Step C is the most expensive call (5
  // attempts on the cheap Flash model). Bail before paying for it.
  if (signal?.aborted) {
    return { ok: false, reason: 'aborted' };
  }

  let pCIntermediateData: z.infer<typeof stepCIntermediateSchema>;
  try {
    onProgress?.({ type: 'step-start', step: 'c', attempt });
    const tStepC = performance.now();
    const result = await generateStructured({
      callSite: 'pipeline_step_c',
      jsonSchema: PIPELINE_STEP_C_JSON_SCHEMA,
      // Step C is the workflow GRAPH generator — structural work, not
      // narrative. Creativity here is what causes most JSON failures
      // (the model "improvises" node types or invents tool ids). Pin
      // temperature low regardless of the outer attempt's temperature
      // so the first try lands a valid graph far more often.
      temperature: Math.min(temperature, 0.2),
      // 4_096 → 6_144: the original cap was tight for gpt-5 family models
      // that emit reasoning tokens before the actual workflow graph JSON.
      // Real-world Step C responses on a 10-node SaaS prompt landed at
      // 3500-4500 visible output tokens; with reasoning overhead the model
      // was hitting the 4_096 ceiling on first attempt, forcing the
      // truncation-retry path (audit § 1.5) to bump to 6_144 anyway. We
      // just start there. Non-reasoning models (gpt-4o-mini) emit ~2K
      // tokens and don't care about the headroom.
      maxTokens: 6_144,
      // Step C gets a generous retry budget because it sits at the END
      // of the pipeline: when it fails, we've already paid for A + B.
      // 4 retries (5 attempts) on the cheap Flash model recover ~95% of
      // first-try misses; the worst-case time cost is ~30s vs. losing
      // the whole pipeline.
      maxRetries: 4,
      perCallTimeoutMs: PIPELINE_STEP_TIMEOUT_MS.c,
      signal,
      modelOverride: devModelOverride,
      reasoningEffort: devReasoningEffort,
      messages: [
        { role: 'system', content: PIPELINE_STEP_C_SYSTEM },
        { role: 'user', content: buildStepCUserMessage(inputText, comfortLevel, primaryGoal, stack, completePlan, pBData.tool_slot_assignments) },
      ],
      validate: (raw) => {
        // Pre-validation auto-fix: most Step C failures are tiny
        // formatting issues the LLM makes — wrong enum casing, missing
        // `position`, null vs empty string, sanitization-incompatible
        // ids, dependency_slot null on a dependency edge, etc. Run all
        // of those through deterministic normalizers BEFORE zod sees
        // the object so the schema rejects only genuinely broken
        // outputs that need an actual retry. Cuts the retry rate on
        // Step C from ~5% to ~1%.
        const normalized = applyStepCAutoFixes(raw);
        const r = stepCIntermediateSchema.safeParse(normalized);
        return r.success
          ? { ok: true, value: r.data }
          : { ok: false, errorSummary: formatZodIssues(r.error) };
      },
    });
    onProgress?.({
      type: 'step-done',
      step: 'c',
      attempt,
      ms: Math.round(performance.now() - tStepC),
      usage: result.usage,
    });
    if (result.truncated) {
      console.warn('[pipeline] step C response truncated (finish_reason=length); consider raising maxTokens');
    }
    pCIntermediateData = result.parsed;
  } catch (err) {
    if (err instanceof AIAbortedError) {
      return { ok: false, reason: 'aborted' };
    }
    if (err instanceof AIStructuredError) {
      console.warn('[pipeline] step C failed after retries:', err.lastError);
      return { ok: false, reason: 'zod' };
    }
    throw err;
  }

  // Layer 2: compile tools_used into tool nodes + dependency edges
  const compiledGraph = compileToolsUsed(pCIntermediateData.workflow_graph, stack, completePlan);

  // Layer 2.5: override flow edges with deterministic order from completePlan.
  // Step C generates edges in LLM-chosen order — ELK uses edges for layout,
  // so we MUST replace them here to guarantee correct diagram positioning.
  const graphWithEnforcedEdges = enforceFlowEdges(compiledGraph, completePlan);

  // Layer 3: validate final WorkflowGraph
  const pCFinal = workflowGraphSchema.safeParse(graphWithEnforcedEdges);
  if (!pCFinal.success) {
    console.warn('[pipeline] step C final graph zod', JSON.stringify(pCFinal.error.issues, null, 2));
    return { ok: false, reason: 'zod' };
  }

  // Programmatically replace the LLM's placeholder with the real server-computed cost
  const computedCost = computeTotalMvpCost(stack);
  const computedBlindSpots = computeBlindSpotsFromMarkdown(breakdownWithAssembly);
  const heroMetrics = {
    ...pBData.hero_metrics,
    total_mvp_cost: {
      ...pBData.hero_metrics.total_mvp_cost,
      value: computedCost,
    },
    blind_spots: {
      ...pBData.hero_metrics.blind_spots,
      value: computedBlindSpots ?? pBData.hero_metrics.blind_spots.value,
    },
  };

  const requestedNoteLabels =
    stepA.requested_tools_raw.length > 0
      ? displayLabelsForRequestedToolsRaw(stepA.requested_tools_raw)
      : undefined;

  const droppedForArchitectNote = pruneDroppedToolsCoveredByStack(stepA.dropped_user_tools, [
    stepA.canonical_stack,
    stack,
  ]);

  const hasUserSpecifiedTools = stepA.requested_tools_raw.length > 0;

  let finalAdvisory = composeDeterministicArchitectNote(
    stepA.canonical_stack,
    stack,
    architectFlags,
    droppedForArchitectNote,
    ruleEvents,
    requestedNoteLabels,
    hasUserSpecifiedTools
  );
  const polish = pBData.architect_advisory?.trim() ?? null;
  const polishUse = polish && polish !== '' && !/^null$/i.test(polish) ? polish : null;
  finalAdvisory = appendOptionalArchitectPolish(finalAdvisory, polishUse);
  // Sweep em dashes from the composed advisory so any LLM polish slip-up
  // can't reach the UI. Deterministic rationale is already em-dash-free.
  finalAdvisory = stripEmDashes(finalAdvisory);

  const merged: TechBlueprintResponseParsed = {
    is_valid_architecture_request: true,
    blueprint_title: stepA.blueprint_title,
    rejection_message: null,
    hero_metrics: heroMetrics,
    breakdown_markdown: breakdownWithAssembly,
    workflow_graph: pCFinal.data,
    architect_advisory: finalAdvisory,
  };

  const final = techBlueprintResponseSchema.safeParse(merged);
  if (!final.success) {
    console.warn('[pipeline] merged techBlueprintResponse zod', final.error.issues);
    return { ok: false, reason: 'merge' };
  }

  return {
    ok: true,
    merged: final.data,
    canonicalStack: stack,
    rawForAlignment: buildScratchpadRawForAlignment(stack),
  };
}

export async function runSplitBlueprintPipeline(
  input: {
    inputText: string;
    comfortLevel: string;
    primaryGoal: string;
  },
  options?: {
    onProgress?: PipelineProgressCallback;
    signal?: AbortSignal;
    /**
     * Dev-only request-level model override forwarded to every Step A/B/C
     * `generateStructured` call. The /api/generate route MUST guard the
     * upstream param behind `process.env.NODE_ENV === 'development'`; the
     * pipeline itself doesn't re-check (it just forwards). Used by the
     * model-comparison dropdown in PromptInput.
     */
    devModelOverride?: string;
    /**
     * Dev-only reasoning_effort override. Same dev-gate rules — guarded
     * by the route before reaching here. Only meaningful for gpt-5
     * family + o-series models; provider ignores it otherwise.
     */
    devReasoningEffort?: import('@/lib/ai').AIReasoningEffort;
  },
): Promise<SplitPipelineResult> {
  let last: SplitPipelineResult = { ok: false, reason: 'zod' };
  const tPipelineStart = performance.now();
  let lastAttemptMs = 0;
  for (let attempt = 0; attempt < PIPELINE_ATTEMPTS; attempt++) {
    // Outer-retry abort check — never start a fresh attempt if the caller
    // already gave up. Each `Once` call also self-checks before paying for
    // its first LLM round-trip.
    if (options?.signal?.aborted) {
      return { ok: false, reason: 'aborted' };
    }
    // Wall-clock budget guard (audit § 2.7). Refuse to start the NEXT
    // attempt when the just-completed attempt's duration predicts a
    // budget overrun. Only fires from attempt 2 onwards (we always run
    // the first attempt) and only when the prior attempt actually took
    // measurable time.
    if (attempt > 0 && lastAttemptMs > 0) {
      const elapsedMs = performance.now() - tPipelineStart;
      if (
        shouldShortCircuitOuterRetry({
          elapsedMs,
          lastAttemptMs,
          budgetMs: PIPELINE_WALL_CLOCK_BUDGET_MS,
        })
      ) {
        console.warn(
          `[pipeline] wall-clock budget short-circuit: elapsed=${Math.round(elapsedMs)}ms + estimated_next=${Math.round(lastAttemptMs)}ms > budget=${PIPELINE_WALL_CLOCK_BUDGET_MS}ms; returning last failure (${last.ok ? 'ok' : last.reason})`,
        );
        return last;
      }
    }
    const temperature = attempt === 0 ? 0.7 : 0.35;
    const tAttemptStart = performance.now();
    last = await runSplitBlueprintPipelineOnce(
      input,
      temperature,
      attempt + 1,
      options?.onProgress,
      options?.signal,
      options?.devModelOverride,
      options?.devReasoningEffort,
    );
    lastAttemptMs = performance.now() - tAttemptStart;
    if (last.ok) {
      if (attempt > 0) {
        console.warn(`[pipeline] succeeded on attempt ${attempt + 1}/${PIPELINE_ATTEMPTS}`);
      }
      return last;
    }
    // Abort short-circuits the outer retry loop too — no point spending
    // another full A+B+C run if the consumer is gone.
    if (last.reason === 'aborted') {
      return last;
    }
    if (attempt < PIPELINE_ATTEMPTS - 1) {
      console.warn(
        `[pipeline] attempt ${attempt + 1}/${PIPELINE_ATTEMPTS} failed (${last.reason}) in ${Math.round(lastAttemptMs)}ms, retrying with lower temperatureâ€¦`
      );
    }
  }
  return last;
}

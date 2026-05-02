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
import { getToolById } from '@/lib/catalog/lookup';
import { openai, buildUserMessage, getAssistantTextContent } from '@/lib/openai';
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
import { assertStackExplainable } from './architect-invariants';
import { evaluateArchitectRules } from './architect-rules';
import type { ArchitectRuleEvent } from './rule-events';
import { formatForecastUsd, injectAssembledStackSections } from './assemble-markdown';
import {
  PIPELINE_STEP_A_SYSTEM,
  PIPELINE_STEP_B_SYSTEM,
  PIPELINE_STEP_C_SYSTEM,
  buildStepARepairUserMessage,
} from './prompts';
import {
  PIPELINE_STEP_A_JSON_SCHEMA,
  PIPELINE_STEP_B_JSON_SCHEMA,
  PIPELINE_STEP_C_JSON_SCHEMA,
} from './response-schemas';

/** Step A model output before server-side resolution to `canonical_stack`. */
const pipelineStepARawResponseSchema = z.object({
  is_valid_architecture_request: z.boolean(),
  blueprint_title: z.union([z.string().max(200), z.null()]),
  rejection_message: z.union([z.string().max(8_000), z.null()]),
  architect_advisory: z.union([z.string().max(2_000), z.null()]),
  dropped_user_tools: z.array(z.string().max(200)).max(40),
  requested_tools_raw: z.array(z.string().max(200)).max(64),
  requested_capabilities_raw: z.array(z.string().max(120)).max(40),
});

const pipelineStepAResponseSchema = pipelineStepARawResponseSchema.extend({
  canonical_stack: canonicalStackArraySchema,
});

const pipelineStepBWorkflowPlanItemSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  intent: z.union([z.string().max(500), z.null()]),
  node_type: z.enum(['input', 'process', 'output', 'decision']),
});

const pipelineStepBResponseSchema = z.object({
  hero_metrics: heroMetricsSchema,
  tool_justifications: z.record(z.string(), z.string()).default({}),
  breakdown_markdown: z.string().min(1).max(80_000),
  architect_advisory: architectAdvisoryFieldSchema,
  workflow_plan: z.array(pipelineStepBWorkflowPlanItemSchema).max(50).optional().default([]),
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

const stepCIntermediateSchema = z.object({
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
  if (plan.length === 0) return plan;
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

function classifyStepPhase(item: WorkflowPlanItem): PhaseRank {
  // Locked positions
  if (item.node_type === 'input') return 0;
  if (item.node_type === 'output') return 9;

  // Combine all text signals for keyword matching
  const text = `${item.id} ${item.title} ${item.intent ?? ''}`.toLowerCase();

  // AUTH — must happen before anything else
  if (/\b(auth|login|sign.?up|sign.?in|authenticat|verif|session|credential|identity|register|onboard)\b/.test(text)) return 1;

  // PAYMENT / SUBSCRIPTION GATE — before premium features
  if (/\b(payment|billing|checkout|subscription|stripe|lemon.?squeezy|paddle|pay|purchase|plan|tier|upgrade|gate|paywall|monetiz)\b/.test(text)) return 2;

  // DATA COLLECTION / SCRAPING — feeds the AI (for data_and_scraping category)
  if (/\b(scrape|scraping|crawl|crawling|collect|ingest|fetch.?data|data.?collect|pipeline|extract|harvest|apify|firecrawl)\b/.test(text)) return 3;

  // AI / LLM / CORE FEATURE PROCESSING
  if (/\b(ai|generate|generat|llm|model|inference|content.?plan|content.?creat|gpt|deepseek|openai|anthropic|completion|predict|process|analyz|transform|caption|hashtag|post.?idea)\b/.test(text)) return 4;

  // STORAGE / DATABASE
  if (/\b(store|storage|save|persist|database|db|airtable|supabase|record|insert|write|cache|archive|index)\b/.test(text)) return 5;

  // INTEGRATION / AUTOMATION / WEBHOOKS
  if (/\b(integrat|automat|sync|webhook|zapier|n8n|make|trigger|pipeline|workflow|connect|dispatch)\b/.test(text)) return 6;

  // OBSERVE / MONITORING / DEPLOY (for core_dev_tools category)
  if (/\b(monitor|analyt|observ|log|sentry|deploy|ci.?cd|release|metric|track|dashboar)\b/.test(text)) return 7;

  // NOTIFICATION / DELIVERY — always near the end
  if (/\b(notif|email|send|alert|message|resend|sendgrid|twilio|sms|push|deliver|mail|dispatch)\b/.test(text)) return 8;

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

function compileToolsUsed(
  intermediate: z.infer<typeof stepCIntermediateSchema>['workflow_graph'],
  stack: CanonicalStackEntry[],
  planIntentMap: Map<string, string> = new Map()
): import('@/lib/types').WorkflowGraph {
  const ZERO = { x: 0, y: 0 };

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

  // First pass: add primary nodes (with subtext sanitization)
  for (const node of intermediate.nodes) {
    const rawSubtext = node.data.subtext ?? '';
    // Replace placeholder subtexts ("Dependency", "dependency", single words, empty)
    // with the plan's intent for this step, falling back to empty string
    const isPlaceholder =
      rawSubtext.trim().length === 0 ||
      /^dependency$/i.test(rawSubtext.trim()) ||
      rawSubtext.trim().split(/\s+/).length <= 1;
    const subtext = isPlaceholder
      ? (planIntentMap.get(node.id) ?? '')
      : rawSubtext;

    const primaryNode: import('@/lib/types').WorkflowNode = {
      id: node.id,
      position: node.position ?? ZERO,
      data: { label: node.data.label, subtext },
      type: (node.type === 'default' ? 'process' : node.type) as import('@/lib/types').WorkflowNode['type'],
      role: 'primary',
    };
    compiledNodes.push(primaryNode);
    existingNodeIds.add(node.id);
  }

  // Second pass: for each primary node, compile its tools_used into tool nodes + dependency edges
  for (const node of intermediate.nodes) {
    const toolsUsed = node.tools_used ?? [];
    for (const tu of toolsUsed) {
      const catalogId = tu.catalog_id?.trim() ?? null;
      const customName = tu.custom_name?.trim() ?? null;

      let displayLabel: string | null = null;
      let toolKey: string; // unique key for deduplication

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
        // Tool node already created â€” reuse its id for multi-step tools
        nodeId = seenToolKeyMap.get(toolKey)!;
      }

      // Create dependency edge (tool â†’ primary)
      const slot = normalizeDependencySlot(tu.slot);
      let edgeId = `dep-${nodeId}-${node.id}`;
      let en = 0;
      while (existingEdgeIds.has(edgeId)) {
        en += 1;
        edgeId = `dep-${nodeId}-${node.id}-${en}`;
      }
      existingEdgeIds.add(edgeId);
      compiledEdges.push({
        id: edgeId,
        source: nodeId,
        target: node.id,
        animated: false,
        label: null,
        kind: 'dependency',
        dependency_slot: slot,
      });
    }
  }

  // Add flow edges between primary nodes (from LLM)
  for (const fe of intermediate.flow_edges ?? []) {
    if (!existingNodeIds.has(fe.source) || !existingNodeIds.has(fe.target)) continue;
    let edgeId = fe.id.trim().replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 80) || 'flow-edge';
    let en = 0;
    while (existingEdgeIds.has(edgeId)) {
      en += 1;
      edgeId = `${fe.id}-${en}`;
    }
    existingEdgeIds.add(edgeId);
    compiledEdges.push({
      id: edgeId,
      source: fe.source,
      target: fe.target,
      animated: fe.animated ?? false,
      label: fe.label ?? null,
      kind: 'flow',
      dependency_slot: null,
    });
  }

  // Deterministic fallback: ensure every consecutive primary-node pair has a flow edge.
  // This covers cases where the LLM omits flow_edges entirely, preserving plan order.
  // Uses the order of nodes as they appear in the intermediate graph (which mirrors workflow_plan).
  const primaryNodeIds = intermediate.nodes
    .filter((n) => !existingNodeIds.has(`tool-${n.id}`)) // these are all primary nodes
    .map((n) => n.id);

  // Actually use compiledNodes primary order (role=primary, in order added)
  const orderedPrimaryIds = compiledNodes
    .filter((n) => n.role === 'primary')
    .map((n) => n.id);

  const flowPairs = new Set<string>();
  for (const e of compiledEdges) {
    if (e.kind === 'flow') flowPairs.add(`${e.source}→${e.target}`);
  }

  for (let i = 0; i < orderedPrimaryIds.length - 1; i++) {
    const src = orderedPrimaryIds[i];
    const tgt = orderedPrimaryIds[i + 1];
    const pairKey = `${src}→${tgt}`;
    if (flowPairs.has(pairKey)) continue; // already exists
    // Check if the LLM created a non-sequential edge (decision branches etc.)
    // Only add fallback edge if NO outgoing flow edge exists from src at all
    const hasOutgoing = compiledEdges.some((e) => e.kind === 'flow' && e.source === src);
    if (hasOutgoing) continue; // LLM made a decision branch — don't override
    const fallbackId = `flow-${src}-${tgt}`;
    if (existingEdgeIds.has(fallbackId)) continue;
    existingEdgeIds.add(fallbackId);
    flowPairs.add(pairKey);
    compiledEdges.push({
      id: fallbackId,
      source: src,
      target: tgt,
      animated: false,
      label: null,
      kind: 'flow',
      dependency_slot: null,
    });
  }

  // Suppress unused variable warning
  void primaryNodeIds;

  return { nodes: compiledNodes, edges: compiledEdges };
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
  ruleEvents: ArchitectRuleEvent[]
): string {
  const flagsBlock =
    architectFlags.length === 0
      ? 'ARCHITECT_FLAGS_JSON: []'
      : `ARCHITECT_FLAGS_JSON (compact audit strings â€” context only; do NOT paste into architect_advisory):\n${JSON.stringify(architectFlags, null, 2)}`;
  const eventsBlock =
    ruleEvents.length === 0
      ? 'RULE_EVENTS_JSON: []'
      : `RULE_EVENTS_JSON (authoritative stack mutations â€” align narrative; do NOT contradict):\n${JSON.stringify(ruleEvents, null, 2)}`;
  return `${buildUserMessage(inputText, comfortLevel, primaryGoal)}

${eventsBlock}

${flagsBlock}

CANONICAL_STACK_JSON (for alignment only; do NOT write ## Financial Forecast or ## The Recommended Stack â€” the server injects them from this plan):
${JSON.stringify(stack)}`;
}

function buildStepCUserMessage(
  inputText: string,
  comfortLevel: string,
  primaryGoal: string,
  stack: CanonicalStackEntry[],
  workflowPlan: WorkflowPlanItem[]
): string {
  const stackIdentityList = stack
    .map((e) => (isCatalogStackIdEntry(e) ? e : `custom:${e.name}`))
    .join('\n');

  const planBlock =
    workflowPlan.length > 0
      ? `WORKFLOW_PLAN (use these steps EXACTLY as primary nodes — do NOT invent, rename, or skip any):\n${JSON.stringify(workflowPlan, null, 2)}`
      : 'WORKFLOW_PLAN: [] (no plan provided — derive steps logically from CANONICAL_STACK and user request)';

  return `${buildUserMessage(inputText, comfortLevel, primaryGoal)}

${planBlock}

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
  | { ok: false; reason: 'zod' | 'merge' };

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

function parseJson(raw: string | null | undefined): unknown {
  if (raw == null || raw === '') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function computeBlindSpotsFromMarkdown(markdown: string): string | null {
  const m = markdown.match(/##\s+Technical Blind Spots\s*\n([\s\S]*?)(?:\n##\s+|$)/i);
  if (!m?.[1]) return null;
  const section = m[1];
  const bulletMatches = section.match(/^\s*[-*]\s+/gm) ?? [];
  if (bulletMatches.length > 0) return String(bulletMatches.length);
  const calloutMatches = section.match(/^\s*âš ï¸\s+/gm) ?? [];
  if (calloutMatches.length > 0) return String(calloutMatches.length);
  return null;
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
function normalizeWorkflowGraphEdges(raw: unknown): unknown {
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

  // Build a map from original node id â†’ sanitized id so edge source/target refs stay consistent
  const nodes = wgObj.nodes;
  const idRemap = new Map<string, string>();
  let normalizedNodes = nodes;
  const VALID_NODE_TYPES = new Set(['input', 'default', 'output', 'decision', 'process']);

  if (Array.isArray(nodes)) {
    normalizedNodes = nodes.map((node: unknown) => {
      if (!node || typeof node !== 'object') return node;
      const n = node as Record<string, unknown>;
      const origId = typeof n.id === 'string' ? n.id : '';
      const newId = sanitizeId(n.id) as string;
      if (origId && origId !== newId) idRemap.set(origId, newId);
      // Normalize invalid node type â†’ 'default'
      const nodeType = typeof n.type === 'string' && VALID_NODE_TYPES.has(n.type) ? n.type : 'default';
      // Normalize invalid node role â†’ 'primary'
      const nodeRole = n.role === 'tool' ? 'tool' : 'primary';
      return { ...n, id: newId, type: nodeType, role: nodeRole };
    });
  }

  const edges = wgObj.edges;
  let normalizedEdges = edges;
  if (Array.isArray(edges)) {
    normalizedEdges = edges.map((edge: unknown) => {
      if (!edge || typeof edge !== 'object') return edge;
      const e = edge as Record<string, unknown>;
      const kind = typeof e.kind === 'string' ? e.kind : 'flow';

      // Remap source/target if node id was sanitized
      const source = typeof e.source === 'string' ? (idRemap.get(e.source) ?? sanitizeId(e.source)) : e.source;
      const target = typeof e.target === 'string' ? (idRemap.get(e.target) ?? sanitizeId(e.target)) : e.target;
      const edgeId = sanitizeId(e.id);

      if (kind === 'dependency') {
        // dependency edges must have a non-null dependency_slot
        const slot = (!e.dependency_slot || e.dependency_slot === null) ? 'other' : e.dependency_slot;
        return { ...e, id: edgeId, source, target, kind: 'dependency', dependency_slot: slot };
      } else {
        // flow edges must have dependency_slot = null
        return { ...e, id: edgeId, source, target, kind: 'flow', dependency_slot: null };
      }
    });
  }

  return {
    ...obj,
    workflow_graph: { ...wgObj, nodes: normalizedNodes, edges: normalizedEdges },
  };
}


function warnFinishReason(phase: 'A' | 'B' | 'C', choice: { finish_reason?: string | null } | undefined) {
  if (choice?.finish_reason === 'length') {
    console.warn(`[pipeline] step ${phase} response truncated (finish_reason=length); consider raising max_tokens`);
  }
}

async function runSplitBlueprintPipelineOnce(
  input: { inputText: string; comfortLevel: string; primaryGoal: string },
  temperature: number
): Promise<SplitPipelineResult> {
  const { inputText, comfortLevel, primaryGoal } = input;

  const rA = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    temperature,
    max_tokens: 4_096,
    response_format: {
      type: 'json_schema',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      json_schema: PIPELINE_STEP_A_JSON_SCHEMA as any,
    },
    messages: [
      { role: 'system', content: PIPELINE_STEP_A_SYSTEM },
      { role: 'user', content: buildStepAUserMessage(inputText, comfortLevel, primaryGoal) },
    ],
  });
  warnFinishReason('A', rA.choices[0]);
  let jA = parseJson(getAssistantTextContent(rA.choices[0]?.message));
  let stepAResult = parseAndNormalizeStepA(jA, { inputText });

  if (!stepAResult.ok) {
    const assistantDump =
      jA !== null && typeof jA === 'object' ? JSON.stringify(jA) : String(jA ?? 'null');
    console.warn('[pipeline] step A first pass failed:', stepAResult.errorSummary);

    const rRepair = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      temperature: Math.min(temperature, 0.35),
      max_tokens: 4_096,
      response_format: {
        type: 'json_schema',
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        json_schema: PIPELINE_STEP_A_JSON_SCHEMA as any,
      },
      messages: [
        { role: 'system', content: PIPELINE_STEP_A_SYSTEM },
        { role: 'user', content: buildStepAUserMessage(inputText, comfortLevel, primaryGoal) },
        { role: 'assistant', content: assistantDump },
        {
          role: 'user',
          content: buildStepARepairUserMessage(
            stepAResult.errorSummary,
            inputText,
            comfortLevel,
            primaryGoal
          ),
        },
      ],
    });
    warnFinishReason('A', rRepair.choices[0]);
    jA = parseJson(getAssistantTextContent(rRepair.choices[0]?.message));
    stepAResult = parseAndNormalizeStepA(jA, { inputText });
  }

  if (!stepAResult.ok) {
    console.warn('[pipeline] step A zod', stepAResult.errorSummary);
    return { ok: false, reason: 'zod' };
  }
  let stepA = stepAResult.stepA;

  if (!stepA.is_valid_architecture_request) {
    const hasStackSignal = stepA.canonical_stack.length > 0;
    const hasDroppedSignal = stepA.dropped_user_tools.some((s) => s.trim().length > 0);
    if (!hasStackSignal && !hasDroppedSignal) {
      const merged: TechBlueprintResponseParsed = {
        is_valid_architecture_request: false,
        blueprint_title: stepA.blueprint_title,
        rejection_message:
          stepA.rejection_message?.trim() ||
          'This request is outside the supported scope for Tech Blueprint Architect.',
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

  const rB = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    temperature,
    max_tokens: 12_000,
    response_format: {
      type: 'json_schema',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      json_schema: PIPELINE_STEP_B_JSON_SCHEMA as any,
    },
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
          ruleEvents
        ),
      },
    ],
  });
  warnFinishReason('B', rB.choices[0]);
  const jB = parseJson(getAssistantTextContent(rB.choices[0]?.message));
  const pB = pipelineStepBResponseSchema.safeParse(jB);
  if (!pB.success) {
    console.warn('[pipeline] step B zod', JSON.stringify(pB.error.issues, null, 2));
    return { ok: false, reason: 'zod' };
  }

  let breakdownWithAssembly = injectAssembledStackSections(
    pB.data.breakdown_markdown,
    stack,
    pB.data.tool_justifications
  );
  if (breakdownWithAssembly.length > MAX_BREAKDOWN_IN_MERGED) {
    console.warn(
      `[pipeline] breakdown after assembly ${breakdownWithAssembly.length} chars; truncating to ${MAX_BREAKDOWN_IN_MERGED}`
    );
    breakdownWithAssembly = breakdownWithAssembly.slice(0, MAX_BREAKDOWN_IN_MERGED);
  }

  // Sanitize workflow_plan: enforce input=first, output=last, no mid-flow output nodes
  const sanitizedPlan = sanitizeWorkflowPlan(pB.data.workflow_plan ?? []);

  // Enforce architectural ordering: auth → payment gate → data collect → AI → storage → integration → notify
  // This is deterministic — corrects any LLM ordering mistakes server-side, 100% reliably.
  const orderedPlan = enforceArchitecturalOrder(sanitizedPlan);

  // Build intent map for subtext fallback (plan id → intent)
  const planIntentMap = new Map<string, string>();
  for (const item of orderedPlan) {
    if (item.intent) planIntentMap.set(item.id, item.intent);
  }

  const rC = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    temperature,
    max_tokens: 4_096,
    response_format: {
      type: 'json_schema',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      json_schema: PIPELINE_STEP_C_JSON_SCHEMA as any,
    },
    messages: [
      { role: 'system', content: PIPELINE_STEP_C_SYSTEM },
      { role: 'user', content: buildStepCUserMessage(inputText, comfortLevel, primaryGoal, stack, orderedPlan) },
    ],
  });
  warnFinishReason('C', rC.choices[0]);
  const jC = parseJson(getAssistantTextContent(rC.choices[0]?.message));

  // Layer 1: parse intermediate (tools_used on primary nodes)
  const pCIntermediate = stepCIntermediateSchema.safeParse(jC);
  if (!pCIntermediate.success) {
    console.warn('[pipeline] step C intermediate zod', JSON.stringify(pCIntermediate.error.issues, null, 2));
    return { ok: false, reason: 'zod' };
  }

  // Layer 2: compile tools_used into tool nodes + dependency edges
  const compiledGraph = compileToolsUsed(pCIntermediate.data.workflow_graph, stack, planIntentMap);

  // Layer 3: validate final WorkflowGraph
  const pCFinal = workflowGraphSchema.safeParse(compiledGraph);
  if (!pCFinal.success) {
    console.warn('[pipeline] step C final graph zod', JSON.stringify(pCFinal.error.issues, null, 2));
    return { ok: false, reason: 'zod' };
  }

  // Programmatically replace the LLM's placeholder with the real server-computed cost
  const computedCost = computeTotalMvpCost(stack);
  const computedBlindSpots = computeBlindSpotsFromMarkdown(breakdownWithAssembly);
  const heroMetrics = {
    ...pB.data.hero_metrics,
    total_mvp_cost: {
      ...pB.data.hero_metrics.total_mvp_cost,
      value: computedCost,
    },
    blind_spots: {
      ...pB.data.hero_metrics.blind_spots,
      value: computedBlindSpots ?? pB.data.hero_metrics.blind_spots.value,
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

  let finalAdvisory = composeDeterministicArchitectNote(
    stepA.canonical_stack,
    stack,
    architectFlags,
    droppedForArchitectNote,
    ruleEvents,
    requestedNoteLabels
  );
  if (finalAdvisory) {
    const polish = pB.data.architect_advisory?.trim() ?? null;
    const polishUse =
      polish && polish !== '' && !/^null$/i.test(polish) ? polish : null;
    finalAdvisory = appendOptionalArchitectPolish(finalAdvisory, polishUse);
  }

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

export async function runSplitBlueprintPipeline(input: {
  inputText: string;
  comfortLevel: string;
  primaryGoal: string;
}): Promise<SplitPipelineResult> {
  let last: SplitPipelineResult = { ok: false, reason: 'zod' };
  for (let attempt = 0; attempt < PIPELINE_ATTEMPTS; attempt++) {
    const temperature = attempt === 0 ? 0.7 : 0.35;
    last = await runSplitBlueprintPipelineOnce(input, temperature);
    if (last.ok) {
      if (attempt > 0) {
        console.warn(`[pipeline] succeeded on attempt ${attempt + 1}/${PIPELINE_ATTEMPTS}`);
      }
      return last;
    }
    if (attempt < PIPELINE_ATTEMPTS - 1) {
      console.warn(
        `[pipeline] attempt ${attempt + 1}/${PIPELINE_ATTEMPTS} failed (${last.reason}), retrying with lower temperatureâ€¦`
      );
    }
  }
  return last;
}

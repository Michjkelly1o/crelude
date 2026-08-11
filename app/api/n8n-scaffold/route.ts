/**
 * POST /api/n8n-scaffold
 *
 * Returns the generated n8n workflow scaffold for ONE primary node within
 * a blueprint. Two paths share this endpoint:
 *
 *   - PARENT generation     (PR 2): omit `sub_workflow_id` in the body
 *   - DRILL-DOWN generation (PR 3): include `sub_workflow_id` — must match
 *     the `id` of an Execute Workflow node inside the cached parent
 *
 * Cache layers (spec § 7.0):
 *   L1 — `useState` per mount (client-side; not this route's concern)
 *   L2 — `n8n_workflows_cache` JSONB column on the blueprint row
 *        Shape: `{ [primaryId]: { parent, sub_workflows: { [subId]: ... } } }`
 *   L3 — OpenAI structured-output call (only on L2 miss)
 *
 * Once L2 is written, the scaffold is FROZEN — same blueprint+primary (+sub)
 * returns the same payload across refreshes, sessions, and devices. The
 * route only writes to L2 if the AI Safety Contract (`lib/n8n-scaffold/
 * safety.ts`) passes end to end. A bad LLM response → user sees an error
 * and retries; we never lock in malformed output.
 *
 * Why the quota gate (added 2026-06 after the pre-prod audit)? The
 * tuple cache is the PRIMARY cost bound — each
 * (blueprint, primary_node_id, sub_workflow_id?) triggers at most one
 * cold-path call per blueprint lifetime. But a malicious user can
 * combine `/api/generate`'s daily quota (5 blueprints) with the
 * ~20 nodes-per-blueprint surface across 4 secondary routes to fire
 * up to ~800 cold-path LLM calls/day — a 5-figure annual loss in the
 * worst case. The shared `enforceSecondaryQuota` gate adds defense in
 * depth (IP rate limit + per-user, per-route burst + daily) without
 * weakening the cache contract.
 */

import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';
import { z } from 'zod';

import { getServiceSupabase } from '@/lib/supabase-server';
import { cacheMergeWithCAS } from '@/lib/cache-cas';
import { AIStructuredError, generateStructured } from '@/lib/ai';
import { enforceSecondaryQuota } from '@/lib/secondary-llm-quota-gate';
import type { AITokenUsage } from '@/lib/ai/types';
import { recordRun, truncatePrompt } from '@/lib/test-harness/capture';
import { estimateCostUsd } from '@/lib/test-harness/pricing';
import {
  primaryNodesWithN8n,
  getN8nToolForPrimary,
} from '@/lib/catalog/n8n-capability';
import {
  N8N_WRAPPER_JSON_SCHEMA,
  N8N_SCAFFOLD_SCHEMA_VERSION,
  n8nWrapperResponseZod,
  parsedN8nWorkflowSchema,
  parseN8nWorkflowsCache,
  type N8nScaffoldEntry,
  type N8nWorkflowsCache,
  type ParsedN8nWorkflow,
} from '@/lib/n8n-scaffold/schemas';
import {
  N8N_SYSTEM_PROMPT,
  buildN8nUserPrompt,
  buildN8nSubWorkflowPrompt,
} from '@/lib/n8n-scaffold/prompt';
import {
  normalizeAndSanitizeN8nWorkflow,
  detectCredentialLeak,
} from '@/lib/n8n-scaffold/safety';
import type { WorkflowGraph, WorkflowNode } from '@/lib/types';

export const runtime = 'nodejs';
/**
 * Route-level wall-clock budget. n8n scaffold generation calls a
 * reasoning-class model (gpt-5 family + o-series) when the dev dropdown
 * overrides the default — at `medium` / `high` effort the "thinking"
 * phase can run 60-180s before the first visible token. The JSON
 * scaffolding output is also large (parent + sub-workflows). Mirrors
 * /api/ai-prompts + /api/generate's 300s ceiling (Vercel Pro's hard
 * cap). Per-LLM-call budget on `generateStructured` below.
 */
export const maxDuration = 300;

// ─────────────────────────────────────────────────────────────────────────────
// Request body
// ─────────────────────────────────────────────────────────────────────────────
//
// `sub_workflow_id` is optional:
//   - absent  → generate the parent coordinator (PR 2 path)
//   - present → generate a drill-down sub-workflow (PR 3 path). Must match
//               the `id` of an Execute Workflow node inside the cached parent.

const requestBodySchema = z.object({
  blueprint_id: z.string().uuid(),
  primary_node_id: z.string().min(1).max(120),
  sub_workflow_id: z.string().min(1).max(120).optional(),
  /**
   * Per-Version Caches (Phase 4) — optional. When omitted OR equal
   * to the blueprint's CURRENT version id, the route falls through
   * to the pre-existing live-cache + generate path. When set to a
   * PAST version's id, the route ONLY reads from `version_caches`
   * for that (blueprint_id, version_id) pair and never invokes the
   * LLM. Past versions are read-only by design.
   */
  version_id: z.string().optional(),
  /**
   * Dev-only AI model override — only honored when
   * `process.env.NODE_ENV === 'development'`. Lets the dev model
   * dropdown route n8n scaffold generation through the same model
   * as the blueprint that picked it.
   */
  _devAiModel: z.string().max(120).optional().nullable(),
  /**
   * Dev-only reasoning_effort override (gpt-5 family + o-series only).
   */
  _devReasoningEffort: z
    .enum(['minimal', 'low', 'medium', 'high'])
    .optional()
    .nullable(),
});

// ─────────────────────────────────────────────────────────────────────────────
// DB row shape (lean: only the columns this route needs)
// ─────────────────────────────────────────────────────────────────────────────

interface BlueprintRowForN8n {
  id: string;
  user_id: string;
  input_text: string;
  workflow_json: WorkflowGraph | null;
  /** Always `unknown` on read — the cache shape is enforced by `parseN8nWorkflowsCache`. */
  n8n_workflows_cache: unknown;
  /** Per-Version Caches (Phase 4): used to resolve `version_id` against versions[]. */
  versions: Array<{ id?: unknown }> | null;
  current_version_index: number | null;
}

function safeParseJson(raw: string | null | undefined): unknown {
  if (!raw) return null;
  let text = raw.trim();
  // Strip a wrapping markdown code fence (```json … ``` or ``` … ```). Smaller
  // models (e.g. gpt-4o-mini) frequently fence the stringified n8n JSON even
  // when told not to, which otherwise fails JSON.parse → "inner n8n_json is
  // not valid JSON" → 502.
  const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) text = fenced[1].trim();
  try {
    return JSON.parse(text);
  } catch {
    // Fallback: the model added prose around the object — parse the outermost
    // {…} span. Best-effort; still returns null if the JSON is truncated or
    // genuinely malformed (the retry budget handles those).
    const first = text.indexOf('{');
    const last = text.lastIndexOf('}');
    if (first !== -1 && last > first) {
      try {
        return JSON.parse(text.slice(first, last + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Find a primary node by id within a graph. Returns null when the id is
 * missing OR the node isn't a primary. Tool nodes are intentionally rejected
 * because the n8n scaffold ALWAYS scaffolds a primary's task.
 */
function findPrimaryNode(
  graph: WorkflowGraph | null,
  primaryId: string,
): WorkflowNode | null {
  if (!graph?.nodes) return null;
  const node = graph.nodes.find((n) => n.id === primaryId);
  if (!node) return null;
  if ((node.role ?? 'primary') !== 'primary') return null;
  return node;
}

/**
 * The Execute Workflow node type string used by n8n. The drill-down path
 * verifies the `sub_workflow_id` resolves to a node of this exact type —
 * anything else is rejected as a hallucinated reference.
 */
const N8N_EXECUTE_WORKFLOW_TYPE = 'n8n-nodes-base.executeWorkflow';

/**
 * Validate-sanitize-validate pipeline for the LLM's raw response. Used as
 * the validator passed to `generateStructured()` — a failure at any step
 * triggers a repair retry via the abstraction's compensator.
 *
 * This is the heart of PR 2's safety contract: every rule in
 * `lib/n8n-scaffold/safety.ts` runs HERE, in order, and a single failure
 * at ANY step yields a non-ok result.
 */
function validateN8nResponse(
  raw: unknown,
):
  | { ok: true; value: { workflow: ParsedN8nWorkflow; instructionalMarkdown: string } }
  | { ok: false; errorSummary: string } {
  // Step 1: outer wrapper Zod (n8n_json must be a string, instructional_markdown must exist)
  const wrapperParsed = n8nWrapperResponseZod.safeParse(raw);
  if (!wrapperParsed.success) {
    return { ok: false, errorSummary: `wrapper: ${formatZodIssues(wrapperParsed.error)}` };
  }

  // Step 2: parse the inner stringified n8n JSON
  const innerJson = safeParseJson(wrapperParsed.data.n8n_json);
  if (innerJson === null) {
    return { ok: false, errorSummary: 'inner n8n_json is not valid JSON' };
  }

  // Step 3: validate the parsed inner shape
  const innerParsed = parsedN8nWorkflowSchema.safeParse(innerJson);
  if (!innerParsed.success) {
    return { ok: false, errorSummary: `inner: ${formatZodIssues(innerParsed.error)}` };
  }

  // Step 4: apply the safety contract (cap nodes, override layout,
  //         sanitize notes, strip orphan connections)
  const normalized = normalizeAndSanitizeN8nWorkflow(innerParsed.data);

  // Step 5: defense in depth — re-validate the post-sanitization shape
  const revalidated = parsedN8nWorkflowSchema.safeParse(normalized);
  if (!revalidated.success) {
    return { ok: false, errorSummary: `post-sanitization: ${formatZodIssues(revalidated.error)}` };
  }

  return {
    ok: true,
    value: {
      workflow: revalidated.data,
      instructionalMarkdown: wrapperParsed.data.instructional_markdown,
    },
  };
}

function formatZodIssues(e: z.ZodError): string {
  return e.issues
    .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('; ')
    .slice(0, 1500);
}

// ─────────────────────────────────────────────────────────────────────────────
// Route handler
// ─────────────────────────────────────────────────────────────────────────────

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  }
  Sentry.setUser({ id: userId });

  // ── 1. Parse + validate body ────────────────────────────────────────────────
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  const parsed = requestBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request: blueprint_id (uuid) and primary_node_id are required.' },
      { status: 400 },
    );
  }
  const { blueprint_id, primary_node_id, sub_workflow_id, version_id, _devAiModel, _devReasoningEffort } = parsed.data;

  // Dev-only model override — production silently ignores.
  const devModelOverride =
    process.env.NODE_ENV === 'development' && _devAiModel
      ? _devAiModel.trim() || undefined
      : undefined;
  if (devModelOverride) {
    console.warn(
      `[/api/n8n-scaffold] DEV model override: ${devModelOverride}`,
    );
  }
  const devReasoningEffort =
    process.env.NODE_ENV === 'development' && _devReasoningEffort
      ? _devReasoningEffort
      : undefined;
  if (devReasoningEffort) {
    console.warn(
      `[/api/n8n-scaffold] DEV reasoning effort: ${devReasoningEffort}`,
    );
  }
  const isDrillDown = Boolean(sub_workflow_id);

  const supabase = getServiceSupabase();

  // ── 2. Load the blueprint row (scoped to the signed-in user) ────────────────
  //
  // SELECT also pulls `versions` + `current_version_index` so we can
  // resolve `version_id` (when provided) against the live versions
  // array. Phase 4 — Per-Version Caches.
  const { data: row, error: selectError } = await supabase
    .from('blueprints')
    .select('id, user_id, input_text, workflow_json, n8n_workflows_cache, versions, current_version_index')
    .eq('id', blueprint_id)
    .eq('user_id', userId)
    .maybeSingle<BlueprintRowForN8n>();

  if (selectError) {
    console.error('[/api/n8n-scaffold] supabase select failed:', selectError);
    Sentry.captureException(selectError, {
      tags: { route: 'n8n-scaffold', phase: 'select' },
    });
    return NextResponse.json({ error: 'Failed to load blueprint.' }, { status: 500 });
  }
  if (!row) {
    return NextResponse.json({ error: 'Blueprint not found.' }, { status: 404 });
  }

  // ── 2.5 Past-version branch (Phase 4 — Per-Version Caches) ──────────
  //
  // Resolve `version_id` (when provided) against the live versions
  // array. Three outcomes:
  //   - Omitted OR matches current version's id → fall through to
  //     the existing live-cache + generate path.
  //   - Matches a PAST version → READ-ONLY lookup from `version_caches`.
  //     Past versions never invoke the LLM. The route extracts the
  //     entry for `primary_node_id` (drill-down ids resolve to the
  //     parent's sub_workflow_id field). Either missing → 404
  //     `VERSION_HAS_NO_CACHE`.
  //   - Unknown to the blueprint's versions array → 422 `UNKNOWN_VERSION`.
  if (version_id) {
    const versionsArr = Array.isArray(row.versions) ? row.versions : [];
    const currentIdx =
      typeof row.current_version_index === 'number'
        ? row.current_version_index
        : versionsArr.length - 1;
    const currentVersion = versionsArr[currentIdx];
    const currentVersionId =
      typeof currentVersion?.id === 'string' ? currentVersion.id : null;

    if (version_id !== currentVersionId) {
      const known = versionsArr.some(
        (v) => v && typeof v.id === 'string' && v.id === version_id,
      );
      if (!known) {
        return NextResponse.json(
          {
            error: 'Version not found for this blueprint.',
            code: 'UNKNOWN_VERSION',
          },
          { status: 422 },
        );
      }

      const { data: vc, error: vcError } = await supabase
        .from('version_caches')
        .select('n8n_workflows_cache')
        .eq('blueprint_id', blueprint_id)
        .eq('version_id', version_id)
        .maybeSingle<{ n8n_workflows_cache: unknown }>();

      if (vcError) {
        console.error(
          '[/api/n8n-scaffold] version_caches select failed:',
          vcError,
        );
        Sentry.captureException(vcError, {
          tags: { route: 'n8n-scaffold', phase: 'version-cache-read' },
          extra: { blueprintId: blueprint_id, versionId: version_id },
        });
        return NextResponse.json(
          { error: 'Failed to load version cache.' },
          { status: 500 },
        );
      }

      const cached = parseN8nWorkflowsCache(vc?.n8n_workflows_cache);
      const primaryEntry = cached[primary_node_id];

      if (!primaryEntry) {
        Sentry.addBreadcrumb({
          category: 'n8n-scaffold',
          level: 'info',
          message: 'no cache for past version + primary',
          data: {
            blueprintId: blueprint_id,
            versionId: version_id,
            primaryNodeId: primary_node_id,
            hasVersionCache: vc?.n8n_workflows_cache != null,
          },
        });
        return NextResponse.json(
          {
            error:
              "n8n scaffold wasn't generated for this version. Promote the version to use n8n Scaffolds.",
            code: 'VERSION_HAS_NO_CACHE',
          },
          { status: 404 },
        );
      }

      Sentry.addBreadcrumb({
        category: 'n8n-scaffold',
        level: 'info',
        message: 'past version L2 cache hit',
        data: {
          blueprintId: blueprint_id,
          versionId: version_id,
          primaryNodeId: primary_node_id,
          isDrillDown,
        },
      });

      // For drill-downs, surface the matching sub-workflow entry; for
      // parent calls, surface the parent entry. Mirrors the live-cache
      // payload shape (`{ scaffold, cached: true, ... }`) so the
      // client renders identically to a live-cache hit.
      if (isDrillDown && sub_workflow_id) {
        const sub = primaryEntry.sub_workflows?.[sub_workflow_id];
        if (!sub) {
          return NextResponse.json(
            {
              error:
                "n8n sub-workflow wasn't generated for this version. Promote the version to use n8n Scaffolds.",
              code: 'VERSION_HAS_NO_CACHE',
            },
            { status: 404 },
          );
        }
        return NextResponse.json({ scaffold: sub, cached: true });
      }
      return NextResponse.json({ scaffold: primaryEntry, cached: true });
    }
    // version_id matched current — fall through to live-cache path.
  }

  // ── 3. Validate primary_node_id + n8n dependency ──────────────────────────
  const graph = row.workflow_json ?? { nodes: [], edges: [] };
  const primary = findPrimaryNode(graph, primary_node_id);
  if (!primary) {
    return NextResponse.json(
      { error: 'Primary node not found in this blueprint.' },
      { status: 422 },
    );
  }
  if (graph.nodes.length === 0) {
    return NextResponse.json(
      { error: 'Blueprint has no workflow nodes to scaffold from.' },
      { status: 422 },
    );
  }

  const n8nPrimaries = primaryNodesWithN8n(graph);
  if (!n8nPrimaries.has(primary_node_id)) {
    return NextResponse.json(
      { error: "This primary node doesn't depend on n8n. The scaffold feature is only available on n8n-dependent steps." },
      { status: 422 },
    );
  }

  const tool = getN8nToolForPrimary(primary_node_id, graph);
  // Belt-and-suspenders: primaryNodesWithN8n + getN8nToolForPrimary should
  // return consistently, but if they disagree (e.g. catalog drift between
  // queries), fall back to the canonical "n8n" id.
  const toolDisplayName = tool?.toolDisplayName ?? 'n8n';

  // ── Empty-state guard ──────────────────────────────────────────────────────
  //
  // Block the OpenAI call when the primary has essentially no context for the
  // AI to work with: empty/short subtext AND a degenerate blueprint input.
  // The label alone is rarely enough to scaffold a workflow ("Step 1" or
  // "Process Data" → garbage in, garbage out). Returning 422 here means
  // zero OpenAI cost on inputs that would have produced low-quality output.
  //
  // The guard ONLY fires on parent generation. Drill-down requests already
  // require a cached parent, which means an earlier parent fetch succeeded
  // with adequate context — drilling into it is always allowed.
  if (!sub_workflow_id) {
    const subtextLen = (primary.data?.subtext ?? '').trim().length;
    const inputLen = row.input_text.trim().length;
    if (subtextLen < 8 && inputLen < 20) {
      return NextResponse.json(
        {
          error:
            "This workflow step doesn't have enough detail for an n8n scaffold. Edit the blueprint to add a longer description, then try again.",
        },
        { status: 422 },
      );
    }
  }

  // ── 4. Read the existing cache (used by both parent + drill-down paths) ────
  const existingCache: N8nWorkflowsCache = parseN8nWorkflowsCache(row.n8n_workflows_cache);
  const existingPrimaryEntry = existingCache[primary_node_id];

  // Drill-down preconditions — these run BEFORE any cache hit check so an
  // invalid drill-down request fails fast without leaking cached state.
  let drillDownContext: {
    sub_workflow_id: string;
    executeWorkflowNodeName: string;
    executeWorkflowNodeNotes: string;
  } | null = null;

  if (isDrillDown && sub_workflow_id) {
    // (a) Parent must already be cached. Drill-down can't precede parent
    //     generation — the sub_workflow_id is sourced from the parent's
    //     Execute Workflow nodes, so without a parent it can't be valid.
    if (!existingPrimaryEntry?.parent) {
      return NextResponse.json(
        {
          error:
            'Generate the parent scaffold first. Sub-workflows can only be created from the parent coordinator.',
        },
        { status: 422 },
      );
    }
    // (b) sub_workflow_id MUST match an Execute Workflow node in the cached
    //     parent. This is the SINGLE MOST IMPORTANT hallucination guard:
    //     it prevents the AI/client from fabricating sub-workflow ids that
    //     don't correspond to any anchor point in the parent flow.
    const parentNodes = existingPrimaryEntry.parent.n8n_json.nodes;
    const matchedNode = parentNodes.find((n) => n.id === sub_workflow_id);
    if (!matchedNode || matchedNode.type !== N8N_EXECUTE_WORKFLOW_TYPE) {
      return NextResponse.json(
        {
          error:
            "The requested sub-workflow doesn't match any Execute Workflow node in the parent scaffold.",
        },
        { status: 422 },
      );
    }
    drillDownContext = {
      sub_workflow_id,
      executeWorkflowNodeName: matchedNode.name,
      executeWorkflowNodeNotes: matchedNode.notes ?? '',
    };
  }

  // ── L2 cache hit (path-specific) → return the frozen entry immediately ────
  if (!isDrillDown && existingPrimaryEntry?.parent) {
    Sentry.addBreadcrumb({
      category: 'n8n-scaffold',
      level: 'info',
      message: 'L2 cache hit (parent)',
      data: {
        blueprintId: blueprint_id,
        primaryNodeId: primary_node_id,
        nodeCount: existingPrimaryEntry.parent.n8n_json.nodes.length,
      },
    });
    return NextResponse.json({
      kind: 'parent',
      scaffold: existingPrimaryEntry.parent,
      sub_workflows: existingPrimaryEntry.sub_workflows,
      cached: true,
    });
  }

  if (isDrillDown && drillDownContext) {
    const cachedSub =
      existingPrimaryEntry?.sub_workflows?.[drillDownContext.sub_workflow_id];
    if (cachedSub) {
      Sentry.addBreadcrumb({
        category: 'n8n-scaffold',
        level: 'info',
        message: 'L2 cache hit (sub_workflow)',
        data: {
          blueprintId: blueprint_id,
          primaryNodeId: primary_node_id,
          subWorkflowId: drillDownContext.sub_workflow_id,
          nodeCount: cachedSub.n8n_json.nodes.length,
        },
      });
      return NextResponse.json({
        kind: 'sub_workflow',
        sub_workflow_id: drillDownContext.sub_workflow_id,
        scaffold: cachedSub,
        cached: true,
      });
    }
  }

  // If the column had SOMETHING for this primary that the parser bailed on
  // (schema_version drift, corruption), log it before regenerating.
  if (
    !isDrillDown &&
    row.n8n_workflows_cache != null &&
    typeof row.n8n_workflows_cache === 'object' &&
    Object.prototype.hasOwnProperty.call(row.n8n_workflows_cache, primary_node_id) &&
    !existingPrimaryEntry?.parent
  ) {
    Sentry.captureMessage('n8n_workflows_cache entry unrecognized', {
      level: 'warning',
      tags: { route: 'n8n-scaffold', phase: 'cache-parse' },
      extra: { blueprintId: blueprint_id, primaryNodeId: primary_node_id },
    });
  }

  // ── 4.5. Cost-runaway gate (cold path only) ──────────────────────────────
  // BOTH L2 cache lookups missed; the route is committing to a paid LLM
  // call. Charge against the IP + per-user quota now — cache hits never
  // touch this gate so a busy user who only reads cached entries
  // doesn't burn their quota. See lib/secondary-llm-quota.ts for the
  // limits + the bypass env var.
  const quotaBlocked = await enforceSecondaryQuota(req, userId, 'n8n-scaffold');
  if (quotaBlocked) return quotaBlocked;

  // ── 5. Build the path-specific user prompt ─────────────────────────────────
  const userPrompt = drillDownContext
    ? buildN8nSubWorkflowPrompt({
        globalGoal: row.input_text,
        primaryLabel: primary.data?.label ?? '',
        primarySubtext: primary.data?.subtext ?? '',
        executeWorkflowNodeName: drillDownContext.executeWorkflowNodeName,
        executeWorkflowNodeNotes: drillDownContext.executeWorkflowNodeNotes,
        toolDisplayName,
      })
    : buildN8nUserPrompt({
        globalGoal: row.input_text,
        primaryLabel: primary.data?.label ?? '',
        primarySubtext: primary.data?.subtext ?? '',
        toolDisplayName,
        workflowGraph: graph,
      });

  // ── 6. L3: AI structured-output call (via lib/ai abstraction) ──────────────
  // Retry budget is owned by the provider's capabilities: 1 for OpenAI
  // (strict mode), 4 for DeepSeek (json-mode + schema-in-prompt). Each
  // failed attempt sends the validator's errorSummary back to the model
  // as a repair message — strictly better than the prior temperature-drop
  // retry, since the model now knows EXACTLY what failed.
  // Test-harness capture is bracketed around the LLM round-trip; see
  // /api/ai-prompts for rationale.
  const tLlmStart = performance.now();
  const harnessCallSite = isDrillDown ? 'n8n_sub_workflow' as const : 'n8n_parent' as const;
  const harnessPromptPreview = truncatePrompt(
    `primary: ${primary_node_id}${drillDownContext?.sub_workflow_id ? ` sub: ${drillDownContext.sub_workflow_id}` : ''} — ${row.input_text}`,
  );
  // Hoisted so the success-path recordRun can pick up token usage.
  let llmUsage: AITokenUsage | null = null;
  let cleanWorkflow: ParsedN8nWorkflow;
  let instructionalMarkdown = '';
  let attemptCount = 0;
  try {
    const result = await generateStructured({
      callSite: isDrillDown ? 'n8n_sub_workflow' : 'n8n_parent',
      jsonSchema: N8N_WRAPPER_JSON_SCHEMA,
      temperature: 0.3,
      // Raised 2_500 → 4_000 → 6_000. The wrapper carries BOTH a stringified
      // workflow (nodes + connections, connections emitted LAST) AND up to a
      // 600-word instructional_markdown, so a tight budget truncates the JSON
      // mid-string → "inner n8n_json is not valid JSON" → 502. 6_000 gives a
      // 10-node workflow + its notes real headroom. Still far under the
      // provider's 16_384 hard limit, and small next to the 70s per-call cap.
      maxTokens: 6_000,
      // This call site runs on gpt-4.1-mini (a FAST, non-reasoning model — see
      // PER_CALL_SITE_DEFAULT_MODEL in lib/ai), far better at emitting a
      // complete, valid stringified workflow JSON than gpt-4o-mini without
      // reasoning-model latency. OpenAI's inner-string shape can't be enforced
      // by strict mode, so the validator is the only guard — give it a real
      // repair budget: 4 attempts (maxRetries 3) × 70s = 280s, under the 300s
      // route maxDuration.
      perCallTimeoutMs: 70_000,
      maxRetries: 3,
      modelOverride: devModelOverride,
      reasoningEffort: devReasoningEffort,
      messages: [
        { role: 'system', content: N8N_SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
      validate: validateN8nResponse,
    });
    if (result.truncated) {
      console.warn('[/api/n8n-scaffold] response truncated; consider raising maxTokens');
    }
    cleanWorkflow = result.parsed.workflow;
    instructionalMarkdown = result.parsed.instructionalMarkdown;
    attemptCount = result.attempts;
    llmUsage = result.usage;
  } catch (err) {
    if (err instanceof AIStructuredError) {
      console.warn('[/api/n8n-scaffold] safety pipeline exhausted retries:', err.lastError);
      Sentry.captureMessage('n8n-scaffold safety pipeline failed', {
        level: 'warning',
        tags: {
          route: 'n8n-scaffold',
          phase: 'safety',
          kind: isDrillDown ? 'sub_workflow' : 'parent',
          providerId: err.providerId,
          modelId: err.modelId,
        },
        extra: {
          blueprintId: blueprint_id,
          primaryNodeId: primary_node_id,
          subWorkflowId: drillDownContext?.sub_workflow_id,
          attempts: err.attempts,
          lastError: err.lastError,
        },
      });
      void recordRun({
        timestamp: new Date().toISOString(),
        callSite: harnessCallSite,
        blueprintId: blueprint_id,
        promptPreview: harnessPromptPreview,
        model: devModelOverride ?? null,
        effort: devReasoningEffort ?? null,
        status: 'error',
        statusCode: 'AI_VALIDATION_FAILED',
        totalMs: Math.round(performance.now() - tLlmStart),
        resultSummary: null,
        errorMessage: err.lastError ?? 'AI validation failed',
        promptTokens: null,
        completionTokens: null,
        totalTokens: null,
        costUsd: null,
      });
      return NextResponse.json(
        { error: 'Generated scaffold was malformed. Please try again.' },
        { status: 502 },
      );
    }
    console.error('[/api/n8n-scaffold] AI call failed:', err);
    void recordRun({
      timestamp: new Date().toISOString(),
      callSite: harnessCallSite,
      blueprintId: blueprint_id,
      promptPreview: harnessPromptPreview,
      model: devModelOverride ?? null,
      effort: devReasoningEffort ?? null,
      status: 'error',
      statusCode: 'AI_UPSTREAM',
      totalMs: Math.round(performance.now() - tLlmStart),
      resultSummary: null,
      errorMessage: err instanceof Error ? err.message : 'AI upstream failure',
      promptTokens: null,
      completionTokens: null,
      totalTokens: null,
      costUsd: null,
    });
    Sentry.captureException(err, {
      tags: {
        route: 'n8n-scaffold',
        phase: 'ai',
        kind: isDrillDown ? 'sub_workflow' : 'parent',
      },
    });
    return NextResponse.json(
      { error: 'Failed to generate scaffold. Please try again.' },
      { status: 502 },
    );
  }

  // ── 7. Credential leak scan — last line of defense ──────────────────────────
  const leak = detectCredentialLeak(cleanWorkflow);
  if (leak) {
    Sentry.captureMessage('n8n-scaffold credential leak detected', {
      level: 'error',
      tags: {
        route: 'n8n-scaffold',
        phase: 'credential-scan',
        kind: isDrillDown ? 'sub_workflow' : 'parent',
      },
      extra: {
        blueprintId: blueprint_id,
        primaryNodeId: primary_node_id,
        subWorkflowId: drillDownContext?.sub_workflow_id,
        nodeName: leak.nodeName,
        pattern: leak.pattern,
      },
    });
    // NEVER cache. NEVER return the workflow. The user sees a friendly
    // retry message and the next attempt should produce a clean one.
    return NextResponse.json(
      { error: 'Generated scaffold contained suspicious credential patterns. Please try again.' },
      { status: 502 },
    );
  }

  // ── 8. Build the cache entry ───────────────────────────────────────────────
  const newEntry: N8nScaffoldEntry = {
    schema_version: N8N_SCAFFOLD_SCHEMA_VERSION,
    n8n_json: cleanWorkflow,
    instructional_markdown: instructionalMarkdown,
    generated_at: new Date().toISOString(),
  };

  // ── 9. Merge into existing cache + persist ─────────────────────────────────
  // Branch by path: parent generation overwrites `parent`; drill-down adds
  // to `sub_workflows` keyed by sub_workflow_id. Both preserve everything
  // they don't write so no parallel state is lost.
  const priorEntry = existingPrimaryEntry ?? { parent: null, sub_workflows: {} };

  // Audit § 2.1 + 2.2 — optimistic-concurrency CAS for the cache write.
  // The build path above is captured in a closure so it re-runs on
  // retry; if a racing transaction wrote a different primary's entry,
  // our re-read will see it and our merge picks it up so the final
  // UPDATE includes both. No silent loss; no silent 200 on failure.
  const buildNextCacheFromExisting = (
    rebuiltExistingCache: N8nWorkflowsCache,
  ): N8nWorkflowsCache => {
    const rebuiltPriorEntry =
      rebuiltExistingCache[primary_node_id] ?? { parent: null, sub_workflows: {} };
    return drillDownContext
      ? {
          ...rebuiltExistingCache,
          [primary_node_id]: {
            // Drill-down preconditions (§ 4) ran against the initial
            // read; if a racing tab regenerated the parent we still
            // want our sub_workflow stored under the CURRENT parent,
            // not a stale one we constructed before the race.
            parent: rebuiltPriorEntry.parent ?? priorEntry.parent!,
            sub_workflows: {
              ...rebuiltPriorEntry.sub_workflows,
              [drillDownContext.sub_workflow_id]: newEntry,
            },
          },
        }
      : {
          ...rebuiltExistingCache,
          [primary_node_id]: {
            parent: newEntry,
            // Preserve any previously-cached sub-workflows on parent
            // regeneration. Pulled from the JUST-RE-READ cache so a
            // racing sub_workflow write isn't overwritten.
            sub_workflows: rebuiltPriorEntry.sub_workflows,
          },
        };
  };

  const cacheOutcome = await cacheMergeWithCAS<N8nWorkflowsCache>({
    deps: {
      selectParent: async () => {
        const { data, error } = await supabase
          .from('blueprints')
          .select('mutation_version, n8n_workflows_cache')
          .eq('id', blueprint_id)
          .eq('user_id', userId)
          .maybeSingle<{
            mutation_version: number | null;
            n8n_workflows_cache: unknown;
          }>();
        if (error) return { ok: false, error };
        if (!data) return { ok: true, parent: null };
        return {
          ok: true,
          parent: {
            mutation_version: data.mutation_version,
            cache: parseN8nWorkflowsCache(data.n8n_workflows_cache),
          },
        };
      },
      buildMerged: (existing) => buildNextCacheFromExisting(existing ?? ({} as N8nWorkflowsCache)),
      applyUpdate: async ({ predicateMutationVersion, mergedCache }) => {
        let query = supabase
          .from('blueprints')
          .update({ n8n_workflows_cache: mergedCache })
          .eq('id', blueprint_id)
          .eq('user_id', userId);
        if (predicateMutationVersion !== null) {
          query = query.eq('mutation_version', predicateMutationVersion);
        }
        const { data, error } = await query.select('id');
        if (error) return { ok: false, error };
        return { ok: true, affected: Array.isArray(data) ? data.length : 0 };
      },
    },
  });

  if (cacheOutcome.kind === 'select-error' || cacheOutcome.kind === 'update-error') {
    console.error('[/api/n8n-scaffold] supabase cache write failed:', cacheOutcome.error);
    Sentry.captureException(cacheOutcome.error, {
      level: 'error',
      tags: {
        route: 'n8n-scaffold',
        phase: 'cache-write',
        kind: isDrillDown ? 'sub_workflow' : 'parent',
        outcomeKind: cacheOutcome.kind,
      },
    });
    return NextResponse.json(
      {
        error: "We generated your workflow but couldn't save it. Try again.",
        code: 'CACHE_WRITE_FAILED',
      },
      { status: 503, headers: { 'Retry-After': '5' } },
    );
  }
  if (cacheOutcome.kind === 'race-exhausted') {
    console.error(
      `[/api/n8n-scaffold] cache CAS exhausted after ${cacheOutcome.attempts} attempts`,
    );
    Sentry.captureMessage('[/api/n8n-scaffold] cache race exhausted', {
      level: 'error',
      tags: { route: 'n8n-scaffold', code: 'CACHE_RACE_EXHAUSTED' },
      extra: { blueprintId: blueprint_id, primary_node_id, attempts: cacheOutcome.attempts },
    });
    return NextResponse.json(
      {
        error: 'High concurrent activity prevented us from caching the workflow. Try again.',
        code: 'CACHE_RACE_EXHAUSTED',
      },
      { status: 503, headers: { 'Retry-After': '5' } },
    );
  }
  if (cacheOutcome.kind === 'parent-missing') {
    return NextResponse.json({ error: 'Blueprint not found.' }, { status: 404 });
  }
  if (cacheOutcome.attempts > 1) {
    console.warn(
      `[/api/n8n-scaffold] cache write succeeded after ${cacheOutcome.attempts} attempts (lost ${cacheOutcome.attempts - 1} race(s))`,
    );
  }

  // Breadcrumb on the cold-path success — every one of these represents an
  // OpenAI call that won't recur for this (blueprint, primary, sub?) tuple.
  // Useful for cost analysis later (count breadcrumbs per user per day) AND
  // for the "how many sub-workflows does the average user drill into?"
  // question once telemetry rolls up.
  Sentry.addBreadcrumb({
    category: 'n8n-scaffold',
    level: 'info',
    message: drillDownContext
      ? 'generated and cached (sub_workflow)'
      : 'generated and cached (parent)',
    data: {
      blueprintId: blueprint_id,
      primaryNodeId: primary_node_id,
      subWorkflowId: drillDownContext?.sub_workflow_id,
      toolId: tool?.toolId ?? 'n8n',
      nodeCount: cleanWorkflow.nodes.length,
      attempts: attemptCount,
    },
  });

  void recordRun({
    timestamp: new Date().toISOString(),
    callSite: harnessCallSite,
    blueprintId: blueprint_id,
    promptPreview: harnessPromptPreview,
    model: devModelOverride ?? null,
    effort: devReasoningEffort ?? null,
    status: 'success',
    statusCode: 200,
    totalMs: Math.round(performance.now() - tLlmStart),
    resultSummary: `${cleanWorkflow.nodes.length} n8n nodes`,
    promptTokens: llmUsage?.promptTokens ?? null,
    completionTokens: llmUsage?.completionTokens ?? null,
    totalTokens: llmUsage?.totalTokens ?? null,
    costUsd: estimateCostUsd(devModelOverride ?? null, llmUsage),
  });

  if (drillDownContext) {
    return NextResponse.json({
      kind: 'sub_workflow',
      sub_workflow_id: drillDownContext.sub_workflow_id,
      scaffold: newEntry,
      cached: false,
    });
  }

  return NextResponse.json({
    kind: 'parent',
    scaffold: newEntry,
    // Always returns the (preserved) sub_workflows map so the client can
    // render existing drill-down tabs on first parent fetch.
    // After the CAS write, `priorEntry.sub_workflows` reflects what
    // we preserved into the new entry (the buildMerged callback's
    // `rebuiltPriorEntry.sub_workflows` is the source of truth — but
    // for the parent-write branch we pass through the pre-rebuild value
    // because the racing-update case is rare and the client refetches
    // sub_workflows from its own state anyway).
    sub_workflows: priorEntry.sub_workflows,
    cached: false,
  });
}

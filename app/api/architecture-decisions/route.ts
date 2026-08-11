/**
 * POST /api/architecture-decisions
 *
 * Returns "Why this, not that?" alternative tools for a clicked workflow
 * node, lazily generated the first time a user clicks each tool and
 * cached forever in Supabase (`blueprints.architecture_decisions_cache`
 * JSONB, keyed by `tool_id`).
 *
 * Cache layers (see spec § 3 + 9):
 *   L1 — React `useState` per WorkflowDiagram mount (client; not this route)
 *   L2 — `architecture_decisions_cache` JSONB column (this route)
 *   L3 — `lib/ai/generateStructured` call to the configured provider (cold path)
 *
 * Once L2 is written, the entry is FROZEN — same blueprint + tool always
 * returns the same payload across refreshes, sessions, and devices. We
 * only write to L2 if Zod validation + the spec § 7.4 safety contract
 * both pass (cache integrity rule, mirrored from /api/database-schema).
 *
 * The deterministic filter (`lib/catalog/architecture-decisions.ts`) is
 * the SAFETY BOUND: it produces a 1-8 tool candidate pool that has
 * already passed category + capability + compat checks. The LLM is the
 * JUDGEMENT layer: it picks 1-4 and writes the tradeoffs. The safety
 * contract rejects any LLM pick that wasn't in the pool — so the LLM
 * cannot suggest a tool the catalog/filter wouldn't endorse.
 *
 * Per spec § 17 decision #4, the filter SOURCE (`cluster` vs `filter`)
 * is included in the API response for Sentry breadcrumbs but the client
 * never renders it.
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
  filterAlternativesDeterministic,
  hydrateAlternatives,
} from '@/lib/catalog/architecture-decisions';
import { getToolByIdFull } from '@/lib/catalog/lookup-server';
import { getCatalogIdSet } from '@/lib/catalog/lookup';
import { CATEGORY_LABELS } from '@/lib/catalog/types';
import {
  expandCanonicalStackEntries,
  type CanonicalStackEntry,
} from '@/lib/schemas/project-plan';
import {
  ARCHITECTURE_DECISIONS_JSON_SCHEMA,
  buildCacheEntry,
  parseArchitectureDecisionsCache,
  validateArchitectureDecisionsResponse,
  type ArchitectureDecisionsCache,
  type ArchitectureDecisionsResponse,
  type CachedAlternative,
} from '@/lib/architecture-decisions/schemas';
import {
  ARCHITECTURE_DECISIONS_SYSTEM_PROMPT,
  buildArchitectureDecisionsUserPrompt,
} from '@/lib/architecture-decisions/prompt';
import type { WorkflowGraph } from '@/lib/types';

export const runtime = 'nodejs';
/**
 * Route-level wall-clock budget. ADR generation calls a reasoning-class
 * model (gpt-5 family + o-series) when the dev dropdown overrides the
 * default — and at `medium` / `high` reasoning effort, the "thinking"
 * phase can run 60-180s before the first token. Mirrors /api/ai-prompts
 * + /api/generate's 300s ceiling (Vercel Pro's hard cap for serverless
 * functions). Per-LLM-call budget is set on `generateStructured` below.
 */
export const maxDuration = 300;

const requestBodySchema = z.object({
  blueprint_id: z.string().uuid(),
  tool_id: z.string().min(1).max(120),
  /**
   * Per-Version Caches (Phase 2) — optional. When omitted OR equal to
   * the blueprint's CURRENT version id, the route falls through to the
   * pre-existing live-cache + generate path. When set to a PAST
   * version's id, the route ONLY reads from `version_caches` for that
   * (blueprint_id, version_id) pair and never invokes the LLM. See
   * Feature-Specification-Per-Version-Caches.md § 2 for the rule.
   */
  version_id: z.string().optional(),
  /**
   * Dev-only AI model override — only honored when
   * `process.env.NODE_ENV === 'development'`. Lets the model-comparison
   * dropdown route Alternatives through the same model as the
   * blueprint generation that picked it.
   */
  _devAiModel: z.string().max(120).optional().nullable(),
  /**
   * Dev-only reasoning_effort override. Only meaningful for OpenAI
   * reasoning-class models — non-reasoning models ignore it.
   */
  _devReasoningEffort: z
    .enum(['minimal', 'low', 'medium', 'high'])
    .optional()
    .nullable(),
});

interface BlueprintRowForArchDecisions {
  id: string;
  user_id: string;
  input_text: string;
  workflow_json: WorkflowGraph | null;
  canonical_stack: CanonicalStackEntry[] | null;
  architecture_decisions_cache: unknown;
  /** Per-Version Caches: needed to resolve `version_id` against the live versions array. */
  versions: Array<{ id?: unknown }> | null;
  current_version_index: number | null;
}

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  }
  Sentry.setUser({ id: userId });

  // ── 1. Parse + validate body ────────────────────────────────────────
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  const parsed = requestBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request: blueprint_id (UUID) and tool_id are required.' },
      { status: 400 },
    );
  }
  const { blueprint_id, tool_id, version_id, _devAiModel, _devReasoningEffort } = parsed.data;

  // Dev-only model override — production silently ignores.
  const devModelOverride =
    process.env.NODE_ENV === 'development' && _devAiModel
      ? _devAiModel.trim() || undefined
      : undefined;
  if (devModelOverride) {
    console.warn(
      `[/api/architecture-decisions] DEV model override: ${devModelOverride}`,
    );
  }
  const devReasoningEffort =
    process.env.NODE_ENV === 'development' && _devReasoningEffort
      ? _devReasoningEffort
      : undefined;
  if (devReasoningEffort) {
    console.warn(
      `[/api/architecture-decisions] DEV reasoning effort: ${devReasoningEffort}`,
    );
  }

  const supabase = getServiceSupabase();

  // ── 2. Load the blueprint row (scoped to the signed-in user — IDOR) ─
  //
  // SELECT also pulls `versions` + `current_version_index` so we can
  // resolve `version_id` (when provided) against the live versions array.
  // Phase 2 — Per-Version Caches.
  const { data: row, error: selectError } = await supabase
    .from('blueprints')
    .select(
      'id, user_id, input_text, workflow_json, canonical_stack, architecture_decisions_cache, versions, current_version_index',
    )
    .eq('id', blueprint_id)
    .eq('user_id', userId)
    .maybeSingle<BlueprintRowForArchDecisions>();

  if (selectError) {
    console.error('[/api/architecture-decisions] supabase select failed:', selectError);
    Sentry.captureException(selectError, {
      tags: { route: 'architecture-decisions', phase: 'select' },
    });
    return NextResponse.json({ error: 'Failed to load blueprint.' }, { status: 500 });
  }
  if (!row) {
    return NextResponse.json({ error: 'Blueprint not found.' }, { status: 404 });
  }

  // ── 2.5 Past-version branch (Phase 2 — Per-Version Caches) ──────────
  //
  // Resolve `version_id` (when provided) against the live versions
  // array. Three outcomes:
  //   - Omitted OR matches the current version's id → fall through to
  //     the live-cache + generate path below. No special-casing.
  //   - Matches a PAST version → READ-ONLY lookup from `version_caches`.
  //     We don't run the LLM (data-integrity rule: past version's
  //     canonical_stack would differ from live). Cache present AND has
  //     an entry for `tool_id` → return it. Either missing → 404
  //     `VERSION_HAS_NO_CACHE`.
  //   - Unknown to the blueprint's versions array → 422 `UNKNOWN_VERSION`.
  //
  // We deliberately SKIP the canonical_stack check (step 3 below) on
  // this branch: past versions had their own stack, and if `tool_id`
  // wasn't in it, no cache would exist for it — the 404 below covers
  // that case implicitly.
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
        .select('architecture_decisions_cache')
        .eq('blueprint_id', blueprint_id)
        .eq('version_id', version_id)
        .maybeSingle<{ architecture_decisions_cache: unknown }>();

      if (vcError) {
        console.error(
          '[/api/architecture-decisions] version_caches select failed:',
          vcError,
        );
        Sentry.captureException(vcError, {
          tags: {
            route: 'architecture-decisions',
            phase: 'version-cache-read',
          },
          extra: { blueprintId: blueprint_id, versionId: version_id, toolId: tool_id },
        });
        return NextResponse.json(
          { error: 'Failed to load version cache.' },
          { status: 500 },
        );
      }

      const cached = parseArchitectureDecisionsCache(
        vc?.architecture_decisions_cache,
      );
      const toolEntry = cached?.[tool_id];
      if (!toolEntry) {
        Sentry.addBreadcrumb({
          category: 'architecture-decisions',
          level: 'info',
          message: 'no cache for past version + tool',
          data: {
            blueprintId: blueprint_id,
            versionId: version_id,
            toolId: tool_id,
            hasVersionCache: cached != null,
          },
        });
        return NextResponse.json(
          {
            error:
              "Alternatives weren't generated for this tool on this version. Promote the version to use Alternatives.",
            code: 'VERSION_HAS_NO_CACHE',
          },
          { status: 404 },
        );
      }

      Sentry.addBreadcrumb({
        category: 'architecture-decisions',
        level: 'info',
        message: 'past version L2 cache hit',
        data: {
          blueprintId: blueprint_id,
          versionId: version_id,
          toolId: tool_id,
        },
      });
      return NextResponse.json({
        cached: true,
        tool_id,
        alternatives: toolEntry.alternatives,
      });
    }
    // version_id matched current — fall through to live-cache path.
  }

  // ── 3. Tool must be in this blueprint's canonical_stack ─────────────
  //   Defensive — the UI only renders the affordance on tool nodes that
  //   resolve via the canonical stack, but a hand-crafted request could
  //   bypass the UI. Rejecting here keeps the JSONB cache from growing
  //   with arbitrary tool ids the user never actually used.
  const canonicalStack = row.canonical_stack ?? [];
  const { catalogIds: stackCatalogIds } = expandCanonicalStackEntries(canonicalStack);
  if (!stackCatalogIds.includes(tool_id)) {
    return NextResponse.json(
      { error: 'Tool is not part of this blueprint.', code: 'TOOL_NOT_IN_STACK' },
      { status: 422 },
    );
  }

  // ── 4. L2 cache hit → return frozen payload immediately ─────────────
  const existingCache = parseArchitectureDecisionsCache(
    row.architecture_decisions_cache,
  );
  if (existingCache && existingCache[tool_id]) {
    Sentry.addBreadcrumb({
      category: 'architecture-decisions',
      level: 'info',
      message: 'L2 cache hit',
      data: { blueprintId: blueprint_id, toolId: tool_id },
    });
    const cached = existingCache[tool_id];
    return NextResponse.json({
      cached: true,
      tool_id,
      alternatives: cached.alternatives,
    });
  }
  if (row.architecture_decisions_cache != null && existingCache == null) {
    console.warn(
      '[/api/architecture-decisions] cached payload unrecognized; will regenerate',
      { blueprintId: blueprint_id },
    );
    Sentry.captureMessage('architecture_decisions_cache corrupt', {
      level: 'warning',
      tags: { route: 'architecture-decisions', phase: 'cache-parse' },
      extra: { blueprintId: blueprint_id },
    });
  }

  // ── 5. Deterministic filter — produces the candidate pool ───────────
  const workflowGraph: WorkflowGraph =
    row.workflow_json ?? { nodes: [], edges: [] };

  const filterResult = filterAlternativesDeterministic({
    clickedToolId: tool_id,
    canonicalStack: stackCatalogIds,
    workflowGraph,
  });

  // Breadcrumb: which path produced the candidate pool. Per spec § 17
  // decision #4 this is NEVER surfaced to the user, but it's invaluable
  // for production debugging — a flood of `source: 'filter'` events for
  // a tool that should be clustered tells the maintainer to add a
  // cluster entry; a flood of empty pools for one specific tool tells
  // them to revisit the filter's category/capability assumptions for
  // that tool's neighborhood.
  Sentry.addBreadcrumb({
    category: 'architecture-decisions',
    level: 'info',
    message: 'deterministic filter result',
    data: {
      blueprintId: blueprint_id,
      toolId: tool_id,
      source: filterResult.source,
      candidatePoolSize: filterResult.candidatePool.length,
    },
  });

  // Empty pool: respond cleanly without invoking the LLM. Per spec § 12
  // (edge cases) this is the "no close alternatives" UI path. We do NOT
  // write to L2 — re-clicks revisit the (cheap) filter step and the
  // catalog may legitimately grow new alternatives in the future.
  if (filterResult.candidatePool.length === 0) {
    Sentry.addBreadcrumb({
      category: 'architecture-decisions',
      level: 'info',
      message: 'no candidates',
      data: {
        blueprintId: blueprint_id,
        toolId: tool_id,
        source: filterResult.source,
      },
    });
    const incumbent = getToolByIdFull(tool_id);
    return NextResponse.json({
      cached: false,
      tool_id,
      alternatives: [],
      reason: incumbent ? 'no_catalog_candidates' : 'tool_not_in_catalog',
      source: filterResult.source,
    });
  }

  // ── 6. L3: LLM call (via lib/ai abstraction) ────────────────────────
  const incumbent = getToolByIdFull(tool_id);
  if (!incumbent) {
    // Tool is in the stack (step 3 passed) but not in the live catalog
    // — catalog drift after the blueprint was generated. Surface as 422
    // so the client knows the affordance shouldn't render. Defensive;
    // the UI gate already drops non-catalog tools.
    return NextResponse.json(
      { error: 'Tool is not in the current catalog.', code: 'TOOL_NOT_IN_CATALOG' },
      { status: 422 },
    );
  }
  const candidatesMetadata = hydrateAlternatives(filterResult.candidatePool);
  if (candidatesMetadata.length === 0) {
    // hydrate dropped every id — extreme catalog drift between filter
    // and LLM step. Treat as no-candidates (same UI path as step 5).
    return NextResponse.json({
      cached: false,
      tool_id,
      alternatives: [],
      reason: 'no_catalog_candidates',
      source: filterResult.source,
    });
  }
  const catalogIdSet = getCatalogIdSet();
  const candidatePoolIds = candidatesMetadata.map((c) => c.id);

  // Cost-runaway gate (cold path only). L2 cache miss confirmed AND
  // the candidate pool is non-empty so the route is committing to a
  // paid LLM call. Cache hits + empty-pool short-circuits above never
  // touch this gate. See lib/secondary-llm-quota.ts.
  const quotaBlocked = await enforceSecondaryQuota(req, userId, 'architecture-decisions');
  if (quotaBlocked) return quotaBlocked;

  // Test-harness capture is bracketed around the LLM round-trip; see
  // /api/ai-prompts for rationale.
  const tLlmStart = performance.now();
  // Hoisted so the success-path recordRun can pick up token usage.
  let llmUsage: AITokenUsage | null = null;
  let validated: ArchitectureDecisionsResponse;
  try {
    const result = await generateStructured({
      callSite: 'architecture_decisions',
      jsonSchema: ARCHITECTURE_DECISIONS_JSON_SCHEMA,
      temperature: 0.4,
      maxTokens: 1_024,
      // Per-call wall-clock cap covering the worst real-world case:
      // gpt-5 / gpt-5-mini at `high` reasoning effort. The default
      // 30s is too tight for any reasoning-class model; 120s ×
      // 2 attempts = 240s, comfortably under the 300s route
      // maxDuration. Non-reasoning models still finish well under
      // 30s — the higher cap is a ceiling, not a floor.
      perCallTimeoutMs: 120_000,
      modelOverride: devModelOverride,
      reasoningEffort: devReasoningEffort,
      messages: [
        { role: 'system', content: ARCHITECTURE_DECISIONS_SYSTEM_PROMPT },
        {
          role: 'user',
          content: buildArchitectureDecisionsUserPrompt({
            incumbent,
            candidates: candidatesMetadata,
            canonicalStack: stackCatalogIds,
            userInputText: row.input_text,
            workflowGraph,
          }),
        },
      ],
      validate: (raw) =>
        validateArchitectureDecisionsResponse(raw, {
          candidatePool: candidatePoolIds,
          catalogIdSet,
        }),
    });
    if (result.truncated) {
      console.warn(
        '[/api/architecture-decisions] response truncated; consider raising maxTokens',
      );
    }
    validated = result.parsed;
    llmUsage = result.usage;
  } catch (err) {
    if (err instanceof AIStructuredError) {
      console.warn(
        '[/api/architecture-decisions] structured generation failed:',
        err.lastError,
      );
      // Tag with the response `code` so the spec § 14 acceptance check
      // ("Sentry receives ZERO AI_VALIDATION_FAILED events on a smoke
      // probe") can filter the Sentry dashboard by `tags.code` directly.
      Sentry.captureMessage('architecture_decisions generation failed', {
        level: 'warning',
        tags: {
          route: 'architecture-decisions',
          phase: 'ai',
          code: 'AI_VALIDATION_FAILED',
          providerId: err.providerId,
          modelId: err.modelId,
          source: filterResult.source,
        },
        extra: {
          blueprintId: blueprint_id,
          toolId: tool_id,
          attempts: err.attempts,
          lastError: err.lastError,
        },
      });
      void recordRun({
        timestamp: new Date().toISOString(),
        callSite: 'architecture_decisions',
        blueprintId: blueprint_id,
        promptPreview: truncatePrompt(`tool: ${tool_id} — ${row.input_text}`),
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
        {
          error: "Couldn't load alternatives. Try again in a moment.",
          code: 'AI_VALIDATION_FAILED',
        },
        { status: 502 },
      );
    }
    console.error('[/api/architecture-decisions] AI call failed:', err);
    void recordRun({
      timestamp: new Date().toISOString(),
      callSite: 'architecture_decisions',
      blueprintId: blueprint_id,
      promptPreview: truncatePrompt(`tool: ${tool_id} — ${row.input_text}`),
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
        route: 'architecture-decisions',
        phase: 'ai',
        code: 'AI_UPSTREAM',
        source: filterResult.source,
      },
      extra: { blueprintId: blueprint_id, toolId: tool_id },
    });
    return NextResponse.json(
      {
        error: "Couldn't load alternatives. Try again in a moment.",
        code: 'AI_UPSTREAM',
      },
      { status: 502 },
    );
  }

  // ── 7. Build the cache payload (denormalize display_name + docs_url) ─
  const candidateLookup = new Map(candidatesMetadata.map((c) => [c.id, c]));
  const alternatives: CachedAlternative[] = [];
  for (const pick of validated.picks) {
    // Safety contract already guaranteed pick.tool_id is in the pool;
    // the lookup is a belt-and-suspenders catch for race conditions
    // (e.g., a hot-reload swapped the candidate list mid-validation).
    const meta = candidateLookup.get(pick.tool_id);
    if (!meta) continue;
    const full = getToolByIdFull(pick.tool_id);
    alternatives.push({
      tool_id: pick.tool_id,
      display_name: meta.displayName,
      tradeoff: pick.tradeoff,
      docs_url: full?.documentation ?? null,
      // Denormalize the SAME authoritative labels the Recommended
      // Stack card uses, baked in at write time so the ADR panel
      // shows them without any client-side derivation. `null` only
      // when the catalog lookup misses (e.g. a tool id removed
      // between the validator pass and now — rare race). The client
      // falls back to "Alternative" / no badge if that happens.
      category_label: full ? CATEGORY_LABELS[full.category] : null,
      tier_badge: full?.tierBadge ?? null,
    });
  }
  if (alternatives.length === 0) {
    // Hard-impossible without code bugs — the safety contract enforces
    // 1-4 valid picks. Treat as a generation failure rather than caching
    // an empty result that would silently look like a "no candidates"
    // response on future clicks.
    Sentry.captureMessage(
      'architecture_decisions: validated picks did not resolve to alternatives',
      {
        level: 'error',
        tags: { route: 'architecture-decisions', phase: 'post-validate' },
        extra: {
          blueprintId: blueprint_id,
          toolId: tool_id,
          picks: validated.picks,
          candidatePool: candidatePoolIds,
        },
      },
    );
    return NextResponse.json(
      {
        error: "Couldn't load alternatives. Try again in a moment.",
        code: 'AI_VALIDATION_FAILED',
      },
      { status: 502 },
    );
  }
  const generatedAt = new Date().toISOString();
  const cacheEntry = buildCacheEntry({ alternatives, generatedAt });

  // ── 8. Freeze in L2 via optimistic-concurrency CAS ──────────────────
  //   Mirrors the database-schema route's CAS write. A racing tab
  //   writing a DIFFERENT tool_id on the same blueprint bumps
  //   mutation_version; we re-select, our merge picks up their entry,
  //   and our write produces the union.
  const cacheOutcome = await cacheMergeWithCAS<ArchitectureDecisionsCache>({
    deps: {
      selectParent: async () => {
        const { data, error } = await supabase
          .from('blueprints')
          .select('mutation_version, architecture_decisions_cache')
          .eq('id', blueprint_id)
          .eq('user_id', userId)
          .maybeSingle<{
            mutation_version: number | null;
            architecture_decisions_cache: unknown;
          }>();
        if (error) return { ok: false, error };
        if (!data) return { ok: true, parent: null };
        return {
          ok: true,
          parent: {
            mutation_version: data.mutation_version,
            cache: parseArchitectureDecisionsCache(data.architecture_decisions_cache),
          },
        };
      },
      buildMerged: (existing) => ({
        ...(existing ?? {}),
        [tool_id]: cacheEntry,
      }),
      applyUpdate: async ({ predicateMutationVersion, mergedCache }) => {
        let query = supabase
          .from('blueprints')
          .update({ architecture_decisions_cache: mergedCache })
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

  if (
    cacheOutcome.kind === 'select-error' ||
    cacheOutcome.kind === 'update-error'
  ) {
    console.error(
      '[/api/architecture-decisions] supabase cache write failed:',
      cacheOutcome.error,
    );
    Sentry.captureException(cacheOutcome.error, {
      level: 'error',
      tags: {
        route: 'architecture-decisions',
        phase: 'cache-write',
        code: 'CACHE_WRITE_FAILED',
        outcomeKind: cacheOutcome.kind,
      },
      extra: { blueprintId: blueprint_id, toolId: tool_id },
    });
    return NextResponse.json(
      {
        error: "We loaded the alternatives but couldn't save them. Try again.",
        code: 'CACHE_WRITE_FAILED',
      },
      { status: 503, headers: { 'Retry-After': '5' } },
    );
  }
  if (cacheOutcome.kind === 'race-exhausted') {
    console.error(
      `[/api/architecture-decisions] cache CAS exhausted after ${cacheOutcome.attempts} attempts`,
    );
    Sentry.captureMessage(
      '[/api/architecture-decisions] cache race exhausted',
      {
        level: 'error',
        tags: {
          route: 'architecture-decisions',
          phase: 'cache-write',
          code: 'CACHE_RACE_EXHAUSTED',
        },
        extra: {
          blueprintId: blueprint_id,
          toolId: tool_id,
          attempts: cacheOutcome.attempts,
        },
      },
    );
    return NextResponse.json(
      {
        error: 'High concurrent activity prevented us from caching. Try again.',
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
      `[/api/architecture-decisions] cache write succeeded after ${cacheOutcome.attempts} attempts (lost ${cacheOutcome.attempts - 1} race(s))`,
    );
  }

  Sentry.addBreadcrumb({
    category: 'architecture-decisions',
    level: 'info',
    message: 'generated and cached',
    data: {
      blueprintId: blueprint_id,
      toolId: tool_id,
      source: filterResult.source,
      pickCount: alternatives.length,
    },
  });

  void recordRun({
    timestamp: new Date().toISOString(),
    callSite: 'architecture_decisions',
    blueprintId: blueprint_id,
    promptPreview: truncatePrompt(`tool: ${tool_id} — ${row.input_text}`),
    model: devModelOverride ?? null,
    effort: devReasoningEffort ?? null,
    status: 'success',
    statusCode: 200,
    totalMs: Math.round(performance.now() - tLlmStart),
    resultSummary: `${alternatives.length} alternatives`,
    promptTokens: llmUsage?.promptTokens ?? null,
    completionTokens: llmUsage?.completionTokens ?? null,
    totalTokens: llmUsage?.totalTokens ?? null,
    costUsd: estimateCostUsd(devModelOverride ?? null, llmUsage),
  });

  return NextResponse.json({
    cached: false,
    tool_id,
    alternatives,
    source: filterResult.source,
  });
}

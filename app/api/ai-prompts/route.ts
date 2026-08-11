/**
 * POST /api/ai-prompts
 *
 * Returns the rendered AI Prompts build plan for a blueprint, lazily
 * generated on the first click and cached forever in Supabase
 * (`blueprints.ai_prompt_pack_cache` JSONB).
 *
 * Cache layers (spec § 9):
 *   L1 — React `useState` per ResultTabs mount (client; not this route)
 *   L2 — `ai_prompt_pack_cache` JSONB column (this route)
 *   L3 — `lib/ai/generateStructured` call (cold path)
 *
 * Once L2 is written, the entry is FROZEN — same blueprint always
 * returns the same markdown across refreshes, sessions, and devices.
 * We only write to L2 if Zod validation + the spec § 7.4 safety
 * contract both pass.
 *
 * The LLM only emits `build_steps`; everything else (disclaimer, context,
 * conventions, env vars) is server-rendered deterministically by
 * `lib/ai-prompt-pack/markdown.ts`. This narrows the LLM's failure
 * surface dramatically.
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
import { assembleContext } from '@/lib/ai-prompt-pack/context';
import { matchLock } from '@/lib/ai-prompt-pack/convention-loader';
import { renderAiPromptsMarkdown } from '@/lib/ai-prompt-pack/markdown';
import {
  AI_PROMPT_PACK_JSON_SCHEMA,
  buildCacheEntry,
  parseAiPromptPackCache,
  validateAiPromptPackResponse,
  type AiPromptPackCache,
  type AiPromptPackResponse,
} from '@/lib/ai-prompt-pack/schemas';
import { AI_PROMPTS_ERRORS } from '@/lib/ai-prompt-pack/copy';
import {
  AI_PROMPT_PACK_SYSTEM_PROMPT,
  buildAiPromptPackUserPrompt,
} from '@/lib/ai-prompt-pack/prompt';
import type { CanonicalStackEntry } from '@/lib/schemas/project-plan';
import type { WorkflowGraph } from '@/lib/types';

export const runtime = 'nodejs';
/**
 * Route-level wall-clock budget. The AI Prompts pack is the largest
 * generation in the app (8K-token markdown output), and reasoning-class
 * models at `medium` / `high` effort can spend 60–180s in the "thinking"
 * phase before the first visible token. Matches /api/generate's 300s
 * ceiling (Vercel Pro's hard cap for serverless functions).
 *
 * Total per-attempt budget below: 120s × (1 + maxRetries) — see
 * `perCallTimeoutMs` on `generateStructured` below. 300s leaves headroom
 * even if both attempts run to the limit.
 */
export const maxDuration = 300;

const requestBodySchema = z.object({
  blueprint_id: z.string().uuid(),
  /**
   * Per-Version Caches (Phase 2) — optional. When omitted OR equal to
   * the blueprint's CURRENT version id, the route falls through to the
   * pre-existing behavior (read/generate against the live blueprint
   * cache). When set to a PAST version's id, the route ONLY reads from
   * `version_caches` and never invokes the LLM — past versions are
   * read-only by design (see Feature-Specification-Per-Version-Caches.md
   * § 2). Unknown version ids → 422 `UNKNOWN_VERSION`. No cache for the
   * version → 404 `VERSION_HAS_NO_CACHE`.
   */
  version_id: z.string().optional(),
  /**
   * Dev-only AI model override — same semantics as the `_devAiModel`
   * field on /api/generate. Only honored when
   * `process.env.NODE_ENV === 'development'`; production silently
   * ignores it. Lets the model-comparison dropdown route AI Prompts
   * through the same model as the blueprint generation that picked it.
   */
  _devAiModel: z.string().max(120).optional().nullable(),
  /**
   * Dev-only reasoning_effort override. Same dev-only gate. Only
   * meaningful for OpenAI reasoning-class models — non-reasoning
   * models silently ignore it at the provider layer.
   */
  _devReasoningEffort: z
    .enum(['minimal', 'low', 'medium', 'high'])
    .optional()
    .nullable(),
});

interface BlueprintRowForAiPrompts {
  id: string;
  user_id: string;
  title: string | null;
  input_text: string;
  workflow_json: WorkflowGraph | null;
  canonical_stack: CanonicalStackEntry[] | null;
  database_schema_cache: unknown;
  ai_prompt_pack_cache: unknown;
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
      { error: 'Invalid request: blueprint_id (UUID) is required.' },
      { status: 400 },
    );
  }
  const { blueprint_id, version_id, _devAiModel, _devReasoningEffort } = parsed.data;

  // Dev-only model override — production silently ignores even if the
  // client sends `_devAiModel`. Same guard as /api/generate.
  const devModelOverride =
    process.env.NODE_ENV === 'development' && _devAiModel
      ? _devAiModel.trim() || undefined
      : undefined;
  if (devModelOverride) {
    console.warn(
      `[/api/ai-prompts] DEV model override: ${devModelOverride}`,
    );
  }
  const devReasoningEffort =
    process.env.NODE_ENV === 'development' && _devReasoningEffort
      ? _devReasoningEffort
      : undefined;
  if (devReasoningEffort) {
    console.warn(
      `[/api/ai-prompts] DEV reasoning effort: ${devReasoningEffort}`,
    );
  }

  const supabase = getServiceSupabase();

  // ── 2. Load the blueprint row (IDOR-scoped) ─────────────────────────
  //
  // SELECT also pulls `versions` + `current_version_index` so we can
  // resolve `version_id` (when provided) against the live versions array.
  // Phase 2 — Per-Version Caches.
  const { data: row, error: selectError } = await supabase
    .from('blueprints')
    .select(
      'id, user_id, title, input_text, workflow_json, canonical_stack, database_schema_cache, ai_prompt_pack_cache, versions, current_version_index',
    )
    .eq('id', blueprint_id)
    .eq('user_id', userId)
    .maybeSingle<BlueprintRowForAiPrompts>();

  if (selectError) {
    console.error('[/api/ai-prompts] supabase select failed:', selectError);
    Sentry.captureException(selectError, {
      tags: { route: 'ai-prompts', phase: 'select' },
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
  //   - Omitted OR matches current version's id → fall through to the
  //     existing live-cache + generate path below. The current version's
  //     cache lives in `blueprints.ai_prompt_pack_cache` (top-level
  //     column), same as before this feature.
  //   - Matches a PAST version → read-only lookup from `version_caches`.
  //     Past versions never invoke the LLM (data-integrity rule —
  //     pipeline would generate against the LIVE stack, not the past
  //     version's). Cache present → return it. Cache absent → 404
  //     `VERSION_HAS_NO_CACHE` (Phase 3 UI renders as disabled-with-
  //     tooltip).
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
      // Validate the version_id actually exists on this blueprint —
      // protects against stale browser state / hand-crafted requests.
      const known = versionsArr.some(
        (v) => v && typeof v.id === 'string' && v.id === version_id,
      );
      if (!known) {
        return NextResponse.json(
          { error: AI_PROMPTS_ERRORS.UNKNOWN_VERSION, code: 'UNKNOWN_VERSION' },
          { status: 422 },
        );
      }

      // Lookup from `version_caches`. The `eq('blueprint_id', ...)`
      // filter is the IDOR boundary — we already proved ownership via
      // the row select above, so anyone passing this point owns the
      // parent.
      const { data: vc, error: vcError } = await supabase
        .from('version_caches')
        .select('ai_prompt_pack_cache')
        .eq('blueprint_id', blueprint_id)
        .eq('version_id', version_id)
        .maybeSingle<{ ai_prompt_pack_cache: unknown }>();

      if (vcError) {
        console.error(
          '[/api/ai-prompts] version_caches select failed:',
          vcError,
        );
        Sentry.captureException(vcError, {
          tags: { route: 'ai-prompts', phase: 'version-cache-read' },
          extra: { blueprintId: blueprint_id, versionId: version_id },
        });
        return NextResponse.json(
          { error: 'Failed to load version cache.' },
          { status: 500 },
        );
      }

      const cached = parseAiPromptPackCache(vc?.ai_prompt_pack_cache);
      if (!cached) {
        Sentry.addBreadcrumb({
          category: 'ai-prompts',
          level: 'info',
          message: 'no cache for past version',
          data: { blueprintId: blueprint_id, versionId: version_id },
        });
        return NextResponse.json(
          {
            error: AI_PROMPTS_ERRORS.VERSION_HAS_NO_CACHE,
            code: 'VERSION_HAS_NO_CACHE',
          },
          { status: 404 },
        );
      }

      Sentry.addBreadcrumb({
        category: 'ai-prompts',
        level: 'info',
        message: 'past version L2 cache hit',
        data: {
          blueprintId: blueprint_id,
          versionId: version_id,
          matchedConventionLockId: cached.matched_convention_lock_id,
        },
      });
      return NextResponse.json({
        cached: true,
        markdown: cached.markdown,
        matched_convention_lock_id: cached.matched_convention_lock_id,
        generated_at: cached.generated_at,
      });
    }
    // version_id matched the current version — fall through to the
    // existing live-cache path. No special-casing needed.
  }

  // ── 3. Guard rails: empty stack / workflow ──────────────────────────
  const canonicalStack = row.canonical_stack ?? [];
  if (canonicalStack.length === 0) {
    return NextResponse.json(
      { error: AI_PROMPTS_ERRORS.EMPTY_STACK, code: 'EMPTY_STACK' },
      { status: 422 },
    );
  }

  const workflowGraph: WorkflowGraph =
    row.workflow_json ?? { nodes: [], edges: [] };
  if (workflowGraph.nodes.length === 0) {
    return NextResponse.json(
      { error: AI_PROMPTS_ERRORS.EMPTY_WORKFLOW, code: 'EMPTY_WORKFLOW' },
      { status: 422 },
    );
  }

  // ── 4. L2 cache hit → return frozen payload immediately ─────────────
  const existingCache = parseAiPromptPackCache(row.ai_prompt_pack_cache);
  if (existingCache) {
    Sentry.addBreadcrumb({
      category: 'ai-prompts',
      level: 'info',
      message: 'L2 cache hit',
      data: {
        blueprintId: blueprint_id,
        matchedConventionLockId: existingCache.matched_convention_lock_id,
      },
    });
    return NextResponse.json({
      cached: true,
      markdown: existingCache.markdown,
      matched_convention_lock_id: existingCache.matched_convention_lock_id,
      generated_at: existingCache.generated_at,
    });
  }
  if (row.ai_prompt_pack_cache != null && existingCache == null) {
    console.warn(
      '[/api/ai-prompts] cached payload unrecognized; will regenerate',
      { blueprintId: blueprint_id },
    );
    Sentry.captureMessage('ai_prompt_pack_cache corrupt', {
      level: 'warning',
      tags: { route: 'ai-prompts', phase: 'cache-parse' },
      extra: { blueprintId: blueprint_id },
    });
  }

  // ── 5. Stack matcher → convention lock ──────────────────────────────
  const matchedLock = matchLock(
    canonicalStack
      .filter((e): e is string => typeof e === 'string'),
  );

  Sentry.addBreadcrumb({
    category: 'ai-prompts',
    level: 'info',
    message: 'convention lock match result',
    data: {
      blueprintId: blueprint_id,
      matchedLockId: matchedLock?.id ?? null,
      stackSize: canonicalStack.length,
    },
  });

  // ── 6. Assemble context for the LLM ─────────────────────────────────
  const context = assembleContext({
    blueprintTitle: row.title ?? 'Untitled blueprint',
    userInputText: row.input_text,
    canonicalStack,
    workflowGraph,
    databaseSchemaCacheRaw: row.database_schema_cache,
    matchedLock,
  });

  // ── 6.5. Cost-runaway gate (cold path only) ─────────────────────────
  // L2 cache miss confirmed; context assembled; the route is committing
  // to a paid LLM call. Charge against the IP + per-user, per-route
  // quota now — cache hits short-circuit above this line and never
  // touch the gate. See lib/secondary-llm-quota.ts.
  const quotaBlocked = await enforceSecondaryQuota(req, userId, 'ai-prompts');
  if (quotaBlocked) return quotaBlocked;

  // ── 7. L3: LLM call via the provider abstraction ────────────────────
  // Test-harness capture is bracketed around the LLM round-trip so the
  // recorded `totalMs` reflects model latency — not the auth + cache
  // overhead which is invariant across runs.
  const tLlmStart = performance.now();
  // Hoisted so the success-path recordRun (down by the cache write) can
  // see the token usage from `generateStructured`'s result. Stays null
  // when the call throws before usage is surfaced — `estimateCostUsd`
  // handles null safely.
  let llmUsage: AITokenUsage | null = null;
  let validated: AiPromptPackResponse;
  try {
    const result = await generateStructured({
      callSite: 'ai_prompt_pack',
      jsonSchema: AI_PROMPT_PACK_JSON_SCHEMA,
      temperature: 0.4,
      // Raised 8_192 → 12_000 to give headroom above the capped worst-case
      // output (20 steps × 1400-char bodies ≈ 8K tokens; see the maxItems /
      // maxLength caps in lib/ai-prompt-pack/schemas.ts). The old 8_192 was
      // BELOW the schema's own ceiling, so a full-length pack truncated
      // mid-JSON → strict-parse failure → retry exhaustion → the 502 you
      // saw at 29s. Cap + headroom together close that gap. Still well
      // under the provider's 16_384 hard limit.
      maxTokens: 12_000,
      // This call site runs on gpt-4.1-mini (a FAST, non-reasoning model — see
      // PER_CALL_SITE_DEFAULT_MODEL in lib/ai), which follows the safety
      // contract (INFRA+CODE mix, valid tool_ids) far better than gpt-4o-mini
      // without the latency of a reasoning model. So a generous repair budget:
      // 4 attempts (maxRetries 3) × 70s = 280s, under the 300s route
      // maxDuration. Each failed attempt echoes the exact validator error back
      // as a repair message.
      perCallTimeoutMs: 70_000,
      maxRetries: 3,
      modelOverride: devModelOverride,
      reasoningEffort: devReasoningEffort,
      messages: [
        { role: 'system', content: AI_PROMPT_PACK_SYSTEM_PROMPT },
        { role: 'user', content: buildAiPromptPackUserPrompt(context) },
      ],
      validate: (raw) =>
        validateAiPromptPackResponse(raw, {
          allowedToolIds: context.allowedToolIds,
        }),
    });
    if (result.truncated) {
      console.warn(
        '[/api/ai-prompts] response truncated; consider raising maxTokens',
      );
    }
    validated = result.parsed;
    llmUsage = result.usage;
  } catch (err) {
    if (err instanceof AIStructuredError) {
      console.warn(
        '[/api/ai-prompts] structured generation failed:',
        err.lastError,
      );
      Sentry.captureMessage('ai_prompt_pack generation failed', {
        level: 'warning',
        tags: {
          route: 'ai-prompts',
          phase: 'ai',
          code: 'AI_VALIDATION_FAILED',
          providerId: err.providerId,
          modelId: err.modelId,
          matchedConventionLockId: matchedLock?.id ?? null,
        },
        extra: {
          blueprintId: blueprint_id,
          attempts: err.attempts,
          lastError: err.lastError,
        },
      });
      void recordRun({
        timestamp: new Date().toISOString(),
        callSite: 'ai_prompt_pack',
        blueprintId: blueprint_id,
        promptPreview: truncatePrompt(row.input_text),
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
          error: AI_PROMPTS_ERRORS.GENERATION_FAILED,
          code: 'AI_VALIDATION_FAILED',
        },
        { status: 502 },
      );
    }
    console.error('[/api/ai-prompts] AI call failed:', err);
    void recordRun({
      timestamp: new Date().toISOString(),
      callSite: 'ai_prompt_pack',
      blueprintId: blueprint_id,
      promptPreview: truncatePrompt(row.input_text),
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
        route: 'ai-prompts',
        phase: 'ai',
        code: 'AI_UPSTREAM',
        matchedConventionLockId: matchedLock?.id ?? null,
      },
      extra: { blueprintId: blueprint_id },
    });
    return NextResponse.json(
      { error: AI_PROMPTS_ERRORS.GENERATION_FAILED, code: 'AI_UPSTREAM' },
      { status: 502 },
    );
  }

  // ── 8. Render the final markdown server-side ────────────────────────
  const generatedAt = new Date().toISOString();
  const markdown = renderAiPromptsMarkdown({
    context,
    llmOutput: validated,
    generatedAt,
  });
  const cacheEntry = buildCacheEntry({
    markdown,
    matchedConventionLockId: matchedLock?.id ?? null,
    generatedAt,
  });

  // ── 9. Freeze in L2 via CAS ─────────────────────────────────────────
  const cacheOutcome = await cacheMergeWithCAS<AiPromptPackCache>({
    deps: {
      selectParent: async () => {
        const { data, error } = await supabase
          .from('blueprints')
          .select('mutation_version, ai_prompt_pack_cache')
          .eq('id', blueprint_id)
          .eq('user_id', userId)
          .maybeSingle<{
            mutation_version: number | null;
            ai_prompt_pack_cache: unknown;
          }>();
        if (error) return { ok: false, error };
        if (!data) return { ok: true, parent: null };
        return {
          ok: true,
          parent: {
            mutation_version: data.mutation_version,
            cache: parseAiPromptPackCache(data.ai_prompt_pack_cache),
          },
        };
      },
      // Single-object cache (not a keyed map) — `existing` is either the
      // previously-cached value (race-loss case) or null. In the race-loss
      // case we still write OUR fresh entry; the other tab's identical
      // generation would produce identical markdown so last-write-wins is
      // harmless.
      buildMerged: () => cacheEntry,
      applyUpdate: async ({ predicateMutationVersion, mergedCache }) => {
        let query = supabase
          .from('blueprints')
          .update({ ai_prompt_pack_cache: mergedCache })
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
      '[/api/ai-prompts] supabase cache write failed:',
      cacheOutcome.error,
    );
    Sentry.captureException(cacheOutcome.error, {
      level: 'error',
      tags: {
        route: 'ai-prompts',
        phase: 'cache-write',
        code: 'CACHE_WRITE_FAILED',
        outcomeKind: cacheOutcome.kind,
      },
      extra: { blueprintId: blueprint_id },
    });
    return NextResponse.json(
      {
        error: AI_PROMPTS_ERRORS.CACHE_WRITE_FAILED,
        code: 'CACHE_WRITE_FAILED',
      },
      { status: 503, headers: { 'Retry-After': '5' } },
    );
  }
  if (cacheOutcome.kind === 'race-exhausted') {
    console.error(
      `[/api/ai-prompts] cache CAS exhausted after ${cacheOutcome.attempts} attempts`,
    );
    Sentry.captureMessage('[/api/ai-prompts] cache race exhausted', {
      level: 'error',
      tags: {
        route: 'ai-prompts',
        phase: 'cache-write',
        code: 'CACHE_RACE_EXHAUSTED',
      },
      extra: { blueprintId: blueprint_id, attempts: cacheOutcome.attempts },
    });
    return NextResponse.json(
      {
        error: AI_PROMPTS_ERRORS.CACHE_RACE_EXHAUSTED,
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
      `[/api/ai-prompts] cache write succeeded after ${cacheOutcome.attempts} attempts (lost ${cacheOutcome.attempts - 1} race(s))`,
    );
  }

  Sentry.addBreadcrumb({
    category: 'ai-prompts',
    level: 'info',
    message: 'generated and cached',
    data: {
      blueprintId: blueprint_id,
      matchedConventionLockId: matchedLock?.id ?? null,
      stepCount: validated.build_steps.length,
    },
  });

  void recordRun({
    timestamp: new Date().toISOString(),
    callSite: 'ai_prompt_pack',
    blueprintId: blueprint_id,
    promptPreview: truncatePrompt(row.input_text),
    model: devModelOverride ?? null,
    effort: devReasoningEffort ?? null,
    status: 'success',
    statusCode: 200,
    totalMs: Math.round(performance.now() - tLlmStart),
    resultSummary: `${validated.build_steps.length} build steps`,
    promptTokens: llmUsage?.promptTokens ?? null,
    completionTokens: llmUsage?.completionTokens ?? null,
    totalTokens: llmUsage?.totalTokens ?? null,
    costUsd: estimateCostUsd(devModelOverride ?? null, llmUsage),
  });

  return NextResponse.json({
    cached: false,
    markdown,
    matched_convention_lock_id: matchedLock?.id ?? null,
    generated_at: generatedAt,
  });
}

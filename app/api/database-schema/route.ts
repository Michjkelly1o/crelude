/**
 * POST /api/database-schema
 *
 * Returns the generated database schema for a blueprint, lazily generating it
 * the FIRST time a user clicks the canvas Database Schema node and caching
 * the result forever in Supabase (`blueprints.database_schema_cache` JSONB).
 *
 * Cache layers (see spec § 8.0):
 *   L1 — `useState` per mount (client-side; not this route's concern)
 *   L2 — `database_schema_cache` JSONB column on the blueprint row (this route)
 *   L3 — OpenAI structured-output call (only on L2 miss)
 *
 * Once L2 is written, the schema is FROZEN FOREVER — same blueprint always
 * returns the same payload across refreshes, sessions, and devices. We only
 * write to L2 if Zod validation passes (cache integrity rule).
 *
 * Multi-DB stacks: the cache is keyed by `toolId`, so a stack like
 * `['supabase', 'mongodb-atlas']` stores both schemas side-by-side. The
 * request body accepts an optional `tool_id` to pick which DB; omit it to
 * default to the first schema-capable tool in the stack (the single-DB case
 * keeps working with no client changes).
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
import { resolveAllSchemaCapabilities } from '@/lib/catalog/database-schema-capabilities';
import {
  databaseSchemaResponseZod,
  parseDatabaseSchemaCache,
  pickSchemasForCapability,
  stampDatabaseSchemaVersion,
  type DatabaseSchemaCache,
  type DatabaseSchemaResponse,
} from '@/lib/database-schema/schemas';
import {
  SCHEMA_SYSTEM_PROMPT,
  buildSchemaUserPrompt,
} from '@/lib/database-schema/prompt';
import type { CanonicalStackEntry } from '@/lib/schemas/project-plan';
import type { WorkflowGraph } from '@/lib/types';

export const runtime = 'nodejs';
/**
 * Route-level wall-clock budget. DB Schema generation calls a reasoning-
 * class model (gpt-5 family + o-series) when the dev dropdown overrides
 * the default — at `medium` / `high` effort the "thinking" phase can run
 * 60-180s. Mirrors /api/ai-prompts + /api/generate's 300s ceiling
 * (Vercel Pro's hard cap). Per-LLM-call budget on `generateStructured`
 * below.
 */
export const maxDuration = 300;

const requestBodySchema = z.object({
  blueprint_id: z.string().uuid(),
  /** Optional tool to fetch the schema for; defaults to first schema-capable tool in the stack. */
  tool_id: z.string().min(1).max(80).optional(),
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
   * dropdown route DB schema generation through the same model as
   * the blueprint that picked it.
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

interface BlueprintRowForSchema {
  id: string;
  user_id: string;
  input_text: string;
  workflow_json: WorkflowGraph | null;
  canonical_stack: CanonicalStackEntry[] | null;
  requires_database: boolean | null;
  /**
   * Stored as either the legacy single-payload shape (pre multi-DB) OR the
   * new keyed `Record<toolId, schema>` shape. `parseDatabaseSchemaCache`
   * normalizes both to the keyed shape on read.
   */
  database_schema_cache: unknown;
  /** Per-Version Caches (Phase 4): used to resolve `version_id` against versions[]. */
  versions: Array<{ id?: unknown }> | null;
  current_version_index: number | null;
}

function formatZodIssues(e: z.ZodError): string {
  return e.issues
    .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('; ')
    .slice(0, 1500);
}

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
    return NextResponse.json({ error: 'Invalid request: blueprint_id is required.' }, { status: 400 });
  }
  const { blueprint_id, tool_id: requestedToolId, version_id, _devAiModel, _devReasoningEffort } = parsed.data;

  // Dev-only model override — production silently ignores.
  const devModelOverride =
    process.env.NODE_ENV === 'development' && _devAiModel
      ? _devAiModel.trim() || undefined
      : undefined;
  if (devModelOverride) {
    console.warn(
      `[/api/database-schema] DEV model override: ${devModelOverride}`,
    );
  }
  const devReasoningEffort =
    process.env.NODE_ENV === 'development' && _devReasoningEffort
      ? _devReasoningEffort
      : undefined;
  if (devReasoningEffort) {
    console.warn(
      `[/api/database-schema] DEV reasoning effort: ${devReasoningEffort}`,
    );
  }

  const supabase = getServiceSupabase();

  // ── 2. Load the blueprint row (scoped to the signed-in user) ────────────────
  //
  // SELECT also pulls `versions` + `current_version_index` so we can
  // resolve `version_id` (when provided) against the live versions
  // array. Phase 4 — Per-Version Caches.
  const { data: row, error: selectError } = await supabase
    .from('blueprints')
    .select(
      'id, user_id, input_text, workflow_json, canonical_stack, requires_database, database_schema_cache, versions, current_version_index'
    )
    .eq('id', blueprint_id)
    .eq('user_id', userId)
    .maybeSingle<BlueprintRowForSchema>();

  if (selectError) {
    console.error('[/api/database-schema] supabase select failed:', selectError);
    Sentry.captureException(selectError, { tags: { route: 'database-schema', phase: 'select' } });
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
  //     Past versions never invoke the LLM. Cache present AND has the
  //     requested tool → return it. Either missing → 404
  //     `VERSION_HAS_NO_CACHE`.
  //   - Unknown to the blueprint's versions array → 422 `UNKNOWN_VERSION`.
  //
  // We skip the canonical_stack / tool resolution checks on this
  // branch — the past version had its own stack and if the tool
  // wasn't in it, no cache would exist (the 404 covers that case).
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
        .select('database_schema_cache')
        .eq('blueprint_id', blueprint_id)
        .eq('version_id', version_id)
        .maybeSingle<{ database_schema_cache: unknown }>();

      if (vcError) {
        console.error(
          '[/api/database-schema] version_caches select failed:',
          vcError,
        );
        Sentry.captureException(vcError, {
          tags: { route: 'database-schema', phase: 'version-cache-read' },
          extra: { blueprintId: blueprint_id, versionId: version_id },
        });
        return NextResponse.json(
          { error: 'Failed to load version cache.' },
          { status: 500 },
        );
      }

      // For past versions, requestedToolId is the tool the user clicked
      // on the past-version's workflow canvas. If they didn't specify,
      // we have no way to default — return VERSION_HAS_NO_CACHE.
      const cachedRaw = vc?.database_schema_cache;
      const cached = requestedToolId
        ? parseDatabaseSchemaCache(cachedRaw, requestedToolId)
        : null;
      const toolEntry = cached && requestedToolId
        ? cached[requestedToolId]
        : null;

      if (!toolEntry) {
        Sentry.addBreadcrumb({
          category: 'database-schema',
          level: 'info',
          message: 'no cache for past version + tool',
          data: {
            blueprintId: blueprint_id,
            versionId: version_id,
            toolId: requestedToolId ?? null,
            hasVersionCache: cachedRaw != null,
          },
        });
        return NextResponse.json(
          {
            error:
              "Database schema wasn't generated for this version. Promote the version to use Database Schema.",
            code: 'VERSION_HAS_NO_CACHE',
          },
          { status: 404 },
        );
      }

      Sentry.addBreadcrumb({
        category: 'database-schema',
        level: 'info',
        message: 'past version L2 cache hit',
        data: {
          blueprintId: blueprint_id,
          versionId: version_id,
          toolId: requestedToolId,
        },
      });
      return NextResponse.json({
        schema: toolEntry,
        cached: true,
        toolId: requestedToolId,
      });
    }
    // version_id matched current — fall through to live-cache path.
  }

  // ── 3. Resolve which tool to generate for ──────────────────────────────────
  // We need the tool decision BEFORE the cache lookup because the cache is
  // keyed by tool id. The flow:
  //   - Stack must include at least one schema-capable tool, else 422.
  //   - If the caller asked for a specific tool_id, it must be in that set.
  //   - Else default to the first one (preserves single-DB behavior).
  const canonicalStack = row.canonical_stack ?? [];
  if (canonicalStack.length === 0) {
    return NextResponse.json(
      { error: 'This blueprint predates the database schema feature. Generate a new blueprint to use it.' },
      { status: 422 }
    );
  }

  const allCapabilities = resolveAllSchemaCapabilities(canonicalStack);
  if (allCapabilities.length === 0) {
    return NextResponse.json(
      { error: 'This blueprint does not include a database tool that supports schema generation.' },
      { status: 422 }
    );
  }

  const capability = requestedToolId
    ? allCapabilities.find((c) => c.toolId === requestedToolId)
    : allCapabilities[0];

  if (!capability) {
    return NextResponse.json(
      { error: `Tool '${requestedToolId}' is not in this blueprint's database stack.` },
      { status: 422 }
    );
  }

  // ── 4. L2 cache hit → return frozen payload immediately ────────────────────
  // `parseDatabaseSchemaCache` accepts BOTH the legacy single-payload shape
  // and the new keyed shape; if a legacy row resolves, it gets re-filed under
  // the resolved fallback tool id (a no-op on the user side; the next write
  // upgrades the column to the new shape).
  const existingCache = parseDatabaseSchemaCache(
    row.database_schema_cache,
    capability.toolId,
  );

  if (existingCache && existingCache[capability.toolId]) {
    Sentry.addBreadcrumb({
      category: 'database-schema',
      level: 'info',
      message: 'L2 cache hit',
      data: {
        blueprintId: blueprint_id,
        capability: existingCache[capability.toolId].capability,
        toolId: capability.toolId,
      },
    });
    return NextResponse.json({
      schema: existingCache[capability.toolId],
      tool_id: capability.toolId,
      cached: true,
    });
  }

  // If the column has SOMETHING but the parser bailed (corrupt JSON / unknown
  // shape), Sentry it before regenerating. Real cache corruption is a
  // never-should-happen event.
  if (row.database_schema_cache != null && existingCache == null) {
    console.warn('[/api/database-schema] cached payload unrecognized; will regenerate', {
      blueprintId: blueprint_id,
    });
    Sentry.captureMessage('database_schema_cache corrupt', {
      level: 'warning',
      tags: { route: 'database-schema', phase: 'cache-parse' },
      extra: { blueprintId: blueprint_id },
    });
  }

  // ── 5. Guard: workflow graph required to generate ───────────────────────────
  const workflowGraph: WorkflowGraph = row.workflow_json ?? { nodes: [], edges: [] };
  if (workflowGraph.nodes.length === 0) {
    return NextResponse.json(
      { error: 'Blueprint has no workflow nodes to derive a schema from.' },
      { status: 422 }
    );
  }

  // ── 5.5. Cost-runaway gate (cold path only) ──────────────────────────────
  // L2 cache miss confirmed; the route is committing to a paid LLM call.
  // Charge against the IP + per-user, per-route quota now — cache hits
  // never touch this gate. See lib/secondary-llm-quota.ts.
  const quotaBlocked = await enforceSecondaryQuota(req, userId, 'database-schema');
  if (quotaBlocked) return quotaBlocked;

  // ── 6. L3: AI structured-output call (via lib/ai abstraction) ──────────────
  // The abstraction routes to OpenAI / DeepSeek / Anthropic based on the
  // AI_PROVIDER_DB_SCHEMA env var (or the global AI_PROVIDER + AI_MODEL).
  // Default config = OpenAI gpt-4o-mini, preserving prior behavior.
  const { openai: openaiSchemaDef, zod: bucketZod } = pickSchemasForCapability(capability.tag);

  // Test-harness capture is bracketed around the LLM round-trip; see
  // /api/ai-prompts for rationale.
  const tLlmStart = performance.now();
  // Hoisted so the success-path recordRun can pick up token usage.
  let llmUsage: AITokenUsage | null = null;
  let validated: DatabaseSchemaResponse;
  try {
    const result = await generateStructured({
      callSite: 'db_schema',
      jsonSchema: openaiSchemaDef,
      temperature: 0.2,
      // Raised 4_096 → 8_192. This route emits TWO full representations in
      // one response (sql + prisma, or rules + json_structure, or
      // proprietary + json_structure). For a non-trivial workflow — e.g. a
      // "map my whole network + automate messages + generate docs" app with
      // 8-10 tables — both copies together overflow 4_096, truncating the
      // JSON mid-string → strict-parse failure → the modal never reaches a
      // success state. The "EXTREME MINIMALISM" system prompt still keeps
      // real output far below this ceiling; 8_192 is headroom, not a target,
      // and stays well under the provider's 16_384 hard limit.
      maxTokens: 8_192,
      // Per-call wall-clock cap covering the worst case: gpt-5 /
      // gpt-5-mini at `high` reasoning effort. 30s default was too
      // tight for reasoning models; 120s × 2 attempts = 240s,
      // comfortably under the 300s route maxDuration. Fast non-
      // reasoning models still finish well under 30s.
      perCallTimeoutMs: 120_000,
      modelOverride: devModelOverride,
      reasoningEffort: devReasoningEffort,
      messages: [
        { role: 'system', content: SCHEMA_SYSTEM_PROMPT },
        {
          role: 'user',
          content: buildSchemaUserPrompt({
            capability: capability.tag,
            userInputText: row.input_text,
            databaseToolDisplayName: capability.toolDisplayName,
            workflowGraph,
          }),
        },
      ],
      // Bucket-discriminant Zod first (cheap); union Zod second (belt-and-
      // suspenders, should be impossible to fail once the bucket passes).
      validate: (raw): { ok: true; value: DatabaseSchemaResponse } | { ok: false; errorSummary: string } => {
        const bucketParsed = bucketZod.safeParse(raw);
        if (!bucketParsed.success) {
          return { ok: false, errorSummary: formatZodIssues(bucketParsed.error) };
        }
        const unionParsed = databaseSchemaResponseZod.safeParse(bucketParsed.data);
        if (!unionParsed.success) {
          return { ok: false, errorSummary: formatZodIssues(unionParsed.error) };
        }
        return { ok: true, value: unionParsed.data };
      },
    });
    if (result.truncated) {
      console.warn('[/api/database-schema] response truncated; consider raising maxTokens');
    }
    validated = result.parsed;
    llmUsage = result.usage;
  } catch (err) {
    if (err instanceof AIStructuredError) {
      console.warn('[/api/database-schema] structured generation failed:', err.lastError);
      Sentry.captureMessage('database_schema generation failed', {
        level: 'warning',
        tags: {
          route: 'database-schema',
          phase: 'ai',
          capability: capability.tag,
          providerId: err.providerId,
          modelId: err.modelId,
        },
        extra: { blueprintId: blueprint_id, attempts: err.attempts, lastError: err.lastError },
      });
      void recordRun({
        timestamp: new Date().toISOString(),
        callSite: 'db_schema',
        blueprintId: blueprint_id,
        promptPreview: truncatePrompt(`tool: ${capability.toolId} (${capability.tag}) — ${row.input_text}`),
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
        { error: 'Generated schema was malformed. Please try again.' },
        { status: 502 }
      );
    }
    console.error('[/api/database-schema] AI call failed:', err);
    void recordRun({
      timestamp: new Date().toISOString(),
      callSite: 'db_schema',
      blueprintId: blueprint_id,
      promptPreview: truncatePrompt(`tool: ${capability.toolId} (${capability.tag}) — ${row.input_text}`),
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
      tags: { route: 'database-schema', phase: 'ai', capability: capability.tag },
    });
    return NextResponse.json(
      { error: 'Failed to generate schema. Please try again.' },
      { status: 502 }
    );
  }

  // ── 7. Freeze in L2 via optimistic-concurrency CAS (audit § 2.1 + 2.2) ─────
  // The merge re-runs each attempt: a racing transaction (a parallel
  // generation for a DIFFERENT toolId on the same blueprint) bumps
  // mutation_version, we re-select, our merge now picks up the racer's
  // entry too, and our UPDATE writes the union. No more silent loss.
  // The toolId we're writing for is captured in `targetToolId` so it
  // survives the retry-rebuild.
  const targetToolId = capability.toolId;
  const stampedValidated = stampDatabaseSchemaVersion(validated);

  const cacheOutcome = await cacheMergeWithCAS<DatabaseSchemaCache>({
    deps: {
      selectParent: async () => {
        const { data, error } = await supabase
          .from('blueprints')
          .select('mutation_version, database_schema_cache')
          .eq('id', blueprint_id)
          .eq('user_id', userId)
          .maybeSingle<{
            mutation_version: number | null;
            database_schema_cache: unknown;
          }>();
        if (error) return { ok: false, error };
        if (!data) return { ok: true, parent: null };
        return {
          ok: true,
          parent: {
            mutation_version: data.mutation_version,
            cache: parseDatabaseSchemaCache(data.database_schema_cache, targetToolId),
          },
        };
      },
      buildMerged: (existing) => ({
        ...(existing ?? {}),
        [targetToolId]: stampedValidated,
      }),
      applyUpdate: async ({ predicateMutationVersion, mergedCache }) => {
        let query = supabase
          .from('blueprints')
          .update({ database_schema_cache: mergedCache })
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

  // Audit § 2.1 — cache-write failure now propagates as 503 instead of
  // 200 + cached:false. The old behavior produced the cost-runaway loop
  // described in the audit (client thinks "regenerate next click" → re-
  // pays LLM cost). 503 + `Retry-After` tells the client to back off
  // and retry without firing a fresh LLM call.
  if (cacheOutcome.kind === 'select-error' || cacheOutcome.kind === 'update-error') {
    console.error('[/api/database-schema] supabase cache write failed:', cacheOutcome.error);
    Sentry.captureException(cacheOutcome.error, {
      level: 'error',
      tags: {
        route: 'database-schema',
        phase: 'cache-write',
        capability: capability.tag,
        outcomeKind: cacheOutcome.kind,
      },
    });
    return NextResponse.json(
      {
        error: "We generated your schema but couldn't save it. Try again.",
        code: 'CACHE_WRITE_FAILED',
      },
      { status: 503, headers: { 'Retry-After': '5' } },
    );
  }
  if (cacheOutcome.kind === 'race-exhausted') {
    console.error(
      `[/api/database-schema] cache CAS exhausted after ${cacheOutcome.attempts} attempts`,
    );
    Sentry.captureMessage('[/api/database-schema] cache race exhausted', {
      level: 'error',
      tags: { route: 'database-schema', code: 'CACHE_RACE_EXHAUSTED' },
      extra: { blueprintId: blueprint_id, attempts: cacheOutcome.attempts },
    });
    return NextResponse.json(
      {
        error: 'High concurrent activity prevented us from caching the schema. Try again.',
        code: 'CACHE_RACE_EXHAUSTED',
      },
      { status: 503, headers: { 'Retry-After': '5' } },
    );
  }
  if (cacheOutcome.kind === 'parent-missing') {
    // Blueprint was deleted between the initial SELECT (line ~100) and
    // the cache write. Surface as 404 so the client clears its stale ref.
    return NextResponse.json({ error: 'Blueprint not found.' }, { status: 404 });
  }
  if (cacheOutcome.attempts > 1) {
    console.warn(
      `[/api/database-schema] cache write succeeded after ${cacheOutcome.attempts} attempts (lost ${cacheOutcome.attempts - 1} race(s))`,
    );
  }

  // Breadcrumb on the cold-path success so we can audit cost-driving requests
  // (each one represents an OpenAI call that won't recur for this blueprint).
  Sentry.addBreadcrumb({
    category: 'database-schema',
    level: 'info',
    message: 'generated and cached',
    data: {
      blueprintId: blueprint_id,
      capability: capability.tag,
      toolId: capability.toolId,
    },
  });

  void recordRun({
    timestamp: new Date().toISOString(),
    callSite: 'db_schema',
    blueprintId: blueprint_id,
    promptPreview: truncatePrompt(`tool: ${capability.toolId} (${capability.tag}) — ${row.input_text}`),
    model: devModelOverride ?? null,
    effort: devReasoningEffort ?? null,
    status: 'success',
    statusCode: 200,
    totalMs: Math.round(performance.now() - tLlmStart),
    resultSummary: `${capability.tag} schema`,
    promptTokens: llmUsage?.promptTokens ?? null,
    completionTokens: llmUsage?.completionTokens ?? null,
    totalTokens: llmUsage?.totalTokens ?? null,
    costUsd: estimateCostUsd(devModelOverride ?? null, llmUsage),
  });

  return NextResponse.json({
    schema: validated,
    tool_id: capability.toolId,
    cached: false,
  });
}

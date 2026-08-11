/**
 * POST `/api/generate` — one HTTP round-trip; runs the full split pipeline, then validation, repair, and persistence shape.
 *
 * Error JSON: `{ error, code }` (copy from `lib/guardrails/messages.ts`):
 * - `400` + `BAD_REQUEST` — body failed `generateRequestBodySchema`
 * - `422` + `INPUT_TOO_LONG` | `INPUT_BLOCKED` — `checkPromptInjection`
 * - `422` + `OUTPUT_INVALID` — `runSplitBlueprintPipeline` failed, step-4 vs graph mismatch, or `blueprintSchema` rejected the candidate
 * - `503` + `PROVIDER_KEY_MISSING` — at least one configured pipeline-step provider has no API key in env (see `checkProviderConfig` in `lib/ai/`)
 * - `503` + `QUOTA_CHECK_FAILED` — daily quota count returned null (Supabase outage); we fail-closed to avoid unlimited LLM calls (audit § 1.1). Includes `Retry-After: 30`.
 * - `502` + `AI_UPSTREAM` — upstream provider API error (auth, rate limit, invalid schema, etc.); provider-agnostic code so swapping models doesn't churn callers
 * - `500` + `SERVER_ERROR` — unexpected server error
 *
 * Success: optional header `Server-Timing: pipeline;dur=…` (ms for `runSplitBlueprintPipeline` only).
 *
 * Cancellation (audit § 1.2): a shared `AbortController` is plumbed into
 * `runSplitBlueprintPipeline`. It's tripped by EITHER `request.signal`
 * firing OR `ReadableStream.cancel()` firing. On abort the provider SDKs
 * close their in-flight HTTP connections (no more paid tokens), the
 * pipeline short-circuits at the next step boundary with
 * `{ reason: 'aborted' }`, and the route skips Supabase persistence + SSE
 * delivery and closes the stream silently. One Sentry breadcrumb is
 * emitted so a sustained spike is visible.
 */
import { APIError } from 'openai';
import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import * as Sentry from '@sentry/nextjs';

import { runSplitBlueprintPipeline, type PipelineProgressEvent } from '@/lib/pipeline';
import { recordRun, truncatePrompt } from '@/lib/test-harness/capture';
import { estimateCostUsd } from '@/lib/test-harness/pricing';
import { checkProviderConfig } from '@/lib/ai';
import { MAX_BLUEPRINT_VERSIONS, regenerateBlueprintWithCAS } from '@/lib/blueprint-regenerate';
import { getServiceSupabase } from '@/lib/supabase-server';
import { GUARDRAIL_MESSAGES } from '@/lib/guardrails/messages';
import { checkPromptInjection } from '@/lib/guardrails/prompt-injection';
import {
  countGenerationsSince,
  decideQuotaAction,
  getBurstQuota,
  getBurstWindowMin,
  getBypassUserIds,
  getDailyQuota,
} from '@/lib/generation-quota';
import { consumeIpToken, extractClientIp } from '@/lib/ip-rate-limit';
import { hasAnyDatabaseSchemaCapability } from '@/lib/catalog/database-schema-capabilities';
import {
  blueprintSchema,
  generateRequestBodySchema,
} from '@/lib/schemas/blueprint';
import type { WorkflowGraph } from '@/lib/types';
import {
  getStep4LockedCanonicalStack,
  getWorkflowToolNodeLabels,
  logCatalogPostGenerateAlignment,
} from '@/lib/catalog/post-generate-alignment';
import { validateStep4WorkflowToolAlignment } from '@/lib/catalog/validate-step4-graph';
import { alignWorkflowToolLabelsToCanonicalStack, zeroWorkflowNodePositions } from '@/lib/workflow-normalize';
import { repairWorkflowGraph } from '@/lib/workflow-repair';

// Bumped from 120 → 300 to fit DeepSeek's reasoner-tier latency on
// Step B (≤ 90s per call × up to 3 retries = ≤ 270s worst case, +15s
// post-pipeline persist/SSE work). NOTE: Vercel platform limits — Pro
// tier supports 300s, Hobby tier caps at 60s (which won't work with
// any model this codebase calls). Local dev has no platform limit.
// If you switch to a faster provider (OpenAI / Anthropic), drop this
// back to 120 and reduce PIPELINE_STEP_TIMEOUT_MS in
// lib/pipeline/generate-blueprint.ts.
export const maxDuration = 300;

// Quota config + the counting helper live in `lib/generation-quota.ts` so the
// /api/generation-quota read endpoint and this enforcement path agree.

export async function POST(request: Request) {
  try {
    // IP-based rate limit BEFORE auth. Catches distributed attacks that
    // spread requests across many accounts (each within their per-user
    // quota). In-memory sliding window per Vercel instance — see
    // lib/ip-rate-limit.ts for the tradeoffs.
    const ipResult = await consumeIpToken(extractClientIp(request));
    if (!ipResult.allowed) {
      const retryAfterSec = Math.ceil(ipResult.retryAfterMs / 1000);
      return Response.json(
        {
          error: `Too many requests from this network (${ipResult.rpm}/min limit). Please wait ${retryAfterSec}s and try again.`,
          code: 'IP_RATE_LIMITED',
        },
        {
          status: 429,
          headers: { 'Retry-After': String(retryAfterSec) },
        }
      );
    }

    const { userId } = await auth();
    if (!userId) {
      return Response.json(
        { error: 'You must be signed in to generate a blueprint.', code: 'UNAUTHENTICATED' },
        { status: 401 }
      );
    }

    // Attach the Clerk user id to any Sentry events captured during this
    // request — so dashboard errors show "who hit this" instead of being
    // anonymous. Mirrors what SentryUserSync does for client errors.
    Sentry.setUser({ id: userId });

    /**
     * Per-user quota checks (skipped for admin user ids in `RATE_LIMIT_BYPASS_USER_IDS`).
     * Two layers, BURST checked first so the user gets the "wait a few minutes"
     * message instead of "try tomorrow" when both would trigger.
     *
     * Both queries are `count: 'exact', head: true` — no row payload returned,
     * the DB just counts via the `(user_id, created_at DESC)` index. Cheap.
     *
     * Failure modes (audit § 1.1):
     *   - burst null → fail-open (short window, daily ceiling still applies next check).
     *   - daily null → fail-CLOSED with 503 `QUOTA_CHECK_FAILED`. A sustained
     *     Supabase outage with fail-open here would mean unlimited paid LLM
     *     calls per signed-in user.
     */
    if (!getBypassUserIds().has(userId)) {
      const burstQuota = getBurstQuota();
      const burstWindowMin = getBurstWindowMin();
      const dailyQuota = getDailyQuota();

      const [burstUsed, dailyUsed] = await Promise.all([
        countGenerationsSince(userId, burstWindowMin * 60 * 1000),
        countGenerationsSince(userId, 24 * 60 * 60 * 1000),
      ]);

      const decision = decideQuotaAction({
        burstUsed,
        dailyUsed,
        burstQuota,
        dailyQuota,
        burstWindowMin,
      });

      if (decision.kind === 'burst-exceeded') {
        return Response.json(
          {
            error: `You've reached the short-window limit (${decision.burstQuota} per ${decision.burstWindowMin} min). Please wait a few minutes and try again.`,
            code: 'BURST_QUOTA_EXCEEDED',
          },
          { status: 429 }
        );
      }

      if (decision.kind === 'daily-exceeded') {
        return Response.json(
          {
            error: `You've used all ${decision.dailyQuota} of your daily generations. Your quota refills 24 hours after each generation.`,
            code: 'QUOTA_EXCEEDED',
          },
          { status: 429 }
        );
      }

      if (decision.kind === 'check-failed') {
        // Surface to Sentry so a sustained outage gets noticed. Includes the
        // user id (already set above via Sentry.setUser) plus the specific
        // null branch for triage.
        Sentry.captureMessage('[generation-quota] daily count null — failing closed', {
          level: 'error',
          tags: { code: 'QUOTA_CHECK_FAILED', reason: decision.reason },
        });
        return Response.json(
          { error: GUARDRAIL_MESSAGES.QUOTA_CHECK_FAILED, code: 'QUOTA_CHECK_FAILED' },
          { status: 503, headers: { 'Retry-After': '30' } }
        );
      }
      // decision.kind === 'allow' — fall through to the rest of the handler.
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch (err) {
      console.warn('[/api/generate] BAD_REQUEST: body is not valid JSON', err);
      return Response.json(
        { error: GUARDRAIL_MESSAGES.BAD_REQUEST, code: 'BAD_REQUEST' },
        { status: 400 }
      );
    }

    const bodyParsed = generateRequestBodySchema.safeParse(body);
    if (!bodyParsed.success) {
      console.warn(
        '[/api/generate] BAD_REQUEST: body schema validation failed',
        { issues: bodyParsed.error.issues, receivedKeys: body && typeof body === 'object' ? Object.keys(body) : null },
      );
      return Response.json(
        { error: GUARDRAIL_MESSAGES.BAD_REQUEST, code: 'BAD_REQUEST' },
        { status: 400 }
      );
    }

    const { inputText, comfortLevel, primaryGoal, regenerateBlueprintId, _devAiModel, _devReasoningEffort } = bodyParsed.data;

    // Dev-only request-level model override. The body schema accepts the
    // field in any environment, but we ONLY forward it to the pipeline
    // when running in development. Production deployments silently
    // ignore it — no chance of a client manipulating which model gets
    // billed for paying users.
    const devModelOverride =
      process.env.NODE_ENV === 'development' && _devAiModel
        ? _devAiModel.trim() || undefined
        : undefined;
    if (devModelOverride) {
      console.warn(
        `[/api/generate] DEV model override: ${devModelOverride} (this only fires in development)`,
      );
    }
    // Sibling override for reasoning_effort. Same dev-only gate.
    const devReasoningEffort =
      process.env.NODE_ENV === 'development' && _devReasoningEffort
        ? _devReasoningEffort
        : undefined;
    if (devReasoningEffort) {
      console.warn(
        `[/api/generate] DEV reasoning effort: ${devReasoningEffort}`,
      );
    }

    const injection = checkPromptInjection(inputText);
    if (!injection.ok) {
      const isLength = injection.reason === 'length';
      return Response.json(
        {
          error: isLength ? GUARDRAIL_MESSAGES.INPUT_TOO_LONG : GUARDRAIL_MESSAGES.INPUT_BLOCKED,
          code: isLength ? 'INPUT_TOO_LONG' : 'INPUT_BLOCKED',
        },
        { status: 422 }
      );
    }

    // Provider-aware preflight. Replaces the legacy hardcoded
    // OPENAI_API_KEY check so a DeepSeek-only or Anthropic-only setup
    // boots cleanly. Resolves every call site → required API key, then
    // reports any missing ones with an actionable, provider-specific
    // message (e.g. "Set DEEPSEEK_API_KEY, then restart the dev server.").
    const cfg = checkProviderConfig();
    if (!cfg.ok) {
      // Per UI Copy Principles, the END USER sees a project-focused
      // unavailable message — NO env-var names, NO call-site → provider
      // mapping leaking from `checkProviderConfig`. The OPERATOR gets
      // the actionable detail via console + Sentry so they can fix the
      // deployment without surfacing internals to the user.
      const list = cfg.missingEnvVars.join(', ');
      const sites = cfg.callSites
        .filter((c) => !c.envVarSet)
        .map((c) => `${c.callSite} → ${c.providerId}`)
        .join('; ');
      console.error(
        `[/api/generate] provider key(s) missing. envVars=${list}; sites=${sites}`,
      );
      Sentry.captureMessage('[/api/generate] PROVIDER_KEY_MISSING', {
        level: 'error',
        tags: { code: 'PROVIDER_KEY_MISSING' },
        extra: { missingEnvVars: cfg.missingEnvVars, callSites: cfg.callSites },
      });
      return Response.json(
        {
          error: GUARDRAIL_MESSAGES.PROVIDER_KEY_MISSING,
          code: 'PROVIDER_KEY_MISSING',
        },
        { status: 503 },
      );
    }

    // From here on the response is a Server-Sent Events stream so the
    // loading skeleton can advance with REAL pipeline progress instead
    // of a cosmetic 3.2s timer. The events emitted are:
    //   - `progress` : `PipelineProgressEvent` ({step-start, step-done})
    //   - `result`   : final blueprint payload (success path)
    //   - `error`    : { error, code } matching the legacy JSON shape so
    //                  the client error renderer doesn't need to fork
    // The stream closes after `result` or `error` fires. Pre-flight
    // checks above this point still return regular JSON because they
    // short-circuit before any LLM work happens.
    //
    // Audit § 1.2 — Cancellation contract.
    // `pipelineAbort` is the single source of truth. It fires when EITHER:
    //   (a) `request.signal` fires (Node's per-request abort — tab close,
    //       network drop, browser refresh; only available in the route's
    //       runtime, not always in older Vercel versions, hence the guard),
    //   (b) `ReadableStream.cancel()` fires (the platform's signal that the
    //       SSE consumer has gone away — the more reliable signal in
    //       practice).
    // Aborting closes every in-flight LLM HTTP connection (provider SDKs
    // accept the signal directly), short-circuits the pipeline between
    // steps, and skips Supabase persistence — so zero zombie writes and
    // zero zombie LLM tokens.
    const pipelineAbort = new AbortController();
    const linkRequestSignal = () => {
      const reqSig: AbortSignal | undefined =
        // Next.js's `Request` extends the standard interface; `.signal`
        // is present at runtime in App Router but typed as optional.
        (request as Request & { signal?: AbortSignal }).signal;
      if (!reqSig) return;
      if (reqSig.aborted) {
        pipelineAbort.abort('request-signal-already-aborted');
        return;
      }
      reqSig.addEventListener(
        'abort',
        () => pipelineAbort.abort('request-signal-aborted'),
        { once: true },
      );
    };
    linkRequestSignal();

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        // `send` may be called after the consumer goes away; `enqueue`
        // throws on a closed controller. Swallow that error — the SSE
        // consumer is already gone, there's nothing to deliver to.
        const send = (event: string, data: unknown) => {
          if (pipelineAbort.signal.aborted) return;
          try {
            controller.enqueue(
              encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
            );
          } catch {
            // Controller closed (consumer disconnected mid-write). The
            // pipelineAbort.signal will follow via the cancel() hook
            // below; in the meantime, drop the event silently.
          }
        };

        const tPipeline = performance.now();
        // Test-harness step timings, populated as the pipeline emits
        // `step-done` events. Captured into the JSONL record on each
        // terminal path below so the harness table can show per-step
        // bars without parsing terminal output.
        const harnessSteps: { a?: number; b?: number; c?: number } = {};
        // Parallel accumulator for token usage. Sums across all three
        // steps — matches the "what did this pipeline cost?" question
        // the harness wants to answer. Each step contributes whatever
        // its `generateStructured` aggregator surfaced (which itself
        // already sums across internal retries within the step). A
        // step that errored or had null usage just contributes zero.
        let harnessPromptTokens = 0;
        let harnessCompletionTokens = 0;
        let harnessTotalTokens = 0;
        let harnessSawUsage = false;
        // Snapshot helper — spreads into every `recordRun` below so we
        // don't duplicate the null-handling rules. Treats "no step ever
        // reported usage" as unknown (null) rather than zero; once at
        // least one step contributes, totals reflect what was spent
        // even on the error / aborted paths (partial spend is real
        // information).
        const harnessTokensSnapshot = () => ({
          promptTokens: harnessSawUsage ? harnessPromptTokens : null,
          completionTokens: harnessSawUsage ? harnessCompletionTokens : null,
          totalTokens: harnessSawUsage ? harnessTotalTokens : null,
          costUsd: harnessSawUsage
            ? estimateCostUsd(devModelOverride ?? null, {
                promptTokens: harnessPromptTokens,
                completionTokens: harnessCompletionTokens,
                totalTokens: harnessTotalTokens,
              })
            : null,
        });
        let run;
        try {
          run = await runSplitBlueprintPipeline(
            { inputText, comfortLevel, primaryGoal },
            {
              onProgress: (e: PipelineProgressEvent) => {
                if (e.type === 'step-done' && typeof e.ms === 'number') {
                  // Only the FIRST attempt's timings are kept — retries
                  // muddy the "how fast was this generation" question we
                  // want to answer with the table. If you care about
                  // retry counts later, add an `attempts` field.
                  if (harnessSteps[e.step] === undefined) {
                    harnessSteps[e.step] = e.ms;
                  }
                  if (e.usage) {
                    harnessSawUsage = true;
                    harnessPromptTokens += e.usage.promptTokens ?? 0;
                    harnessCompletionTokens += e.usage.completionTokens ?? 0;
                    harnessTotalTokens += e.usage.totalTokens ?? 0;
                  }
                }
                send('progress', e);
              },
              signal: pipelineAbort.signal,
              // Dev-only — undefined in production thanks to the guard above.
              devModelOverride,
              devReasoningEffort,
            },
          );
        } catch (err) {
          // Provider SDK threw an unexpected error (already gone via
          // generateStructured's AbortError path if signal-related).
          console.error('[/api/generate] Error:', err);
          if (pipelineAbort.signal.aborted) {
            // Consumer left mid-pipeline; don't try to deliver anything.
            try { controller.close(); } catch { /* already closed */ }
            return;
          }
          if (err instanceof APIError) {
            // Per UI Copy Principles, error messages stay project-focused
            // and don't expose the underlying AI provider mechanic. The
            // operator still gets full upstream-error detail via the
            // existing console.error / Sentry capture above.
            const message =
              err.status === 401
                ? 'Generation is temporarily unavailable. Please try again later, or contact support if this persists.'
                : err.status === 429
                  ? "We're a bit overloaded right now. Please wait a moment and try again."
                  : 'Generation failed. Please try again in a moment.';
            send('error', { error: message, code: 'AI_UPSTREAM' });
          } else {
            send('error', { error: GUARDRAIL_MESSAGES.SERVER_ERROR, code: 'SERVER_ERROR' });
          }
          void recordRun({
            timestamp: new Date().toISOString(),
            callSite: 'pipeline',
            blueprintId: null,
            promptPreview: truncatePrompt(inputText),
            model: devModelOverride ?? null,
            effort: devReasoningEffort ?? null,
            status: 'error',
            statusCode: err instanceof APIError ? err.status : 'SERVER_ERROR',
            totalMs: Math.round(performance.now() - tPipeline),
            steps: harnessSteps,
            resultSummary: null,
            errorMessage: err instanceof Error ? err.message : 'Pipeline threw',
            ...harnessTokensSnapshot(),
          });
          try { controller.close(); } catch { /* already closed */ }
          return;
        }
        const pipelineMs = Math.round(performance.now() - tPipeline);

        if (!run.ok) {
          if (run.reason === 'aborted') {
            // Audit § 1.2 — consumer disconnected mid-pipeline. NOT a
            // real failure; one Sentry breadcrumb so a sustained spike
            // is visible, then close silently. No `error` event emitted
            // (the consumer is gone), no Supabase write.
            Sentry.captureMessage('[/api/generate] pipeline aborted (client disconnect)', {
              level: 'info',
              tags: { code: 'PIPELINE_ABORTED' },
            });
            void recordRun({
              timestamp: new Date().toISOString(),
              callSite: 'pipeline',
              blueprintId: null,
              promptPreview: truncatePrompt(inputText),
              model: devModelOverride ?? null,
              effort: devReasoningEffort ?? null,
              status: 'aborted',
              totalMs: pipelineMs,
              steps: harnessSteps,
              resultSummary: null,
              ...harnessTokensSnapshot(),
            });
            try { controller.close(); } catch { /* already closed */ }
            return;
          }
          console.warn('[/api/generate] pipeline failed:', run.reason);
          send('error', { error: GUARDRAIL_MESSAGES.OUTPUT_INVALID, code: 'OUTPUT_INVALID' });
          void recordRun({
            timestamp: new Date().toISOString(),
            callSite: 'pipeline',
            blueprintId: null,
            promptPreview: truncatePrompt(inputText),
            model: devModelOverride ?? null,
            effort: devReasoningEffort ?? null,
            status: 'error',
            statusCode: 'OUTPUT_INVALID',
            totalMs: pipelineMs,
            steps: harnessSteps,
            resultSummary: null,
            errorMessage: `pipeline reason: ${run.reason}`,
            ...harnessTokensSnapshot(),
          });
          try { controller.close(); } catch { /* already closed */ }
          return;
        }

        // Last-chance abort check before persistence. Skipping Supabase
        // when the consumer is gone closes the "zombie write" loophole
        // from audit § 1.2.
        if (pipelineAbort.signal.aborted) {
          try { controller.close(); } catch { /* already closed */ }
          return;
        }

        try {
          const finalPayload = await buildResponsePayload({
            run,
            inputText,
            comfortLevel,
            primaryGoal,
            regenerateBlueprintId: regenerateBlueprintId ?? null,
            userId,
            pipelineMs,
          });
          if ('error' in finalPayload) {
            send('error', finalPayload);
            void recordRun({
              timestamp: new Date().toISOString(),
              callSite: 'pipeline',
              blueprintId: null,
              promptPreview: truncatePrompt(inputText),
              model: devModelOverride ?? null,
              effort: devReasoningEffort ?? null,
              status: 'error',
              statusCode: finalPayload.code ?? 'POST_PIPELINE',
              totalMs: Math.round(performance.now() - tPipeline),
              steps: harnessSteps,
              resultSummary: null,
              errorMessage: finalPayload.error,
              ...harnessTokensSnapshot(),
            });
            try { controller.close(); } catch { /* already closed */ }
            return;
          }
          send('result', finalPayload);
          void recordRun({
            timestamp: new Date().toISOString(),
            callSite: 'pipeline',
            blueprintId: finalPayload.id ?? null,
            promptPreview: truncatePrompt(inputText),
            model: devModelOverride ?? null,
            effort: devReasoningEffort ?? null,
            status: 'success',
            statusCode: 200,
            totalMs: Math.round(performance.now() - tPipeline),
            steps: harnessSteps,
            resultSummary: finalPayload.workflow_json?.nodes
              ? `${finalPayload.workflow_json.nodes.length} nodes`
              : 'generated',
            ...harnessTokensSnapshot(),
          });
          try { controller.close(); } catch { /* already closed */ }
        } catch (err) {
          console.error('[/api/generate] post-pipeline error:', err);
          send('error', { error: GUARDRAIL_MESSAGES.SERVER_ERROR, code: 'SERVER_ERROR' });
          void recordRun({
            timestamp: new Date().toISOString(),
            callSite: 'pipeline',
            blueprintId: null,
            promptPreview: truncatePrompt(inputText),
            model: devModelOverride ?? null,
            effort: devReasoningEffort ?? null,
            status: 'error',
            statusCode: 'SERVER_ERROR',
            totalMs: Math.round(performance.now() - tPipeline),
            steps: harnessSteps,
            resultSummary: null,
            errorMessage: err instanceof Error ? err.message : 'post-pipeline threw',
            ...harnessTokensSnapshot(),
          });
          try { controller.close(); } catch { /* already closed */ }
        }
      },
      cancel(reason) {
        // Platform-level signal that the SSE consumer is gone. Trip the
        // shared AbortController so the in-flight LLM HTTP connections
        // are closed and the pipeline short-circuits at its next step
        // boundary. Idempotent: `.abort()` on an already-aborted signal
        // is a no-op.
        pipelineAbort.abort(reason ?? 'readable-stream-cancel');
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
      },
    });

  } catch (err) {
    console.error('[/api/generate] Error:', err);
    // The OpenAI SDK class is reused by every OpenAI-compatible provider
    // (DeepSeek, Together, Groq, etc.) — `APIError` therefore carries
    // upstream errors regardless of which provider answered. Messages
    // are provider-agnostic so the user sees the same shape whether
    // they're on DeepSeek today or OpenAI tomorrow.
    if (err instanceof APIError) {
      // Per UI Copy Principles, error messages stay project-focused and
      // don't expose the underlying AI provider mechanic. The operator
      // still gets full upstream-error detail via Sentry captures above.
      const message =
        err.status === 401
          ? 'Generation is temporarily unavailable. Please try again later, or contact support if this persists.'
          : err.status === 429
            ? "We're a bit overloaded right now. Please wait a moment and try again."
            : 'Generation failed. Please try again in a moment.';
      const status = typeof err.status === 'number' && err.status >= 400 ? err.status : 502;
      return Response.json({ error: message, code: 'AI_UPSTREAM' }, { status });
    }
    return Response.json(
      { error: GUARDRAIL_MESSAGES.SERVER_ERROR, code: 'SERVER_ERROR' },
      { status: 500 }
    );
  }
}

type BuildResponsePayloadArgs = {
  run: Extract<Awaited<ReturnType<typeof runSplitBlueprintPipeline>>, { ok: true }>;
  inputText: string;
  comfortLevel: 'visual' | 'scripter';
  primaryGoal: 'personal' | 'saas';
  regenerateBlueprintId: string | null;
  userId: string;
  pipelineMs: number;
};

type BuildResponsePayloadResult =
  | { error: string; code: string }
  | import('@/lib/schemas/blueprint').BlueprintParsed;

/**
 * Pure post-pipeline work: align workflow tool labels to the canonical stack,
 * validate the step-4 ↔ graph invariant, run the final `blueprintSchema`
 * check, persist (insert OR regenerate-update), and emit the success
 * breadcrumb. Returns `{ error, code }` on any validation/alignment failure
 * (callers SSE-emit it as an `error` event) or the blueprint payload on
 * success. Never throws — the streaming caller wraps the call site in a
 * try/catch for defense in depth, but this function reports failures via
 * the return type so the SSE contract stays simple.
 *
 * Supabase persistence failures (insert error, regenerate update error,
 * unreachable DB) are intentionally swallowed and reported to Sentry: the
 * user already has a successful AI response in hand, so blocking the
 * response on a DB blip would be worse than the (rare) lost-on-reload
 * outcome. Same fail-soft policy the original inline code had.
 */
async function buildResponsePayload(
  args: BuildResponsePayloadArgs,
): Promise<BuildResponsePayloadResult> {
  const { run, inputText, comfortLevel, primaryGoal, regenerateBlueprintId, userId, pipelineMs } = args;

  const aiResponse = run.merged;
  const parsedJson = run.rawForAlignment;

  const graphAligned: WorkflowGraph | null =
    aiResponse.is_valid_architecture_request && aiResponse.workflow_graph && run.canonicalStack.length > 0
      ? alignWorkflowToolLabelsToCanonicalStack(
          aiResponse.workflow_graph as WorkflowGraph,
          run.canonicalStack
        )
      : (aiResponse.workflow_graph as WorkflowGraph | null);

  const graphInv = validateStep4WorkflowToolAlignment({
    isValid: aiResponse.is_valid_architecture_request,
    raw: parsedJson,
    workflow: graphAligned,
    canonicalStack:
      aiResponse.is_valid_architecture_request && run.canonicalStack.length > 0
        ? run.canonicalStack
        : null,
  });
  if (!graphInv.ok) {
    console.warn('[/api/generate] step_4 vs workflow tool invariant', graphInv.reason);
    return { error: GUARDRAIL_MESSAGES.OUTPUT_INVALID, code: 'OUTPUT_INVALID' };
  }

  if (aiResponse.is_valid_architecture_request && graphAligned) {
    logCatalogPostGenerateAlignment({
      step4Mentions: getStep4LockedCanonicalStack(parsedJson),
      workflowToolLabels: getWorkflowToolNodeLabels(graphAligned),
    });
  }

  const fallbackTitle =
    inputText.slice(0, 60).trim() + (inputText.length > 60 ? '…' : '');
  const generatedTitle =
    aiResponse.is_valid_architecture_request && aiResponse.blueprint_title?.trim()
      ? aiResponse.blueprint_title.trim()
      : null;

  const workflow_json =
    aiResponse.is_valid_architecture_request && graphAligned
      ? zeroWorkflowNodePositions(repairWorkflowGraph(graphAligned))
      : { nodes: [], edges: [] };

  // Derive `requires_database` from the canonical_stack deterministically —
  // true iff at least one tool carries a `schema-sql`/`schema-nosql`/
  // `schema-custom` capability tag. Drives the canvas DB node visibility
  // for the Database Schema Generation feature. Server-derived (not LLM-
  // asserted) so it can never disagree with the actual stack.
  const requires_database =
    aiResponse.is_valid_architecture_request &&
    hasAnyDatabaseSchemaCapability(run.canonicalStack);

  const blueprintCandidate = {
    id: crypto.randomUUID(),
    session_id: userId,
    title: generatedTitle ?? fallbackTitle,
    input_text: inputText,
    comfort_level: comfortLevel,
    primary_goal: primaryGoal,
    text_result: aiResponse.breakdown_markdown ?? aiResponse.rejection_message ?? '',
    hero_metrics: aiResponse.is_valid_architecture_request ? aiResponse.hero_metrics : null,
    architect_advisory: aiResponse.is_valid_architecture_request
      ? (() => {
          const a = aiResponse.architect_advisory;
          if (a == null) return null;
          const t = a.trim();
          return t.length > 0 ? t : null;
        })()
      : null,
    workflow_json,
    is_starred: false,
    is_valid: aiResponse.is_valid_architecture_request,
    rejection_message: aiResponse.rejection_message ?? null,
    requires_database,
    // Freeze the resolved stack on the row so downstream features
    // (DB schema gen, future stack-aware features) can look it up by
    // blueprint id without re-walking workflow_json tool labels.
    canonical_stack: run.canonicalStack,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const blueprintFinal = blueprintSchema.safeParse(blueprintCandidate);
  if (!blueprintFinal.success) {
    console.warn('[/api/generate] blueprintSchema:', blueprintFinal.error.format());
    return { error: GUARDRAIL_MESSAGES.OUTPUT_INVALID, code: 'OUTPUT_INVALID' };
  }

  // Persist to Supabase scoped to the signed-in Clerk user.
  // Only valid blueprints (with a real workflow + breakdown) are stored — rejection responses
  // are returned to the client but not saved, so the sidebar stays clean.
  const bp = blueprintFinal.data;
  let responsePayload: typeof bp = bp;

  if (bp.is_valid) {
    try {
      const supabase = getServiceSupabase();

      // Build the snapshot that goes INTO the versions array. The same
      // object is also mirrored to the top-level row columns so list
      // queries don't have to traverse JSONB.
      const versionSnapshot = {
        id: bp.id, // first version reuses the blueprint id for traceability; subsequent versions get a fresh uuid below
        name: null as string | null,
        created_at: bp.created_at,
        input_text: bp.input_text,
        text_result: bp.text_result,
        hero_metrics: bp.hero_metrics ?? null,
        architect_advisory: bp.architect_advisory ?? null,
        workflow_json: bp.workflow_json,
        requires_database: bp.requires_database ?? false,
        canonical_stack: bp.canonical_stack ?? [],
        // A fresh version owns a fresh schema cache — the workflow changed,
        // so the prior version's cached schemas don't apply.
        database_schema_cache: null,
        // Same rule for the n8n scaffold cache: the primary nodes may
        // exist in this version but their context (subtext, surrounding
        // workflow) has changed, so previously-generated n8n JSON would
        // be stale. Populated lazily by `/api/n8n-scaffold` on first click.
        n8n_workflows_cache: null,
        is_valid: bp.is_valid,
        rejection_message: bp.rejection_message ?? null,
      };

      if (regenerateBlueprintId) {
        // ─── REGENERATE: append a new version with optimistic concurrency ───
        //
        // Audit § 1.3 — the prior implementation was a non-atomic
        // read-modify-write that lost versions under concurrent
        // regenerates (double-click "Edit & Regenerate", two tabs).
        // `regenerateBlueprintWithCAS` now retries on contention by
        // filtering UPDATE on the previously-read `updated_at` —
        // Supabase's BEFORE-UPDATE trigger bumps that timestamp on every
        // write, so a racing transaction makes our filter not match and
        // we re-read + re-apply with the now-longer versions array.
        //
        // Ownership is enforced via the eq('user_id') filter inside the
        // selectParent callback — we never trust a client-supplied id
        // without scoping the read first.

        // Per-Version Caches feature (docs/Feature-Specification-Per-Version-Caches.md):
        // capture the OUTGOING current version's id + ALL FOUR feature
        // caches (AI Prompts + ADR + DB Schema + n8n Scaffolds) during
        // selectParent so the post-CAS archive step can move them into
        // `version_caches`. We use closure vars rather than extending
        // the generic CAS helper's types — localizes the new logic to
        // this route. Each retry re-captures (the read is repeated on
        // race-loss), so by the time `ok` is returned these hold the
        // final-attempt's snapshot.
        let archivedVersionId: string | null = null;
        let archivedAiCache: unknown = null;
        let archivedAdrCache: unknown = null;
        let archivedDbSchemaCache: unknown = null;
        let archivedN8nCache: unknown = null;

        const outcome = await regenerateBlueprintWithCAS({
          // Audit § 3.x — bound the JSONB row size. Oldest versions are
          // pruned when the append would exceed the cap. Power users
          // editing the same blueprint dozens of times no longer grow
          // the row past the GIN-index sweet spot.
          maxVersions: MAX_BLUEPRINT_VERSIONS,
          deps: {
            selectParent: async () => {
              const { data, error } = await supabase
                .from('blueprints')
                // Per-Version Caches: also pull the four feature caches
                // (AI Prompts, ADR, DB Schema, n8n Scaffolds) plus
                // `current_version_index` to resolve the OUTGOING
                // version's id from the versions array. The CAS update
                // below clears these top-level columns atomically with
                // the new-version append; the post-CAS archive step
                // then UPSERTs the captured values into `version_caches`
                // keyed by the outgoing id.
                .select(
                  'id, user_id, title, versions, current_version_index, updated_at, ai_prompt_pack_cache, architecture_decisions_cache, database_schema_cache, n8n_workflows_cache',
                )
                .eq('id', regenerateBlueprintId)
                .eq('user_id', userId)
                .maybeSingle();
              if (error) return { ok: false, error };
              if (!data) return { ok: true, parent: null };

              // Resolve the OUTGOING current version's id from versions[].
              // Each CAS retry re-reads, so the closure vars always hold
              // the final-successful-attempt's snapshot.
              const versionsArr = Array.isArray(data.versions)
                ? (data.versions as Array<{ id?: unknown }>)
                : [];
              const oldCurrentIndex =
                typeof data.current_version_index === 'number'
                  ? data.current_version_index
                  : versionsArr.length - 1;
              const oldCurrent = versionsArr[oldCurrentIndex];
              archivedVersionId =
                typeof oldCurrent?.id === 'string' ? oldCurrent.id : null;
              archivedAiCache = data.ai_prompt_pack_cache;
              archivedAdrCache = data.architecture_decisions_cache;
              archivedDbSchemaCache = data.database_schema_cache;
              archivedN8nCache = data.n8n_workflows_cache;

              return {
                ok: true,
                parent: {
                  updated_at: data.updated_at as string,
                  versions: Array.isArray(data.versions) ? (data.versions as unknown[]) : null,
                },
              };
            },
            buildNewVersion: () => ({
              ...versionSnapshot,
              // A new version always gets a NEW id — the bp.id is
              // consumed as the parent row id when the parent is
              // fresh, but here the parent already exists.
              id: crypto.randomUUID(),
            }),
            applyUpdate: async ({ predicateUpdatedAt, nextVersions, nextIndex }) => {
              const { data, error } = await supabase
                .from('blueprints')
                .update({
                  input_text: bp.input_text,
                  text_result: bp.text_result,
                  hero_metrics: bp.hero_metrics ?? null,
                  architect_advisory: bp.architect_advisory ?? null,
                  workflow_json: bp.workflow_json,
                  is_valid: bp.is_valid,
                  rejection_message: bp.rejection_message ?? null,
                  requires_database: bp.requires_database ?? false,
                  canonical_stack: bp.canonical_stack ?? [],
                  // Clear top-level schema cache — the new workflow needs a
                  // fresh schema. Per-version caches survive in the array.
                  database_schema_cache: null,
                  // Same reasoning for n8n scaffolds: clear the top-level cache
                  // so clicking a primary on the regenerated workflow refires
                  // the AI call against the NEW context. Per-version archive
                  // keeps the prior version's scaffolds for promote/preview.
                  n8n_workflows_cache: null,
                  // Per-Version Caches: clear the AI Prompts + ADR caches
                  // ATOMICALLY with the version append. The values being
                  // wiped here belong to the OUTGOING current version —
                  // they get archived into `version_caches` by the
                  // post-CAS step below. Atomicity matters: if we left
                  // them populated until after the CAS, a racing read of
                  // the new current version could surface prompts for
                  // the OLD stack (the canonical_stack just changed in
                  // the same UPDATE). Wiping them here makes that race
                  // impossible.
                  ai_prompt_pack_cache: null,
                  architecture_decisions_cache: null,
                  versions: nextVersions,
                  current_version_index: nextIndex,
                  // NOTE: the value we send for `updated_at` is overwritten
                  // by the `update_blueprints_updated_at` BEFORE UPDATE
                  // trigger — Postgres always writes NOW(). We still send
                  // bp.updated_at for completeness but the on-row value
                  // comes from the trigger.
                  updated_at: bp.updated_at,
                })
                .eq('id', regenerateBlueprintId)
                .eq('user_id', userId)
                // Optimistic-concurrency guard. Either matches the row
                // we read or returns 0 affected rows (race lost).
                .eq('updated_at', predicateUpdatedAt)
                .select('id');
              if (error) return { ok: false, error };
              return { ok: true, affected: Array.isArray(data) ? data.length : 0 };
            },
          },
        });

        switch (outcome.kind) {
          case 'ok':
            if (outcome.attempts > 1) {
              console.warn(
                `[/api/generate] regenerate succeeded after ${outcome.attempts} attempts (lost ${outcome.attempts - 1} race(s))`,
              );
            }
            if (outcome.prunedCount > 0) {
              // Power user has been iterating heavily; oldest versions
              // dropped to keep the row bounded (audit § 3.x).
              console.warn(
                `[/api/generate] regenerate pruned ${outcome.prunedCount} oldest version(s) at cap=${MAX_BLUEPRINT_VERSIONS}`,
              );
            }

            // Per-Version Caches — archive the OUTGOING current
            // version's four feature caches (AI Prompts, ADR, DB
            // Schema, n8n Scaffolds) into `version_caches`. The CAS
            // update above ALREADY cleared the top-level cache columns
            // atomically with the new-version append, so the row is
            // consistent regardless of what happens here. This step is
            // best-effort archival: a failure means the past version
            // simply won't show cached content later — the friendly
            // empty-state UX covers that case. We log loudly to Sentry
            // so a sustained failure is visible without breaking the
            // user's regeneration. Skipped when there's nothing to
            // archive (first regenerate after the feature ships, or
            // a blueprint with no caches populated yet).
            const hasAnyCacheToArchive =
              archivedAiCache != null ||
              archivedAdrCache != null ||
              archivedDbSchemaCache != null ||
              archivedN8nCache != null;
            if (archivedVersionId && hasAnyCacheToArchive) {
              const { error: archiveError } = await supabase
                .from('version_caches')
                .upsert({
                  blueprint_id: regenerateBlueprintId,
                  version_id: archivedVersionId,
                  ai_prompt_pack_cache: archivedAiCache,
                  architecture_decisions_cache: archivedAdrCache,
                  database_schema_cache: archivedDbSchemaCache,
                  n8n_workflows_cache: archivedN8nCache,
                });
              if (archiveError) {
                console.error(
                  '[/api/generate] failed to archive caches to version_caches (regenerate still succeeded):',
                  archiveError,
                );
                Sentry.captureException(archiveError, {
                  level: 'warning',
                  tags: {
                    route: 'generate',
                    phase: 'version-caches-archive',
                    code: 'ARCHIVE_FAILED',
                  },
                  extra: {
                    blueprintId: regenerateBlueprintId,
                    versionId: archivedVersionId,
                    hadAiCache: archivedAiCache != null,
                    hadAdrCache: archivedAdrCache != null,
                    hadDbSchemaCache: archivedDbSchemaCache != null,
                    hadN8nCache: archivedN8nCache != null,
                  },
                });
              } else {
                Sentry.addBreadcrumb({
                  category: 'generate',
                  level: 'info',
                  message: 'archived prior version caches',
                  data: {
                    blueprintId: regenerateBlueprintId,
                    versionId: archivedVersionId,
                    hadAiCache: archivedAiCache != null,
                    hadAdrCache: archivedAdrCache != null,
                    hadDbSchemaCache: archivedDbSchemaCache != null,
                    hadN8nCache: archivedN8nCache != null,
                  },
                });
              }
            }

            // Echo back the PARENT id so the client navigates to the same
            // sidebar entry (now showing the new current version).
            responsePayload = { ...bp, id: regenerateBlueprintId };
            break;
          case 'parent-missing':
            // Caller passed a blueprint id they don't own (or it was deleted
            // mid-flight). Fall back silently to the new-row path — at worst
            // the user sees a second sidebar entry, never a 500.
            console.warn('[/api/generate] regenerateBlueprintId not found; inserting as new row');
            break;
          case 'select-error':
            console.error('[/api/generate] parent select failed:', outcome.error);
            break;
          case 'update-error':
            console.error('[/api/generate] regenerate update failed:', outcome.error);
            break;
          case 'race-exhausted':
            // Sustained contention — three concurrent regenerates all losing.
            // Loud Sentry signal so we notice a load pattern (or a bug in
            // our own retry loop). User sees a duplicate sidebar entry
            // instead of silent data loss — that's the deliberate tradeoff.
            console.error(
              `[/api/generate] regenerate race exhausted after ${outcome.attempts} attempts; inserting as new row`,
            );
            Sentry.captureMessage('[/api/generate] regenerate race exhausted', {
              level: 'error',
              tags: { code: 'REGENERATE_RACE_EXHAUSTED' },
              extra: { blueprintId: regenerateBlueprintId, attempts: outcome.attempts },
            });
            break;
        }
      }

      // Fall through to insert when: not a regenerate, OR regenerate target
      // wasn't found. `regenerateBlueprintId && parent` is the only path
      // that already persisted above.
      const didRegenerate =
        regenerateBlueprintId && responsePayload.id === regenerateBlueprintId;
      if (!didRegenerate) {
        const { error: insertError } = await supabase.from('blueprints').insert({
          id: bp.id,
          user_id: userId,
          title: bp.title,
          input_text: bp.input_text,
          comfort_level: bp.comfort_level,
          primary_goal: bp.primary_goal,
          text_result: bp.text_result,
          hero_metrics: bp.hero_metrics ?? null,
          architect_advisory: bp.architect_advisory ?? null,
          workflow_json: bp.workflow_json,
          is_starred: bp.is_starred,
          is_valid: bp.is_valid,
          rejection_message: bp.rejection_message ?? null,
          requires_database: bp.requires_database ?? false,
          canonical_stack: bp.canonical_stack ?? [],
          // Both per-feature L2 caches start null on a brand-new blueprint;
          // they populate lazily on first user interaction with the
          // respective modal.
          database_schema_cache: null,
          n8n_workflows_cache: null,
          // Every brand-new blueprint starts with a versions array of length 1.
          // The current row IS version 0 by definition.
          versions: [versionSnapshot],
          current_version_index: 0,
          created_at: bp.created_at,
          updated_at: bp.updated_at,
        });
        if (insertError) {
          console.error('[/api/generate] supabase insert failed:', insertError);
          // Phase 8.4 — the user got a successful AI response but we
          // failed to persist it. They'll see the blueprint render
          // once, then it's gone after a reload. Loud signal.
          Sentry.captureException(insertError, {
            tags: { route: 'generate', phase: 'supabase-insert' },
            extra: { blueprintId: bp.id },
          });
        }
      }
    } catch (dbErr) {
      console.error('[/api/generate] supabase unreachable:', dbErr);
      Sentry.captureException(dbErr, {
        tags: { route: 'generate', phase: 'supabase-unreachable' },
      });
    }
  }

  // Phase 8.4 — success breadcrumb. Pipeline duration goes into the
  // breadcrumb so a downstream "this generation also looked slow"
  // report has the timing right alongside.
  Sentry.addBreadcrumb({
    category: 'blueprint.mutation',
    level: 'info',
    message: regenerateBlueprintId ? 'blueprint regenerated' : 'blueprint generated',
    data: {
      blueprintId: responsePayload.id,
      pipelineMs,
      regenerate: Boolean(regenerateBlueprintId),
    },
  });

  return responsePayload;
}

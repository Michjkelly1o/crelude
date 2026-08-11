/**
 * Public entry point for the AI provider abstraction.
 *
 * Call sites use `generateStructured()` for every LLM round-trip — that's
 * the only function they should import from this directory. Provider
 * selection (OpenAI / DeepSeek / Anthropic), model selection, retry
 * budget, and JSON-shape repair are all handled here.
 *
 * Env routing — see docs/Codebase-Audit-2026-06.md § 2.7 for the full
 * config matrix. Defaults preserve pre-abstraction OpenAI behavior so
 * nothing breaks when env vars are absent.
 */

import { AnthropicProvider } from './providers/anthropic';
import { DeepSeekProvider } from './providers/deepseek';
import { OpenAIProvider } from './providers/openai';
import type { AIProvider, AIProviderId } from './provider';
import { buildRepairMessage, buildTruncationRepairMessage, bumpMaxTokensForTruncationRetry } from './prompt-utils';
import type {
  AICallSiteId,
  AIJsonSchema,
  AIMessage,
  AIReasoningEffort,
  AIStructuredRequest,
  AITokenUsage,
} from './types';
import { ALL_AI_CALL_SITES } from './types';
import { accumulateUsage, logAIUsage } from './usage-log';

// DeepSeek is the default provider — the app is shipped against DeepSeek
// today, the env.example documents DeepSeek-shaped variables, and a fresh
// clone with just `DEEPSEEK_API_KEY` set boots and generates without ANY
// other env var.
const DEFAULT_PROVIDER: AIProviderId = 'deepseek';

// Default model when only the global default is consulted. Flash is
// chosen over Pro for UX consistency: a "simple blueprint takes 2 min
// while complex takes 4" experience violates the user's stated goal of
// general, predictable loading. Flash keeps every call site under ~15s.
// Users who want Step B's narrative on the reasoning model can set
// `AI_PROVIDER_PIPELINE_STEP_B=deepseek-v4-pro` explicitly — that
// override beats this default at any call site.
// `deepseek-v4-flash` is the codebase's intended model name. On
// DeepSeek's API this routes through their reasoner stack — slower
// per-call (~10-30s) but produces the strict JSON shape this
// pipeline's Zod schemas require. Switching to `deepseek-chat` is
// faster but its `json_object` mode loosely interprets schemas and
// the pipeline's Step A starts returning empty/mis-named fields. The
// retry compensator (2 retries per step) absorbs the per-call latency.
const DEFAULT_MODEL = 'deepseek-v4-flash';

/**
 * Per-call-site model requirements, in code.
 *
 * These are the model a call site should use REGARDLESS of the global
 * `AI_MODEL` default — the app has a real per-feature quality need. The base
 * for every OTHER call site stays whatever `AI_MODEL` (or `DEFAULT_MODEL`)
 * resolves to (gpt-4o-mini in this deployment).
 *
 * Only the MODEL id lives here — the PROVIDER is still taken from `AI_PROVIDER`
 * (openai here), so these ids must be valid for that provider.
 *
 * Precedence (see `resolveProviderRouting`): an explicit
 * `AI_PROVIDER_<CALLSITE>` env override still beats this map; this map beats
 * the global `AI_MODEL`; `AI_MODEL` beats `DEFAULT_MODEL`.
 *
 * Why n8n + ai-prompts: they are the two hardest generations — n8n emits a
 * large strict JSON workflow, ai-prompts a long sequenced build plan — and
 * gpt-4o-mini fails them noticeably more often. gpt-4.1-mini is a big step up
 * at exactly those things (valid JSON, following a strict format) while staying
 * a FAST, non-reasoning model, so latency + cost barely change.
 *
 * ── To switch these to gpt-5-mini (stronger, but a REASONING model) ──
 *   1. Change the three ids below to 'gpt-5-mini'.
 *   2. In BOTH app/api/n8n-scaffold/route.ts and app/api/ai-prompts/route.ts,
 *      raise `perCallTimeoutMs` 70_000 → 90_000 and drop `maxRetries` 3 → 2
 *      (reasoning is slower per call; 3 attempts × 90s = 270s keeps each route
 *      under its 300s maxDuration).
 *   That's the whole switch — no env or key changes (both are OpenAI models).
 *   To flip just ONE call site without editing code, set the env override
 *   e.g. AI_PROVIDER_AI_PROMPT_PACK=openai/gpt-5-mini (it wins over this map).
 */
const PER_CALL_SITE_DEFAULT_MODEL: Partial<Record<AICallSiteId, string>> = {
  n8n_parent: 'gpt-4.1-mini',
  n8n_sub_workflow: 'gpt-4.1-mini',
  ai_prompt_pack: 'gpt-4.1-mini',
};

export type AIValidatorOk<T> = { ok: true; value: T };
export type AIValidatorErr = { ok: false; errorSummary: string };
export type AIValidatorResult<T> = AIValidatorOk<T> | AIValidatorErr;

/**
 * Validator function. Returns `{ ok: true, value }` on success. Returning
 * `{ ok: false, errorSummary }` triggers a repair retry (up to the
 * provider's `defaultRetries` budget, or the caller's `maxRetries`).
 *
 * If absent, the abstraction does no retries: it parses JSON and returns
 * the raw object as `unknown`. Call sites that need their own validation
 * shape (e.g. Step A's `parseAndNormalizeStepA`) pass a validator.
 */
export type AIValidator<T> = (raw: unknown) => AIValidatorResult<T>;

export type GenerateStructuredInput<T> = {
  callSite: AICallSiteId;
  messages: AIMessage[];
  jsonSchema: AIJsonSchema;
  temperature: number;
  maxTokens: number;
  /** Optional validator. Absent = no retries, returns `parsed: unknown`. */
  validate?: AIValidator<T>;
  /** Override the provider's defaultRetries. Pass 0 to disable retries. */
  maxRetries?: number;
  /**
   * Optional cancellation signal forwarded to the provider's underlying
   * SDK call AND consulted between retries. If the signal aborts mid-call
   * the SDK closes the HTTP connection (no more paid tokens) and throws —
   * we re-throw as `AIAbortedError` so the pipeline can distinguish abort
   * from a real failure. See audit § 1.2.
   */
  signal?: AbortSignal;
  /**
   * Per-PROVIDER-CALL wall-clock budget (milliseconds). Combined with the
   * caller's `signal` via `AbortSignal.any` so whichever fires first
   * cancels the in-flight SDK request. A timeout abort is treated as a
   * retryable failure inside `generateStructured`'s retry budget — the
   * model didn't malform anything, it just took too long. See audit § 1.4.
   * Default `DEFAULT_PER_CALL_TIMEOUT_MS` (30 s).
   */
  perCallTimeoutMs?: number;
  /**
   * Dev-only request-level model override. Routes MUST guard behind a
   * `process.env.NODE_ENV === 'development'` check before forwarding —
   * production traffic should never reach this code path with a
   * client-supplied model. Used by the model-comparison dropdown in
   * PromptInput. See `AIStructuredRequest.modelOverride` for format.
   */
  modelOverride?: string;
  /**
   * Dev-only reasoning-effort override for OpenAI reasoning-class
   * models (gpt-5 family + o1/o3/o4). Ignored by non-reasoning models.
   * Routes MUST guard behind `NODE_ENV === 'development'` before
   * forwarding. When omitted, the provider sends nothing → OpenAI
   * defaults to `'medium'`. See `AIStructuredRequest.reasoningEffort`.
   */
  reasoningEffort?: AIReasoningEffort;
};

/**
 * Default per-call timeout. Picked so:
 *   - Step A (simple extractor at maxTokens=4096) finishes in ~5-15s on
 *     deepseek-v4-flash, comfortably under this.
 *   - Step B (long narrative, maxTokens=6000) sits at p99 ~20s.
 *   - Step C (structured graph, maxTokens=4096, low temp) p99 ~10s.
 * 30s is generous enough to avoid false-timeout retries on a hot path
 * but tight enough that 4 timeouts in a row never blow the route's 120s
 * envelope without the outer-retry guard noticing. Each pipeline step
 * can override to bias tighter / looser per its own latency profile.
 */
export const DEFAULT_PER_CALL_TIMEOUT_MS = 30_000;

export type GenerateStructuredResult<T> = {
  parsed: T;
  /** True when the final attempt's model stopped on max_tokens. */
  truncated: boolean;
  /** 1 = first try, 2+ = repair attempts were needed. */
  attempts: number;
  providerId: AIProviderId;
  modelId: string;
  /**
   * Aggregated token usage across all retry attempts for this logical
   * call. Mirrors what `logAIUsage` writes to the `usage_log` Supabase
   * table — exposed here so call sites (specifically the dev test
   * harness in `app/dev/test-harness`) can record per-route token
   * counts + computed cost without having to read from Supabase.
   *
   * `null` when the provider didn't surface usage (rare; DeepSeek-flash
   * occasionally omits it on error responses). Treat null as
   * "unknown", not "zero".
   */
  usage: AITokenUsage | null;
};

/**
 * Run a single structured generation. Picks the provider via env routing,
 * calls the model, parses JSON, runs the validator, and retries with a
 * repair message on failure.
 *
 * Throws `AIStructuredError` when retries are exhausted; the call site
 * catches and decides what to do (typically: log to Sentry + return 502).
 */
export async function generateStructured<T = unknown>(
  input: GenerateStructuredInput<T>,
): Promise<GenerateStructuredResult<T>> {
  // Dev-only request-level model override. When set, build a fresh
  // provider with the override modelId instead of the env-resolved one.
  // The override format mirrors `AI_PROVIDER_<CALL_SITE>` env vars:
  //   - `'gpt-5-mini'`            → env-resolved provider, this modelId
  //   - `'openai/gpt-5-mini'`     → both provider + modelId explicit
  // The provider CACHE keys by `${providerId}/${modelId}` so each picked
  // model reuses a warm SDK client across requests.
  const provider = input.modelOverride
    ? (() => {
        const { providerId: envProviderId } = resolveProviderRouting(
          input.callSite,
        );
        const trimmed = input.modelOverride!.trim();
        if (trimmed.includes('/')) {
          const [providerPart, ...modelParts] = trimmed.split('/');
          const modelPart = modelParts.join('/');
          if (providerPart && modelPart) {
            return getProviderCached(
              providerPart as AIProviderId,
              modelPart,
            );
          }
        }
        return getProviderCached(envProviderId, trimmed);
      })()
    : resolveProvider(input.callSite);
  const baseRequest: AIStructuredRequest = {
    callSite: input.callSite,
    messages: input.messages,
    jsonSchema: input.jsonSchema,
    temperature: input.temperature,
    maxTokens: input.maxTokens,
    signal: input.signal,
    // Forwarded as-is — the provider decides whether the model accepts
    // it. DeepSeek + Anthropic silently ignore (their providers don't
    // read this field); OpenAI passes through only for reasoning models.
    reasoningEffort: input.reasoningEffort,
  };
  const maxRetries = input.maxRetries ?? provider.capabilities.defaultRetries;
  const maxAttempts = 1 + Math.max(0, maxRetries);
  const validate = input.validate;

  let messages: AIMessage[] = baseRequest.messages;
  let lastText = '';
  let lastError = '';
  let truncated = false;
  // Token usage is summed across retries so the usage_log row reflects the
  // TOTAL cost of one logical generateStructured call, not just the final
  // (successful or failing) round-trip.
  let aggregatedUsage: AITokenUsage | null = null;

  const perCallTimeoutMs = input.perCallTimeoutMs ?? DEFAULT_PER_CALL_TIMEOUT_MS;

  // Audit § 1.5 — `currentMaxTokens` is the *effective* budget for the
  // NEXT provider call. Starts at the caller's maxTokens; the truncation
  // retry path bumps it 1.5× (capped at the provider's hard limit) so the
  // model has room to produce a complete shorter version instead of being
  // forced to truncate the same way again.
  let currentMaxTokens = input.maxTokens;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    // Bail before spending another round-trip if the caller already gave
    // up (e.g. SSE consumer closed the tab between attempts).
    if (input.signal?.aborted) {
      throw new AIAbortedError({ callSite: input.callSite, attempts: attempt - 1 });
    }
    // Per-attempt timeout signal — combined with the caller's signal so
    // whichever fires first cancels the SDK fetch. Re-created each
    // attempt so a slow first attempt's timeout doesn't impact the next.
    const timeoutController = new AbortController();
    const timeoutHandle = setTimeout(
      () => timeoutController.abort(new Error(`[ai] ${input.callSite} call timeout (${perCallTimeoutMs}ms)`)),
      perCallTimeoutMs,
    );
    const combinedSignal = combineAbortSignals(input.signal, timeoutController.signal);
    let response;
    try {
      response = await provider.callOnce({
        ...baseRequest,
        messages,
        maxTokens: currentMaxTokens,
        signal: combinedSignal,
      });
    } catch (err) {
      // Order matters here:
      //   1. User-cancellation (`input.signal.aborted`) wins — it's not
      //      a retryable failure, the consumer is gone; throw the
      //      sentinel `AIAbortedError` so the pipeline closes silently.
      //   2. Per-call timeout (we aborted, user didn't) is RETRYABLE
      //      within the existing budget — the model didn't malform
      //      anything, it just took too long. Set lastError + continue.
      //   3. Other SDK errors (rate limit, 5xx, network) — re-throw as
      //      before.
      if (input.signal?.aborted) {
        throw new AIAbortedError({ callSite: input.callSite, attempts: attempt });
      }
      const isTimeout = timeoutController.signal.aborted;
      if (isTimeout || isAbortLikeError(err)) {
        lastError = `Call timed out after ${perCallTimeoutMs}ms`;
        console.warn(
          `[ai] ${input.callSite} attempt ${attempt}/${maxAttempts} timed out at ${perCallTimeoutMs}ms (provider=${provider.id}, model=${provider.modelId})`,
        );
        // Skip the response-handling block; the for-loop's `attempt++`
        // advances to the next try (or exits to the exhausted-throw
        // below). Token usage stays accumulated from prior attempts.
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timeoutHandle);
    }
    lastText = response.text;
    truncated = response.truncated;
    aggregatedUsage = accumulateUsage(aggregatedUsage, response.usage);

    // No validator → first response wins (caller does its own parsing).
    if (!validate) {
      const parsed = safeJsonParse(response.text);
      if (parsed.ok) {
        logAIUsage({
          callSite: input.callSite,
          providerId: provider.id,
          modelId: provider.modelId,
          attempts: attempt,
          truncated,
          usage: aggregatedUsage,
          status: 'success',
        });
        return {
          parsed: parsed.value as T,
          truncated,
          attempts: attempt,
          providerId: provider.id,
          modelId: provider.modelId,
          usage: aggregatedUsage,
        };
      }
      logAIUsage({
        callSite: input.callSite,
        providerId: provider.id,
        modelId: provider.modelId,
        attempts: attempt,
        truncated,
        usage: aggregatedUsage,
        status: 'error',
        errorSummary: `invalid_json:${parsed.error}`,
      });
      throw new AIStructuredError(
        `[ai] ${input.callSite} produced invalid JSON: ${parsed.error}`,
        {
          callSite: input.callSite,
          providerId: provider.id,
          modelId: provider.modelId,
          attempts: attempt,
          lastText,
          lastError: parsed.error,
        },
      );
    }

    // Validator path: parse → validate → retry on either failure.
    const parsed = safeJsonParse(response.text);
    if (!parsed.ok) {
      lastError = `Invalid JSON: ${parsed.error}`;
    } else {
      const result = validate(parsed.value);
      if (result.ok) {
        logAIUsage({
          callSite: input.callSite,
          providerId: provider.id,
          modelId: provider.modelId,
          attempts: attempt,
          truncated,
          usage: aggregatedUsage,
          status: 'success',
        });
        return {
          parsed: result.value,
          truncated,
          attempts: attempt,
          providerId: provider.id,
          modelId: provider.modelId,
          usage: aggregatedUsage,
        };
      }
      lastError = result.errorSummary;
    }

    if (attempt < maxAttempts) {
      // Audit § 1.5 — distinguish truncation from validation failure.
      // Echoing a truncated JSON blob back as the previous assistant turn
      // is uninformative (the model already saw what it produced) AND
      // biases it toward producing the same too-long output again, which
      // burns the entire retry budget. Instead: skip the echo, bump the
      // token budget, and send a directive message about truncation.
      if (truncated) {
        const bumped = bumpMaxTokensForTruncationRetry({
          currentMaxTokens,
          hardLimit: provider.capabilities.maxTokensHardLimit,
        });
        console.warn(
          `[ai] ${input.callSite} attempt ${attempt}/${maxAttempts} TRUNCATED at maxTokens=${currentMaxTokens} (provider=${provider.id}, model=${provider.modelId}); bumping to ${bumped} for retry`,
        );
        messages = [
          ...baseRequest.messages,
          buildTruncationRepairMessage({
            previousMaxTokens: currentMaxTokens,
            newMaxTokens: bumped,
          }),
        ];
        currentMaxTokens = bumped;
      } else {
        console.warn(
          `[ai] ${input.callSite} attempt ${attempt}/${maxAttempts} failed (provider=${provider.id}, model=${provider.modelId}): ${truncate(lastError, 240)}`,
        );
        // Validation failure path: echo the bad response + repair message
        // into the next turn so the model has the exact failure context,
        // not just "try again".
        messages = [
          ...baseRequest.messages,
          { role: 'assistant', content: lastText },
          buildRepairMessage(lastText, lastError),
        ];
      }
    }
  }

  logAIUsage({
    callSite: input.callSite,
    providerId: provider.id,
    modelId: provider.modelId,
    attempts: maxAttempts,
    truncated,
    usage: aggregatedUsage,
    status: 'error',
    errorSummary: `exhausted_retries:${lastError}`,
  });
  throw new AIStructuredError(
    `[ai] ${input.callSite} exhausted ${maxAttempts} attempts (provider=${provider.id}, model=${provider.modelId}): ${truncate(lastError, 240)}`,
    {
      callSite: input.callSite,
      providerId: provider.id,
      modelId: provider.modelId,
      attempts: maxAttempts,
      lastText,
      lastError,
    },
  );
}

/**
 * Thrown by `generateStructured` when the caller-provided `signal` aborts
 * mid-call or between attempts. Distinguished from `AIStructuredError` so
 * the pipeline can short-circuit silently (no error event to the client —
 * the client is the one who left) instead of treating it as a validation
 * failure that triggers an outer retry. See audit § 1.2.
 */
export class AIAbortedError extends Error {
  public readonly callSite: AICallSiteId;
  public readonly attempts: number;
  constructor(ctx: { callSite: AICallSiteId; attempts: number }) {
    super(`[ai] ${ctx.callSite} aborted after ${ctx.attempts} attempt(s)`);
    this.name = 'AIAbortedError';
    this.callSite = ctx.callSite;
    this.attempts = ctx.attempts;
  }
}

/**
 * Combine multiple AbortSignals into one — fires when the first input
 * fires. Uses `AbortSignal.any` when available (Node 19.7+, all modern
 * browsers), falls back to manual event-wiring on older runtimes so the
 * abstraction stays portable.
 *
 * Audit § 1.4 — the per-call timeout signal needs to compose with the
 * caller's user-cancellation signal (audit § 1.2). One combined signal
 * goes to the SDK; whichever upstream aborts first wins.
 */
export function combineAbortSignals(
  ...signals: (AbortSignal | undefined)[]
): AbortSignal | undefined {
  const live = signals.filter((s): s is AbortSignal => s instanceof AbortSignal);
  if (live.length === 0) return undefined;
  if (live.length === 1) return live[0];
  if (typeof (AbortSignal as { any?: unknown }).any === 'function') {
    return AbortSignal.any(live);
  }
  // Audit § 3.1 — manual fallback for runtimes without `AbortSignal.any`
  // (Node <19.7). The original implementation registered `addEventListener`
  // closures on each source signal but never removed them. On a long-
  // lived process making thousands of `generateStructured` calls this
  // accumulates closure captures of the combined controller. We now
  // (a) keep handles to every registered listener, and (b) detach them
  // all the moment the combined signal aborts (or one source aborts).
  // No more retained references after first abort.
  const ctrl = new AbortController();
  const detachers: Array<() => void> = [];
  const cleanup = () => {
    for (const off of detachers) off();
    detachers.length = 0;
  };

  for (const sig of live) {
    if (sig.aborted) {
      ctrl.abort(sig.reason);
      cleanup();
      return ctrl.signal;
    }
    const onAbort = () => {
      ctrl.abort(sig.reason);
      cleanup();
    };
    sig.addEventListener('abort', onAbort, { once: true });
    detachers.push(() => sig.removeEventListener('abort', onAbort));
  }
  // Belt-and-suspenders: if the consumer aborts the combined signal
  // directly (rare but possible), detach our listeners too.
  ctrl.signal.addEventListener('abort', cleanup, { once: true });
  return ctrl.signal;
}

/**
 * Match the various shapes provider SDKs use to signal an aborted fetch.
 * The OpenAI / DeepSeek SDKs forward the underlying `DOMException` with
 * `name === 'AbortError'`; Anthropic's SDK wraps it but preserves `name`.
 * Newer Node also surfaces `ABORT_ERR`-coded errors. Defensive across
 * shapes so a future SDK bump doesn't silently regress us.
 */
export function isAbortLikeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: unknown; code?: unknown; message?: unknown };
  if (typeof e.name === 'string' && e.name === 'AbortError') return true;
  if (typeof e.code === 'string' && (e.code === 'ABORT_ERR' || e.code === 'ERR_ABORTED')) return true;
  if (typeof e.message === 'string' && /aborted|abort signal|abortcontroller/i.test(e.message)) return true;
  return false;
}

/**
 * Thrown by `generateStructured` after the retry budget is spent OR when
 * JSON parsing fails with no validator. Carries enough context for Sentry
 * + the 502 response without leaking the user's prompt body.
 */
export class AIStructuredError extends Error {
  public readonly callSite: AICallSiteId;
  public readonly providerId: AIProviderId;
  public readonly modelId: string;
  public readonly attempts: number;
  public readonly lastText: string;
  public readonly lastError: string;

  constructor(
    message: string,
    ctx: {
      callSite: AICallSiteId;
      providerId: AIProviderId;
      modelId: string;
      attempts: number;
      lastText: string;
      lastError: string;
    },
  ) {
    super(message);
    this.name = 'AIStructuredError';
    this.callSite = ctx.callSite;
    this.providerId = ctx.providerId;
    this.modelId = ctx.modelId;
    this.attempts = ctx.attempts;
    this.lastText = ctx.lastText;
    this.lastError = ctx.lastError;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Env-driven provider routing
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Resolve which provider+model handles a given call site.
 *
 * Accepted shapes for `AI_PROVIDER_<CALL_SITE>` (and the global
 * `AI_MODEL`):
 *  - `<provider>/<model>`  → both explicit. Example: `deepseek/deepseek-v4-pro`.
 *  - `<model>` (no slash)  → model only; provider is taken from
 *    `AI_PROVIDER` if set, otherwise `DEFAULT_PROVIDER` (= deepseek).
 *    Example: `deepseek-v4-pro` resolves to `deepseek/deepseek-v4-pro`
 *    on a fresh install.
 *  - unset                 → falls through to `AI_PROVIDER` / `AI_MODEL`,
 *    and finally to `DEFAULT_PROVIDER` + `DEFAULT_MODEL`.
 *
 * The "model only" shape is intentional — it forgives the most common
 * env mistake (users pasting the model id from the docs without the
 * `deepseek/` prefix) so a fresh setup just works instead of silently
 * routing to OpenAI and failing with "OPENAI_API_KEY missing".
 *
 * Internal helper. Shares logic with `checkProviderConfig` via
 * `resolveProviderRouting`.
 */
type ProviderRouting = { providerId: AIProviderId; modelId: string };

/**
 * Read an env var with whitespace + empty-string normalization (audit § 3.x).
 *
 * `process.env.X = ""` is the surprise case that bit the prior version:
 * a stray `AI_PROVIDER=` in a `.env` file makes `process.env.AI_PROVIDER`
 * the empty string, NOT `undefined`. JS's `??` only short-circuits on
 * null/undefined, so the empty string flowed through as a "set" value
 * and downstream code tried to look up a provider with id `''`. The
 * helper below trims and treats empty as missing, so `??` sees the
 * expected fallback path.
 */
function envOrUndefined(name: string): string | undefined {
  const v = process.env[name];
  if (v == null) return undefined;
  const trimmed = v.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function resolveProviderRouting(callSite: AICallSiteId): ProviderRouting {
  const globalProvider = (envOrUndefined('AI_PROVIDER') as AIProviderId | undefined) ?? DEFAULT_PROVIDER;
  // Model-id precedence (provider resolved above):
  //   1. AI_PROVIDER_<CALLSITE> env override  → wins (handled below)
  //   2. PER_CALL_SITE_DEFAULT_MODEL[callSite] → app requirement, in code
  //   3. AI_MODEL global env                   → the base default
  //   4. DEFAULT_MODEL                          → last-resort
  // The per-call-site CODE requirement now beats the global `AI_MODEL` so a
  // blanket `AI_MODEL=gpt-4o-mini` does NOT silently downgrade features that
  // need a stronger model (n8n, ai-prompts). An operator who really wants to
  // force one call site still can, via `AI_PROVIDER_<CALLSITE>`.
  const globalModel =
    PER_CALL_SITE_DEFAULT_MODEL[callSite] ?? envOrUndefined('AI_MODEL') ?? DEFAULT_MODEL;

  const overrideKey = `AI_PROVIDER_${callSite.toUpperCase()}`;
  const override = process.env[overrideKey]?.trim();

  if (!override) {
    return { providerId: globalProvider, modelId: globalModel };
  }
  if (override.includes('/')) {
    const [providerId, ...modelParts] = override.split('/');
    const modelId = modelParts.join('/'); // model ids may contain slashes (rare)
    if (providerId && modelId) {
      return { providerId: providerId as AIProviderId, modelId };
    }
    console.warn(
      `[ai] ${overrideKey}="${override}" has an empty provider or model — ignored`,
    );
    return { providerId: globalProvider, modelId: globalModel };
  }
  // No slash → treat the whole value as a model id with the default
  // provider. Forgives users who paste just the model name from docs.
  return { providerId: globalProvider, modelId: override };
}

function resolveProvider(callSite: AICallSiteId): AIProvider {
  const { providerId, modelId } = resolveProviderRouting(callSite);
  return getProviderCached(providerId, modelId);
}

/**
 * Cache provider+model combinations across calls so we don't re-instantiate
 * the OpenAI / Anthropic SDK client (and its keep-alive socket) per request.
 */
const providerCache = new Map<string, AIProvider>();

function getProviderCached(providerId: AIProviderId, modelId: string): AIProvider {
  const key = `${providerId}/${modelId}`;
  const cached = providerCache.get(key);
  if (cached) return cached;
  const fresh = buildProvider(providerId, modelId);
  providerCache.set(key, fresh);
  return fresh;
}

function buildProvider(providerId: AIProviderId, modelId: string): AIProvider {
  switch (providerId) {
    case 'openai':
      return new OpenAIProvider({ modelId });
    case 'deepseek':
      return new DeepSeekProvider({ modelId });
    case 'anthropic':
      return new AnthropicProvider({ modelId });
    default:
      throw new Error(
        `[ai] Unknown provider id "${providerId}". Expected one of: openai, deepseek, anthropic.`,
      );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Provider-aware preflight
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Maps each provider id to the env var that holds its API key. The route
 * preflight uses this to verify the user has set the right secret(s) for
 * whichever providers their call sites actually resolve to — replaces the
 * pre-abstraction hardcoded `OPENAI_API_KEY` check.
 */
const PROVIDER_KEY_ENV_VAR: Record<AIProviderId, string> = {
  openai: 'OPENAI_API_KEY',
  deepseek: 'DEEPSEEK_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
};

/**
 * Snapshot of which call sites resolved to which provider, and whether
 * every required API key is set. Consumed by `/api/generate` to fail
 * fast with an actionable error message instead of letting the request
 * progress until the SDK throws `401 Unauthorized`.
 */
export type ProviderConfigStatus = {
  ok: boolean;
  /** Set of env var names that are missing for at least one configured call site. */
  missingEnvVars: string[];
  /** Per-call-site routing so we can render a precise error. */
  callSites: Array<{
    callSite: AICallSiteId;
    providerId: AIProviderId;
    requiredEnvVar: string;
    envVarSet: boolean;
  }>;
};

/**
 * Audit every call site's resolved provider and report which API keys are
 * missing. Pure (reads `process.env` only) and idempotent — safe to call
 * on every request.
 *
 * Why per-call-site instead of "any provider has a key": a user can route
 * Step A to DeepSeek and Step B to OpenAI, in which case BOTH keys are
 * required and the route should reject if either is missing.
 */
export function checkProviderConfig(): ProviderConfigStatus {
  const callSites: ProviderConfigStatus['callSites'] = [];
  const missing = new Set<string>();
  for (const callSite of ALL_AI_CALL_SITES) {
    // Share routing logic with `resolveProvider` so the preflight cannot
    // disagree with the eventual call — we'd never want the route to
    // pass preflight then 401 from the SDK because the resolved
    // provider differs.
    const { providerId } = resolveProviderRouting(callSite);
    const requiredEnvVar = PROVIDER_KEY_ENV_VAR[providerId];
    const envVarSet = Boolean(process.env[requiredEnvVar]?.trim());
    if (!envVarSet) missing.add(requiredEnvVar);
    callSites.push({ callSite, providerId, requiredEnvVar, envVarSet });
  }
  return {
    ok: missing.size === 0,
    missingEnvVars: [...missing].sort(),
    callSites,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────────────────────────────────────

function safeJsonParse(
  text: string,
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (!text || text.trim().length === 0) {
    return { ok: false, error: 'Empty response from model.' };
  }
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

function truncate(s: string, n: number): string {
  return s.length <= n ? s : `${s.slice(0, n)}…`;
}

// Re-exports — call sites only import from `@/lib/ai` (this file).
export type { AICallSiteId, AIMessage, AIJsonSchema, AIReasoningEffort } from './types';
export type { AIProviderId } from './provider';

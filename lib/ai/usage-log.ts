/**
 * Fire-and-forget AI usage logging.
 *
 * Every `generateStructured()` call funnels through here. We write one row
 * per call (NOT per retry) to the Supabase `ai_usage_log` table. The row
 * carries everything needed to compute spend per-provider/model/day in a
 * straightforward SQL query — no client-side cost math required.
 *
 * Privacy: this module deliberately stores ZERO prompt/response content.
 * Only metadata (provider id, model id, attempt count, token counts,
 * status). Even when an error happens, only the `errorSummary` string —
 * which is the validator/parse error, not the user's prompt — is logged.
 *
 * Failure mode: if Supabase write fails (network, missing table, etc.)
 * we log a console warning and SWALLOW the error. Cost-tracking must
 * NEVER block a successful AI response from reaching the user.
 *
 * The table is created via `supabase_schema_ai_usage.sql`. Until that
 * migration is applied, every `logAIUsage` call no-ops with a console
 * warning — `generateStructured()` keeps working unchanged.
 */

import { getServiceSupabase } from '@/lib/supabase-server';

import type { AIProviderId } from './provider';
import type { AICallSiteId, AITokenUsage } from './types';

export type AIUsageLogInput = {
  /** Stable identifier of the call site (see lib/ai/types.ts). */
  callSite: AICallSiteId;
  providerId: AIProviderId;
  modelId: string;
  /** 1 = success on first try. >= 2 means the retry compensator ran. */
  attempts: number;
  /** Whether the final response stopped on max_tokens. */
  truncated: boolean;
  /** Aggregated token counts across retries (null if provider didn't report). */
  usage: AITokenUsage | null;
  /** `success` if validation passed; `error` otherwise. */
  status: 'success' | 'error';
  /** Short, non-PII error context (validator output or 'exhausted_retries'). */
  errorSummary?: string;
  /** Optional Clerk user id passed by the route handler. NOT required. */
  userId?: string | null;
};

/**
 * Sum two token-usage records safely. Used to aggregate retry attempts
 * before persisting one row per generateStructured call. Treats `null`
 * fields as 0; if both sides are null for a field, the result is null
 * (so we don't fabricate zeros).
 */
export function accumulateUsage(
  a: AITokenUsage | null,
  b: AITokenUsage | null,
): AITokenUsage | null {
  if (!a && !b) return null;
  const add = (x: number | null, y: number | null): number | null => {
    if (x == null && y == null) return null;
    return (x ?? 0) + (y ?? 0);
  };
  return {
    promptTokens: add(a?.promptTokens ?? null, b?.promptTokens ?? null),
    completionTokens: add(a?.completionTokens ?? null, b?.completionTokens ?? null),
    totalTokens: add(a?.totalTokens ?? null, b?.totalTokens ?? null),
  };
}

/**
 * Write a single usage row to Supabase. Fire-and-forget: the caller does
 * NOT await this promise (we attach a swallow-and-log .catch internally).
 */
export function logAIUsage(input: AIUsageLogInput): void {
  // Defer to next tick so the caller can return its response immediately;
  // a long-running cost-log insert must not delay the user's blueprint.
  queueMicrotask(() => {
    void writeUsageRow(input).catch((err) => {
      console.warn('[ai-usage-log] insert failed (continuing):', err?.message ?? err);
    });
  });
}

async function writeUsageRow(input: AIUsageLogInput): Promise<void> {
  const supabase = getServiceSupabase();
  const { error } = await supabase.from('ai_usage_log').insert({
    user_id: input.userId ?? null,
    call_site: input.callSite,
    provider_id: input.providerId,
    model_id: input.modelId,
    attempts: input.attempts,
    truncated: input.truncated,
    prompt_tokens: input.usage?.promptTokens ?? null,
    completion_tokens: input.usage?.completionTokens ?? null,
    total_tokens: input.usage?.totalTokens ?? null,
    status: input.status,
    error_summary: input.errorSummary?.slice(0, 1500) ?? null,
  });
  if (error) {
    // 42P01 = relation does not exist. Print a single helpful hint and stop
    // warning on the same shape — most other errors are transient and worth
    // surfacing every time.
    if (error.code === '42P01') {
      console.warn(
        '[ai-usage-log] table `ai_usage_log` not found. Apply supabase_schema_ai_usage.sql to enable spend tracking. Logging will silently no-op until then.',
      );
      return;
    }
    throw error;
  }
}

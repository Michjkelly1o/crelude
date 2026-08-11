/**
 * Shared per-user generation quota config.
 *
 * Both the `/api/generate` enforcement path AND the `/api/generation-quota`
 * read path call into these helpers so the limits stay in lockstep — change
 * an env var, both endpoints reflect it without a code redeploy.
 *
 * No external infra: the counter is the existing `blueprints` table.
 */

import { getServiceSupabase } from '@/lib/supabase-server';

export const DEFAULT_DAILY_QUOTA = 5;
export const DEFAULT_BURST_QUOTA = 3;
export const DEFAULT_BURST_WINDOW_MIN = 10;

export function getBypassUserIds(): Set<string> {
  return new Set(
    (process.env.RATE_LIMIT_BYPASS_USER_IDS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

export function getDailyQuota(): number {
  const raw = process.env.DAILY_GENERATION_QUOTA;
  if (!raw) return DEFAULT_DAILY_QUOTA;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_DAILY_QUOTA;
}

export function getBurstQuota(): number {
  const raw = process.env.BURST_GENERATION_QUOTA;
  if (!raw) return DEFAULT_BURST_QUOTA;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_BURST_QUOTA;
}

export function getBurstWindowMin(): number {
  const raw = process.env.BURST_WINDOW_MINUTES;
  if (!raw) return DEFAULT_BURST_WINDOW_MIN;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_BURST_WINDOW_MIN;
}

/** Count this user's generations within the rolling window starting `windowMs` ago. */
export async function countGenerationsSince(userId: string, windowMs: number): Promise<number | null> {
  const supabase = getServiceSupabase();
  const since = new Date(Date.now() - windowMs).toISOString();
  const { count, error } = await supabase
    .from('blueprints')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', since);
  if (error) {
    console.error('[generation-quota] count failed:', error);
    return null;
  }
  return count ?? 0;
}

/**
 * Pure policy that turns two count results + their limits into one of four
 * outcomes the route enforces. Extracted from `app/api/generate/route.ts` so
 * it can be unit-tested without mocking Clerk / Supabase / Next.js Request.
 *
 * Fail-open vs fail-closed (audit § 1.1):
 *   - **burst null** → ALLOW. The burst window is short (default 10 min) and
 *     the daily ceiling still applies on the next check, so the cost-runaway
 *     blast radius from a transient Supabase blip is bounded.
 *   - **daily null** → BLOCK with `check-failed`. A sustained Supabase
 *     outage with daily fail-open would mean unlimited paid LLM calls per
 *     signed-in user. The route returns 503 + `QUOTA_CHECK_FAILED` so the
 *     client sees "try again in a moment" instead of silently succeeding
 *     into a runaway bill.
 */
export type QuotaAction =
  | { kind: 'allow' }
  | { kind: 'burst-exceeded'; burstQuota: number; burstWindowMin: number }
  | { kind: 'daily-exceeded'; dailyQuota: number }
  | { kind: 'check-failed'; reason: 'daily-count-null' };

export function decideQuotaAction(input: {
  burstUsed: number | null;
  dailyUsed: number | null;
  burstQuota: number;
  dailyQuota: number;
  burstWindowMin: number;
}): QuotaAction {
  const { burstUsed, dailyUsed, burstQuota, dailyQuota, burstWindowMin } = input;

  // Burst window checked first so the user sees "wait a few minutes" rather
  // than "try tomorrow" when both would otherwise trigger.
  if (burstUsed !== null && burstUsed >= burstQuota) {
    return { kind: 'burst-exceeded', burstQuota, burstWindowMin };
  }

  // Daily fail-closed — see docstring above.
  if (dailyUsed === null) {
    return { kind: 'check-failed', reason: 'daily-count-null' };
  }
  if (dailyUsed >= dailyQuota) {
    return { kind: 'daily-exceeded', dailyQuota };
  }
  return { kind: 'allow' };
}

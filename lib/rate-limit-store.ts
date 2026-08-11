/**
 * Shared (cross-instance) rate-limit backend — Supabase Postgres.
 *
 * WHY Supabase (not a new service): the app already depends on Supabase and
 * already runs the main daily generation quota there, so this is the natural
 * home for a GLOBAL counter. The in-memory limiters in `ip-rate-limit.ts` +
 * `secondary-llm-quota.ts` count per Vercel FUNCTION INSTANCE; this points them
 * at one shared Postgres counter (`consume_rate_limit` RPC) so limits hold
 * across every instance.
 *
 * Setup: run `supabase/migration_rate_limits.sql` once (creates the table +
 * the atomic `consume_rate_limit` function).
 *
 * GRACEFUL DEGRADATION: `consumeRateLimit` THROWS on any failure (RPC missing
 * because the migration hasn't run yet, or a transient Supabase error). Callers
 * catch that and fall back to their in-memory per-instance logic — so the app
 * keeps working (it just reverts to today's behavior) and never blocks real
 * users. The per-user daily generation quota (also in Supabase) remains the
 * real cost cap regardless.
 */
import { getServiceSupabase } from '@/lib/supabase-server';

export type RateLimitOutcome = {
  allowed: boolean;
  /** Tokens left in the current window (0 when blocked). */
  remaining: number;
  /** Milliseconds until the window resets. */
  resetMs: number;
};

/**
 * Atomically consume one token for `key` within a fixed `windowSeconds`
 * window allowing `limit` requests. Backed by the `consume_rate_limit`
 * Postgres function (row-locked → race-safe across instances).
 *
 * Throws on RPC/Supabase failure — the caller is expected to fall back to
 * an in-memory limiter.
 */
export async function consumeRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitOutcome> {
  const supabase = getServiceSupabase();
  const { data, error } = await supabase.rpc('consume_rate_limit', {
    p_key: key,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) throw new Error(`consume_rate_limit RPC failed: ${error.message}`);

  // The function `returns table(...)`, so supabase-js yields an array of rows.
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('consume_rate_limit returned no row');

  const resetAtMs = row.reset_at
    ? new Date(row.reset_at).getTime()
    : Date.now() + windowSeconds * 1000;

  return {
    allowed: Boolean(row.allowed),
    remaining: Math.max(0, Number(row.remaining ?? 0)),
    resetMs: Math.max(0, resetAtMs - Date.now()),
  };
}

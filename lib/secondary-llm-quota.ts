/**
 * Per-user, per-route sliding-window quota for the SECONDARY LLM routes
 * (`/api/n8n-scaffold`, `/api/database-schema`, `/api/architecture-decisions`,
 * `/api/ai-prompts`).
 *
 * These routes carry the same reasoning-model price tag as `/api/generate`
 * (30-90s wall time × ~$0.05/100k output tokens × ~50k tokens worst case
 * = ~$25/call worst case). Before this file shipped, each route relied
 * SOLELY on the per-tuple cache as cost-runaway protection — the
 * "Why no quota / rate-limit gate?" comment at the top of each route.
 *
 * The cache argument is correct for normal usage but the per-tuple bound
 * isn't a defense against a malicious user who:
 *   1. Burns through their `/api/generate` quota (10/day default) to
 *      get N blueprints.
 *   2. Clicks every primary node, every tool — each firing one cold-path
 *      LLM call.
 *   3. With ~20 nodes per blueprint × 10 blueprints × 4 secondary routes,
 *      that's ~800 LLM calls/day at max. That's a 5-figure annual cost
 *      per malicious user in the worst case.
 *
 * This module adds defense-in-depth: even with cache as the primary
 * bound, a runaway client cannot hammer the cold path. Two gates:
 *   - **IP rate limit** — reuses `consumeIpToken` (already throttles
 *     `/api/generate`). Catches the "spread across multiple Clerk
 *     accounts" attack pattern.
 *   - **Per-user, per-route token bucket** — new in this file. Stops
 *     a single signed-in user from forcing cold-path calls past the
 *     per-route ceiling.
 *
 * Storage matches `ip-rate-limit.ts` exactly: in-memory sliding window,
 * per Vercel function instance. Trade-off documented there. When the
 * in-process bound stops being acceptable, swap the `buckets` Map for
 * a shared store (Vercel KV / Upstash Redis) following the migration
 * recipe in `ip-rate-limit.ts`.
 */

import * as Sentry from '@sentry/nextjs';

import { consumeRateLimit } from '@/lib/rate-limit-store';

const DEFAULT_BURST = 30;
const DEFAULT_BURST_WINDOW_MS = 10 * 60_000; // 10 min
const DEFAULT_DAILY = 150;
const DEFAULT_DAILY_WINDOW_MS = 24 * 60 * 60_000; // 24h
const PRUNE_INTERVAL_MS = 5 * 60_000;

/**
 * The 4 secondary-LLM routes this module protects. Keyed by a short
 * label that doubles as the in-memory bucket name AND the Sentry tag
 * for triage when a rate-limit fires.
 *
 * Adding a new route: extend this type, add the literal to the union,
 * apply `consumeUserToken` at the top of the route handler. No other
 * code touches this list.
 */
export type SecondaryLlmRoute =
  | 'n8n-scaffold'
  | 'database-schema'
  | 'architecture-decisions'
  | 'ai-prompts';

type Bucket = {
  /** Sorted timestamps (oldest → newest) of LLM-call attempts inside the rolling window. */
  hits: number[];
};

const burstBuckets = new Map<string, Bucket>();
const dailyBuckets = new Map<string, Bucket>();
let lastPruneAt = 0;

function bucketKey(userId: string, route: SecondaryLlmRoute): string {
  return `${route}:${userId}`;
}

function readBurst(): number {
  const raw = process.env.SECONDARY_LLM_BURST_QUOTA;
  if (!raw) return DEFAULT_BURST;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_BURST;
}

function readDaily(): number {
  const raw = process.env.SECONDARY_LLM_DAILY_QUOTA;
  if (!raw) return DEFAULT_DAILY;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_DAILY;
}

function pruneIfNeeded(now: number): void {
  if (now - lastPruneAt < PRUNE_INTERVAL_MS) return;
  lastPruneAt = now;
  const burstCutoff = now - DEFAULT_BURST_WINDOW_MS;
  for (const [key, bucket] of burstBuckets) {
    while (bucket.hits.length > 0 && bucket.hits[0] < burstCutoff) {
      bucket.hits.shift();
    }
    if (bucket.hits.length === 0) burstBuckets.delete(key);
  }
  const dailyCutoff = now - DEFAULT_DAILY_WINDOW_MS;
  for (const [key, bucket] of dailyBuckets) {
    while (bucket.hits.length > 0 && bucket.hits[0] < dailyCutoff) {
      bucket.hits.shift();
    }
    if (bucket.hits.length === 0) dailyBuckets.delete(key);
  }
}

export type SecondaryQuotaResult =
  | { allowed: true; burstRemaining: number; dailyRemaining: number }
  | {
      allowed: false;
      kind: 'burst' | 'daily';
      retryAfterMs: number;
      burstQuota: number;
      dailyQuota: number;
    };

/**
 * Consume one token in BOTH the burst and the daily windows for the given
 * (user, route). The route handler should call this AFTER auth + AFTER
 * the L2 cache hit check, ONLY when about to make a cold-path LLM call.
 * (Cache hits should never charge against the quota — that would punish
 * the cache for working.)
 *
 * Returns `{ allowed: true }` and increments both buckets on success.
 * Returns `{ allowed: false, kind, retryAfterMs }` when either window
 * is exhausted — `kind: 'burst'` triggers first when both would.
 *
 * Bypass via env var: setting `RATE_LIMIT_BYPASS_USER_IDS` (the same
 * env var `/api/generate` honours) suppresses the check for those user
 * ids — so an admin can stress-test the cold path without locking
 * themselves out.
 */
function consumeUserTokenInMemory(
  userId: string,
  route: SecondaryLlmRoute,
): SecondaryQuotaResult {
  const burstQuota = readBurst();
  const dailyQuota = readDaily();
  const now = Date.now();
  pruneIfNeeded(now);

  const key = bucketKey(userId, route);

  // Burst window check.
  let burstBucket = burstBuckets.get(key);
  if (!burstBucket) {
    burstBucket = { hits: [] };
    burstBuckets.set(key, burstBucket);
  }
  const burstCutoff = now - DEFAULT_BURST_WINDOW_MS;
  while (burstBucket.hits.length > 0 && burstBucket.hits[0] < burstCutoff) {
    burstBucket.hits.shift();
  }
  if (burstBucket.hits.length >= burstQuota) {
    const oldest = burstBucket.hits[0] ?? now;
    return {
      allowed: false,
      kind: 'burst',
      retryAfterMs: Math.max(1_000, oldest + DEFAULT_BURST_WINDOW_MS - now),
      burstQuota,
      dailyQuota,
    };
  }

  // Daily window check.
  let dailyBucket = dailyBuckets.get(key);
  if (!dailyBucket) {
    dailyBucket = { hits: [] };
    dailyBuckets.set(key, dailyBucket);
  }
  const dailyCutoff = now - DEFAULT_DAILY_WINDOW_MS;
  while (dailyBucket.hits.length > 0 && dailyBucket.hits[0] < dailyCutoff) {
    dailyBucket.hits.shift();
  }
  if (dailyBucket.hits.length >= dailyQuota) {
    const oldest = dailyBucket.hits[0] ?? now;
    return {
      allowed: false,
      kind: 'daily',
      retryAfterMs: Math.max(60_000, oldest + DEFAULT_DAILY_WINDOW_MS - now),
      burstQuota,
      dailyQuota,
    };
  }

  // Both gates passed — record the hit in both windows.
  burstBucket.hits.push(now);
  dailyBucket.hits.push(now);

  return {
    allowed: true,
    burstRemaining: burstQuota - burstBucket.hits.length,
    dailyRemaining: dailyQuota - dailyBucket.hits.length,
  };
}

/**
 * Consume one token in BOTH the burst and daily windows for (user, route).
 *
 * Uses the SHARED Supabase counter so the limit holds across every serverless
 * instance. Burst is checked first so a blocked user sees "wait a few minutes"
 * rather than "try tomorrow". On any Supabase/RPC failure it falls back to the
 * in-memory per-instance limiter — never blocking a legitimate user on a store
 * hiccup.
 */
export async function consumeUserToken(
  userId: string,
  route: SecondaryLlmRoute,
): Promise<SecondaryQuotaResult> {
  const burstQuota = readBurst();
  const dailyQuota = readDaily();
  try {
    const burst = await consumeRateLimit(
      `secq:burst:${route}:${userId}`,
      burstQuota,
      DEFAULT_BURST_WINDOW_MS / 1000,
    );
    if (!burst.allowed) {
      return {
        allowed: false,
        kind: 'burst',
        retryAfterMs: Math.max(1_000, burst.resetMs),
        burstQuota,
        dailyQuota,
      };
    }
    const daily = await consumeRateLimit(
      `secq:daily:${route}:${userId}`,
      dailyQuota,
      DEFAULT_DAILY_WINDOW_MS / 1000,
    );
    if (!daily.allowed) {
      return {
        allowed: false,
        kind: 'daily',
        retryAfterMs: Math.max(60_000, daily.resetMs),
        burstQuota,
        dailyQuota,
      };
    }
    return {
      allowed: true,
      burstRemaining: burst.remaining,
      dailyRemaining: daily.remaining,
    };
  } catch (err) {
    Sentry.captureException(err, {
      tags: { area: 'secondary-llm-quota', code: 'RATE_LIMIT_STORE_ERROR' },
    });
    return consumeUserTokenInMemory(userId, route);
  }
}

/** Test-only: wipe the in-memory buckets between cases. */
export function _resetSecondaryQuotaForTests(): void {
  burstBuckets.clear();
  dailyBuckets.clear();
  lastPruneAt = 0;
}

/**
 * In-memory IP-based rate limit for /api/generate.
 *
 * Goal: raise the bar against distributed-attack patterns that spread
 * requests across multiple Clerk accounts (each account is within its
 * per-user quota, so the existing user-scoped limit doesn't catch them).
 *
 * Design choices:
 *   - In-memory sliding window per Vercel function instance. Zero external
 *     infrastructure (no Upstash, no Cloudflare KV). Tradeoff: an attacker
 *     who happens to spray across multiple cold-started instances can get
 *     more total throughput than `RPM` would suggest. That's an acceptable
 *     gap for now — the audit gives "Upstash/Cloudflare" as the next
 *     escalation level once telemetry shows the in-memory bound isn't
 *     enough.
 *
 *     **Pre-public-launch migration path (audit § 3.x).** When the bound
 *     stops being acceptable — typically before opening signups beyond a
 *     trusted group — port `consumeIpToken` to a shared store. The
 *     `Bucket` shape (`{ hits: number[] }`) is intentionally trivial so
 *     the swap is mechanical:
 *       1. Pick a backend. Vercel KV (`@vercel/kv`) is the lowest-friction
 *          option — same Vercel project, no extra dashboard. Upstash
 *          Redis is the obvious alternate (better at multi-region).
 *       2. Replace the `buckets` Map with a per-key get/set against the
 *          store, keyed by the SHA-256 hex digest (`hashIp(ip)`). Keep
 *          the same hash to preserve PII guarantees.
 *       3. Use `EXPIRE`-style TTL == windowMs so abandoned buckets
 *          garbage-collect server-side (the in-process `prune()` step
 *          becomes a no-op).
 *       4. Wrap reads/writes in a `try { ... } catch` that falls back to
 *          allowing the request — a KV outage MUST NOT block legitimate
 *          users (mirrors the audit § 1.1 daily-fail-closed / burst-fail-
 *          open policy: at this layer the blast radius of a false-open is
 *          small relative to the per-user quota that still applies).
 *     Leaving the legacy in-memory implementation behind an
 *     `RATE_LIMIT_BACKEND=memory|kv` env var lets the migration ship
 *     dark and roll back without a redeploy.
 *   - IPs are SHA-256 hashed before they ever enter the map. The map keys
 *     are 32-byte hex strings, never the raw IP. This means the in-memory
 *     state is not PII even if a heap dump leaks.
 *   - Bounded memory: each entry expires when its window slides past. A
 *     periodic prune (every PRUNE_INTERVAL_MS) drops empty entries so the
 *     map doesn't grow forever in low-RPM steady state.
 *
 * The limit is intentionally NOT keyed by URL — it's per-IP, total. If a
 * future route also needs IP throttling, reuse `consumeIpToken` with a
 * dedicated `bucket` identifier.
 */

import { createHash } from 'node:crypto';

import * as Sentry from '@sentry/nextjs';

import { consumeRateLimit } from '@/lib/rate-limit-store';

const DEFAULT_RPM = 20;
const DEFAULT_WINDOW_MS = 60_000;
const PRUNE_INTERVAL_MS = 5 * 60_000;

type Bucket = {
  /** Sorted timestamps (oldest → newest) of requests inside the window. */
  hits: number[];
};

const buckets = new Map<string, Bucket>();
let lastPruneAt = 0;

/**
 * Get the SHA-256 hex digest of an IP. Stable for the same IP across
 * requests, so the sliding window correctly aggregates per-IP without
 * the raw value ever entering process memory.
 */
function hashIp(ip: string): string {
  return createHash('sha256').update(ip).digest('hex');
}

/**
 * Extract the best-effort client IP from a Fetch-API request. The order
 * matters: trust the platform's `x-forwarded-for` (Vercel populates this
 * from the real edge) over `x-real-ip`, falling back to a constant for
 * local dev so the rate limit is still exercised in tests.
 */
export function extractClientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    // x-forwarded-for is a comma-separated list; the FIRST entry is the
    // original client (subsequent entries are intermediate proxies).
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return 'unknown';
}

function readRpm(): number {
  const raw = process.env.IP_RATE_LIMIT_PER_MINUTE;
  if (!raw) return DEFAULT_RPM;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_RPM;
}

function pruneIfNeeded(now: number): void {
  if (now - lastPruneAt < PRUNE_INTERVAL_MS) return;
  lastPruneAt = now;
  const cutoff = now - DEFAULT_WINDOW_MS;
  for (const [key, bucket] of buckets) {
    while (bucket.hits.length > 0 && bucket.hits[0] < cutoff) {
      bucket.hits.shift();
    }
    if (bucket.hits.length === 0) buckets.delete(key);
  }
}

export type IpRateLimitResult =
  | { allowed: true; remaining: number; resetMs: number }
  | { allowed: false; retryAfterMs: number; rpm: number };

/** In-memory (per-instance) sliding window — the fallback when Upstash is off. */
function consumeIpTokenInMemory(rawIp: string): IpRateLimitResult {
  const rpm = readRpm();
  const now = Date.now();
  pruneIfNeeded(now);

  const cutoff = now - DEFAULT_WINDOW_MS;
  const key = hashIp(rawIp);
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { hits: [] };
    buckets.set(key, bucket);
  }

  // Drop hits that fell out of the sliding window.
  while (bucket.hits.length > 0 && bucket.hits[0] < cutoff) {
    bucket.hits.shift();
  }

  if (bucket.hits.length >= rpm) {
    const oldest = bucket.hits[0] ?? now;
    const retryAfterMs = Math.max(1_000, oldest + DEFAULT_WINDOW_MS - now);
    return { allowed: false, retryAfterMs, rpm };
  }

  bucket.hits.push(now);
  const remaining = rpm - bucket.hits.length;
  const resetMs = bucket.hits[0] + DEFAULT_WINDOW_MS - now;
  return { allowed: true, remaining, resetMs };
}

/**
 * Consume one token for the given IP.
 *
 * Uses the SHARED Upstash counter when configured (the limit then holds
 * across every serverless instance); otherwise the in-memory per-instance
 * fallback. On an Upstash error it FAILS OPEN — a transient outage must not
 * block legitimate users, and the per-user daily generation quota (counted in
 * Supabase) remains the real cost cap.
 *
 * The IP is SHA-256 hashed before it ever reaches Redis, same as the
 * in-memory path — no raw IP is stored anywhere.
 */
export async function consumeIpToken(rawIp: string): Promise<IpRateLimitResult> {
  const rpm = readRpm();
  try {
    const r = await consumeRateLimit(`ip:${hashIp(rawIp)}`, rpm, 60);
    if (r.allowed) {
      return { allowed: true, remaining: r.remaining, resetMs: r.resetMs };
    }
    return { allowed: false, retryAfterMs: Math.max(1_000, r.resetMs), rpm };
  } catch (err) {
    // Shared store unavailable (migration not run yet / transient Supabase
    // error) — fall back to the in-memory per-instance limiter, i.e. today's
    // behavior. A store hiccup must never block a legitimate user.
    Sentry.captureException(err, {
      tags: { area: 'ip-rate-limit', code: 'RATE_LIMIT_STORE_ERROR' },
    });
    return consumeIpTokenInMemory(rawIp);
  }
}

/** Test-only: wipe the in-memory buckets between cases. */
export function _resetIpRateLimitForTests(): void {
  buckets.clear();
  lastPruneAt = 0;
}

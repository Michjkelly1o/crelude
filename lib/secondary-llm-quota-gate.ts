/**
 * Defense-in-depth quota gate for the SECONDARY LLM routes
 * (`/api/n8n-scaffold`, `/api/database-schema`, `/api/architecture-decisions`,
 * `/api/ai-prompts`). One call from each route wraps two checks:
 *
 *   1. IP rate limit — `consumeIpToken`, shared with `/api/generate`.
 *      Catches the "spread requests across many Clerk accounts" pattern.
 *   2. Per-user, per-route burst + daily — `consumeUserToken`. Stops
 *      a single signed-in user from forcing cold-path calls past the
 *      per-route ceiling, even when each tuple-cache slot only fires
 *      once.
 *
 * Returns `null` when both gates pass (route should proceed to the LLM
 * call). Returns a ready-to-return `Response` when either gate blocks —
 * the route returns it verbatim. This pattern keeps the rate-limit
 * boilerplate to ONE line at the call site:
 *
 *   const blocked = enforceSecondaryQuota(request, userId, 'n8n-scaffold');
 *   if (blocked) return blocked;
 *   // …LLM call follows…
 *
 * **Where to put it**: AFTER the L2 cache hit check, BEFORE the cold
 * LLM call. Cache hits never charge against the quota — that would
 * punish the cache for working.
 *
 * **Bypass**: the same `RATE_LIMIT_BYPASS_USER_IDS` env var that
 * `/api/generate` honours is respected here. Admin user ids skip both
 * gates so they can stress-test the cold path without locking
 * themselves out.
 */

import * as Sentry from '@sentry/nextjs';

import { consumeIpToken, extractClientIp } from '@/lib/ip-rate-limit';
import { getBypassUserIds } from '@/lib/generation-quota';
import {
  consumeUserToken,
  type SecondaryLlmRoute,
} from '@/lib/secondary-llm-quota';

export async function enforceSecondaryQuota(
  request: Request,
  userId: string,
  route: SecondaryLlmRoute,
): Promise<Response | null> {
  // Bypass — admin user ids skip both gates (mirrors /api/generate).
  if (getBypassUserIds().has(userId)) return null;

  // 1. IP rate limit — same shared bucket as `/api/generate`. Tight
  //    because all 5 routes share it; a single browser tab burning
  //    through one route still leaves headroom for the others.
  const ipResult = await consumeIpToken(extractClientIp(request));
  if (!ipResult.allowed) {
    const retryAfterSec = Math.ceil(ipResult.retryAfterMs / 1000);
    Sentry.captureMessage(`[${route}] IP rate limit triggered`, {
      level: 'warning',
      tags: { route, code: 'IP_RATE_LIMITED' },
    });
    return Response.json(
      {
        error: `Too many requests from this network (${ipResult.rpm}/min limit). Please wait ${retryAfterSec}s and try again.`,
        code: 'IP_RATE_LIMITED',
      },
      {
        status: 429,
        headers: { 'Retry-After': String(retryAfterSec) },
      },
    );
  }

  // 2. Per-user, per-route quota. Burst checked first so the user sees
  //    "wait a few minutes" rather than "try tomorrow" when both would
  //    trigger.
  const userResult = await consumeUserToken(userId, route);
  if (!userResult.allowed) {
    const retryAfterSec = Math.ceil(userResult.retryAfterMs / 1000);
    Sentry.captureMessage(`[${route}] per-user quota exceeded`, {
      level: 'warning',
      tags: { route, code: 'USER_QUOTA_EXCEEDED', kind: userResult.kind },
    });
    if (userResult.kind === 'burst') {
      return Response.json(
        {
          error: `You've hit the short-window limit on ${route} (${userResult.burstQuota} per 10 min). Please wait a few minutes and try again.`,
          code: 'USER_BURST_QUOTA_EXCEEDED',
        },
        {
          status: 429,
          headers: { 'Retry-After': String(retryAfterSec) },
        },
      );
    }
    return Response.json(
      {
        error: `You've hit the daily limit on ${route} (${userResult.dailyQuota} per 24h). Quota refills 24 hours after each call.`,
        code: 'USER_DAILY_QUOTA_EXCEEDED',
      },
      {
        status: 429,
        headers: { 'Retry-After': String(retryAfterSec) },
      },
    );
  }

  return null;
}

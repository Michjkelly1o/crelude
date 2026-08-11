/**
 * Regression for Production-Readiness-Audit § 2.7 (outer × inner retry
 * can exceed 120s budget).
 *
 * `shouldShortCircuitOuterRetry` is the pure policy `runSplitBlueprintPipeline`
 * consults BEFORE starting attempt 2+ of the outer retry loop. The
 * adaptive heuristic uses the just-completed attempt's wall-clock as
 * the estimate for the next one. If the loop misjudges this:
 *   - Predicate too tight → false short-circuits, lower recovery rate.
 *   - Predicate too lax → blown maxDuration, Vercel kills mid-SSE,
 *     client hits the 2.3 timeout instead of getting a clean failure.
 * So this suite locks the predicate contract.
 */
import { describe, expect, it } from 'vitest';

import { shouldShortCircuitOuterRetry } from '@/lib/pipeline/generate-blueprint';

describe('shouldShortCircuitOuterRetry (audit § 2.7)', () => {
  it('allows the next attempt when there is plenty of budget left', () => {
    // Fast first attempt failed (5s), 105s remain — plenty of room.
    expect(
      shouldShortCircuitOuterRetry({
        elapsedMs: 5_000,
        lastAttemptMs: 5_000,
        budgetMs: 110_000,
      }),
    ).toBe(false);
  });

  it('SHORT-CIRCUITS when the next attempt would predictably overflow', () => {
    // Slow first attempt took 80s; another 80s would land at 160s, past
    // budget. Refuse to start.
    expect(
      shouldShortCircuitOuterRetry({
        elapsedMs: 80_000,
        lastAttemptMs: 80_000,
        budgetMs: 110_000,
      }),
    ).toBe(true);
  });

  it('SHORT-CIRCUITS exactly at the boundary (sum == budget is fine, sum > budget is not)', () => {
    expect(
      shouldShortCircuitOuterRetry({
        elapsedMs: 55_000,
        lastAttemptMs: 55_000,
        budgetMs: 110_000,
      }),
    ).toBe(false);
    expect(
      shouldShortCircuitOuterRetry({
        elapsedMs: 55_001,
        lastAttemptMs: 55_000,
        budgetMs: 110_000,
      }),
    ).toBe(true);
  });

  it('handles realistic Day-of-launch scenarios', () => {
    // Attempt 1: 30s success-shaped failure (Step A+B+C ran but final
    // merge zod'd). Attempt 2 budget at 30s elapsed: 30 + 30 = 60 < 110 → go.
    expect(
      shouldShortCircuitOuterRetry({
        elapsedMs: 30_000,
        lastAttemptMs: 30_000,
        budgetMs: 110_000,
      }),
    ).toBe(false);

    // Attempt 2: 30s + 65s (Step B timed out, retried, eventually failed).
    // Pre-attempt-3 check: elapsed=95s + lastAttempt=65s = 160s > 110 → STOP.
    expect(
      shouldShortCircuitOuterRetry({
        elapsedMs: 95_000,
        lastAttemptMs: 65_000,
        budgetMs: 110_000,
      }),
    ).toBe(true);
  });

  it('does NOT short-circuit when only a tiny attempt has elapsed (adaptive: fast failure → keep trying)', () => {
    // A zod failure can land in 4s. Don't punish the user with a single
    // attempt just because the first one was fast — the heuristic stays
    // open until the wall-clock arithmetic actually predicts overrun.
    expect(
      shouldShortCircuitOuterRetry({
        elapsedMs: 4_000,
        lastAttemptMs: 4_000,
        budgetMs: 110_000,
      }),
    ).toBe(false);
    expect(
      shouldShortCircuitOuterRetry({
        elapsedMs: 8_000,
        lastAttemptMs: 4_000,
        budgetMs: 110_000,
      }),
    ).toBe(false);
  });

  it('is consistent across budget sizes (pure predicate, no global state)', () => {
    expect(
      shouldShortCircuitOuterRetry({
        elapsedMs: 50_000,
        lastAttemptMs: 50_000,
        budgetMs: 60_000,
      }),
    ).toBe(true);
    expect(
      shouldShortCircuitOuterRetry({
        elapsedMs: 50_000,
        lastAttemptMs: 50_000,
        budgetMs: 200_000,
      }),
    ).toBe(false);
  });
});

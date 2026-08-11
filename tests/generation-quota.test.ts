/**
 * Regression for Production-Readiness-Audit § 1.1 (quota fail-open).
 *
 * `decideQuotaAction` is the pure policy `/api/generate/route.ts` consults
 * when both `countGenerationsSince` calls return. The route used to fall
 * through on a null daily count (Supabase outage) which meant unlimited
 * paid LLM calls per signed-in user. We now fail-closed on daily-null.
 * This suite locks all five outcomes so a future refactor can't quietly
 * regress the cost-runaway protection.
 */
import { describe, expect, it } from 'vitest';

import { decideQuotaAction } from '@/lib/generation-quota';

const baseLimits = { burstQuota: 3, dailyQuota: 10, burstWindowMin: 10 };

describe('decideQuotaAction', () => {
  it('allows when both counts are under their limits', () => {
    const decision = decideQuotaAction({ ...baseLimits, burstUsed: 1, dailyUsed: 4 });
    expect(decision.kind).toBe('allow');
  });

  it('blocks with burst-exceeded when the burst count is at the limit', () => {
    const decision = decideQuotaAction({ ...baseLimits, burstUsed: 3, dailyUsed: 4 });
    expect(decision).toEqual({
      kind: 'burst-exceeded',
      burstQuota: 3,
      burstWindowMin: 10,
    });
  });

  it('prefers burst-exceeded over daily-exceeded so the user sees "wait a few minutes"', () => {
    const decision = decideQuotaAction({ ...baseLimits, burstUsed: 5, dailyUsed: 20 });
    expect(decision.kind).toBe('burst-exceeded');
  });

  it('blocks with daily-exceeded when daily count is at the limit and burst is fine', () => {
    const decision = decideQuotaAction({ ...baseLimits, burstUsed: 0, dailyUsed: 10 });
    expect(decision).toEqual({ kind: 'daily-exceeded', dailyQuota: 10 });
  });

  it('fail-OPEN on burst null — short window, daily ceiling still applies', () => {
    const decision = decideQuotaAction({ ...baseLimits, burstUsed: null, dailyUsed: 0 });
    expect(decision.kind).toBe('allow');
  });

  it('fail-CLOSED on daily null — the audit § 1.1 cost-runaway protection', () => {
    const decision = decideQuotaAction({ ...baseLimits, burstUsed: 0, dailyUsed: null });
    expect(decision).toEqual({ kind: 'check-failed', reason: 'daily-count-null' });
  });

  it('fail-CLOSED on daily null even when burst is also null (worst-case Supabase outage)', () => {
    const decision = decideQuotaAction({ ...baseLimits, burstUsed: null, dailyUsed: null });
    expect(decision.kind).toBe('check-failed');
  });

  it('still surfaces burst-exceeded before daily null (limit hit before outage matters)', () => {
    const decision = decideQuotaAction({ ...baseLimits, burstUsed: 5, dailyUsed: null });
    expect(decision.kind).toBe('burst-exceeded');
  });
});

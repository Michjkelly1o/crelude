/**
 * Regression for Production-Readiness-Audit § 1.4 (per-call LLM timeout).
 *
 * `combineAbortSignals` is the primitive that lets `generateStructured`
 * compose the caller's user-cancellation signal (§ 1.2) with the new
 * per-attempt timeout signal (§ 1.4) into ONE signal the SDK receives.
 * If this helper is wrong in either direction:
 *   - returns undefined when it shouldn't → timeout never fires →
 *     blown wall-clock envelope (audit § 1.4 is unmitigated).
 *   - returns a signal that doesn't propagate aborts → SDK doesn't
 *     close on abort → cost-runaway (audit § 1.2 is regressed).
 * So this suite locks the composition contract end-to-end.
 */
import { describe, expect, it } from 'vitest';

import { combineAbortSignals } from '@/lib/ai';

describe('combineAbortSignals', () => {
  it('returns undefined when nothing real is passed (no signal needed)', () => {
    expect(combineAbortSignals()).toBeUndefined();
    expect(combineAbortSignals(undefined)).toBeUndefined();
    expect(combineAbortSignals(undefined, undefined)).toBeUndefined();
  });

  it('returns the single real signal verbatim when only one is given', () => {
    const ac = new AbortController();
    expect(combineAbortSignals(undefined, ac.signal)).toBe(ac.signal);
    expect(combineAbortSignals(ac.signal)).toBe(ac.signal);
  });

  it('returns a NEW signal when combining two — aborts when the FIRST input aborts', () => {
    const a = new AbortController();
    const b = new AbortController();
    const combined = combineAbortSignals(a.signal, b.signal);
    expect(combined).not.toBe(a.signal);
    expect(combined).not.toBe(b.signal);
    expect(combined?.aborted).toBe(false);

    a.abort();
    expect(combined?.aborted).toBe(true);
    // b is irrelevant — first wins.
  });

  it('returns a NEW signal that aborts when the SECOND input aborts (timeout fires while user is still here)', () => {
    const userSignal = new AbortController();
    const timeoutSignal = new AbortController();
    const combined = combineAbortSignals(userSignal.signal, timeoutSignal.signal);
    expect(combined?.aborted).toBe(false);

    // Simulate the per-call timeout firing before the user cancels.
    timeoutSignal.abort(new Error('call timeout (test)'));
    expect(combined?.aborted).toBe(true);
  });

  it('is immediately aborted when one of the inputs is already aborted (no async wait)', () => {
    const a = new AbortController();
    a.abort('pre-aborted');
    const b = new AbortController();
    const combined = combineAbortSignals(a.signal, b.signal);
    // Crucial: do NOT wait an event loop tick. The SDK call is launched
    // synchronously, so an already-aborted input must surface as
    // already-aborted to avoid a paid round-trip slipping through.
    expect(combined?.aborted).toBe(true);
  });

  it('skips undefined entries cleanly (so callers can pass optional signals)', () => {
    const real = new AbortController();
    const combined = combineAbortSignals(undefined, real.signal, undefined);
    expect(combined).toBe(real.signal);
  });

  it('handles 3+ inputs (future-proofs additional cancellation sources)', () => {
    const a = new AbortController();
    const b = new AbortController();
    const c = new AbortController();
    const combined = combineAbortSignals(a.signal, b.signal, c.signal);
    expect(combined?.aborted).toBe(false);
    c.abort();
    expect(combined?.aborted).toBe(true);
  });
});

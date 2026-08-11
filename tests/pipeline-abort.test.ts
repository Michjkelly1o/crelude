/**
 * Regression for Production-Readiness-Audit § 1.2 (client disconnect doesn't
 * abort the pipeline).
 *
 * Two contracts under test:
 *   1. `isAbortLikeError` recognises every shape the OpenAI / DeepSeek /
 *      Anthropic SDKs forward when an AbortSignal trips mid-fetch. This is
 *      the safety net inside `generateStructured` that converts SDK aborts
 *      into the typed `AIAbortedError` the pipeline pattern-matches on.
 *   2. `runSplitBlueprintPipeline` honours an already-aborted signal with
 *      ZERO LLM round-trips — the outer-retry pre-flight check is the
 *      cheapest guarantee that a sustained tab-close storm can't drain the
 *      provider budget. (Inter-step checks for partially-aborted runs are
 *      covered by tsc-level wiring + build success; this suite locks the
 *      pre-flight contract.)
 */
import { describe, expect, it } from 'vitest';

import { AIAbortedError, isAbortLikeError } from '@/lib/ai';
import { runSplitBlueprintPipeline } from '@/lib/pipeline';

describe('isAbortLikeError', () => {
  it('matches DOMException-style { name: "AbortError" } from fetch', () => {
    const e = Object.assign(new Error('aborted'), { name: 'AbortError' });
    expect(isAbortLikeError(e)).toBe(true);
  });

  it('matches Node-style { code: "ABORT_ERR" }', () => {
    const e = Object.assign(new Error('signal aborted'), { code: 'ABORT_ERR' });
    expect(isAbortLikeError(e)).toBe(true);
  });

  it('matches { code: "ERR_ABORTED" } variants', () => {
    const e = Object.assign(new Error('signal aborted'), { code: 'ERR_ABORTED' });
    expect(isAbortLikeError(e)).toBe(true);
  });

  it('matches by message text when name/code are absent (SDK-wrapped case)', () => {
    expect(isAbortLikeError(new Error('Request aborted by AbortController'))).toBe(true);
    expect(isAbortLikeError(new Error('connection aborted'))).toBe(true);
  });

  it('does NOT match normal SDK errors that should still surface', () => {
    expect(isAbortLikeError(new Error('rate limit exceeded'))).toBe(false);
    expect(isAbortLikeError(new Error('invalid API key'))).toBe(false);
    expect(isAbortLikeError({ status: 500, message: 'internal' })).toBe(false);
  });

  it('handles non-object inputs safely', () => {
    expect(isAbortLikeError(null)).toBe(false);
    expect(isAbortLikeError(undefined)).toBe(false);
    expect(isAbortLikeError('string')).toBe(false);
    expect(isAbortLikeError(42)).toBe(false);
  });
});

describe('AIAbortedError', () => {
  it('carries call site + attempts for Sentry triage and is distinguishable by `instanceof`', () => {
    const err = new AIAbortedError({ callSite: 'pipeline_step_a', attempts: 2 });
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(AIAbortedError);
    expect(err.callSite).toBe('pipeline_step_a');
    expect(err.attempts).toBe(2);
    expect(err.name).toBe('AIAbortedError');
  });
});

describe('runSplitBlueprintPipeline — abort contract', () => {
  it('returns { ok: false, reason: "aborted" } immediately when signal is already aborted', async () => {
    const ac = new AbortController();
    ac.abort();

    const result = await runSplitBlueprintPipeline(
      { inputText: 'whatever', comfortLevel: 'visual', primaryGoal: 'personal' },
      { signal: ac.signal },
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      // The crucial assertion: a tab-close storm can't slip past as a
      // generic 'zod' failure that the outer loop would retry — which
      // would defeat the whole point of the cost-runaway protection.
      expect(result.reason).toBe('aborted');
    }
  });

  it('does NOT touch the provider when signal is already aborted (audit § 1.2 cost guarantee)', async () => {
    // The pipeline's outer pre-flight check should fire BEFORE
    // `runSplitBlueprintPipelineOnce` is ever invoked — which means
    // `resolveProvider` is never called and no env var (DEEPSEEK_API_KEY)
    // is required to make this assertion. If a future refactor moved the
    // abort check below `resolveProvider`, this test would fail with a
    // "missing API key" error instead of a clean `aborted` reason — a
    // useful canary.
    delete process.env.DEEPSEEK_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;

    const ac = new AbortController();
    ac.abort();

    const result = await runSplitBlueprintPipeline(
      { inputText: 'whatever', comfortLevel: 'visual', primaryGoal: 'personal' },
      { signal: ac.signal },
    );

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('aborted');
  });
});

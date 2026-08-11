/**
 * Regression for Production-Readiness-Audit § 1.5 (truncated JSON gets
 * echoed back as garbage retry context).
 *
 * The two pure helpers in `lib/ai/prompt-utils.ts` are the load-bearing
 * pieces of the truncation-retry policy:
 *   - `bumpMaxTokensForTruncationRetry` — never exceed the provider's
 *     hard limit, never DECREASE the budget (would re-trigger the same
 *     truncation), always strictly grow until clamped.
 *   - `buildTruncationRepairMessage` — does NOT echo back the truncated
 *     blob (that was the original bug — burned retries by biasing the
 *     model toward producing the same too-long output), tells the model
 *     about the bumped budget, names the failure mode unambiguously.
 *
 * If either drifts in a future refactor we re-introduce the
 * cost-runaway-via-burned-retries failure mode. This suite locks the
 * contract.
 */
import { describe, expect, it } from 'vitest';

import {
  buildTruncationRepairMessage,
  bumpMaxTokensForTruncationRetry,
} from '@/lib/ai/prompt-utils';

describe('bumpMaxTokensForTruncationRetry', () => {
  it('bumps by 1.5x (rounded up) when room remains', () => {
    expect(bumpMaxTokensForTruncationRetry({ currentMaxTokens: 6_000, hardLimit: 16_384 })).toBe(9_000);
    expect(bumpMaxTokensForTruncationRetry({ currentMaxTokens: 4_096, hardLimit: 16_384 })).toBe(6_144);
  });

  it('rounds non-integer 1.5x values UP, never down (avoids same-budget retry)', () => {
    // 1.5 * 1001 = 1501.5 → 1502, NOT 1501. Floor would let an off-by-one
    // re-trigger the same truncation point on chunked models.
    expect(bumpMaxTokensForTruncationRetry({ currentMaxTokens: 1_001, hardLimit: 16_384 })).toBe(1_502);
    expect(bumpMaxTokensForTruncationRetry({ currentMaxTokens: 333, hardLimit: 16_384 })).toBe(500);
  });

  it('CLAMPS at the provider hard limit (DeepSeek 8K)', () => {
    // 6K × 1.5 = 9K, but DeepSeek caps at 8K — the bump tops out.
    expect(bumpMaxTokensForTruncationRetry({ currentMaxTokens: 6_000, hardLimit: 8_192 })).toBe(8_192);
  });

  it('returns the SAME value when already at the limit (sentinel for caller)', () => {
    // The route never bumps below the current value — but we explicitly
    // confirm the at-limit case so a future "loop forever bumping by 1.5x"
    // bug can't sneak in.
    expect(bumpMaxTokensForTruncationRetry({ currentMaxTokens: 8_192, hardLimit: 8_192 })).toBe(8_192);
    expect(bumpMaxTokensForTruncationRetry({ currentMaxTokens: 16_384, hardLimit: 16_384 })).toBe(16_384);
  });

  it('handles asks above the hard limit (clamps even from over-budget input)', () => {
    // Belt-and-suspenders: if a caller somehow passed currentMaxTokens >
    // hardLimit (configuration drift), the result still respects the cap.
    expect(bumpMaxTokensForTruncationRetry({ currentMaxTokens: 20_000, hardLimit: 8_192 })).toBe(8_192);
  });
});

describe('buildTruncationRepairMessage', () => {
  it('returns a user-role message (so the model treats it as instruction, not context)', () => {
    const msg = buildTruncationRepairMessage({ previousMaxTokens: 6_000, newMaxTokens: 9_000 });
    expect(msg.role).toBe('user');
  });

  it('names the failure mode AND announces the bumped budget', () => {
    const msg = buildTruncationRepairMessage({ previousMaxTokens: 4_096, newMaxTokens: 6_144 });
    expect(msg.content).toMatch(/cut off/i);
    expect(msg.content).toContain('4096');
    expect(msg.content).toContain('6144');
  });

  it('does NOT echo a truncated blob back to the model (audit § 1.5)', () => {
    // The bug was that `buildRepairMessage(lastText, ...)` shoved the
    // truncated assistant output into the retry as the prior turn. The
    // truncation-specific message should be lean — no large blobs, no
    // user-prompt echo. The whole message is bounded to a few hundred
    // chars regardless of how big the truncated response was.
    const msg = buildTruncationRepairMessage({ previousMaxTokens: 6_000, newMaxTokens: 9_000 });
    expect(msg.content.length).toBeLessThan(2000);
    // Sanity: no JSON-looking braces that would suggest we accidentally
    // re-echoed the assistant turn into this message.
    expect(msg.content).not.toMatch(/^\s*\{/);
  });

  it('keeps the "shorter, COMPLETE" directive prominent', () => {
    // This is the load-bearing instruction: the model needs to know
    // shorter ≠ "drop required fields", it just means trim verbosity.
    const msg = buildTruncationRepairMessage({ previousMaxTokens: 6_000, newMaxTokens: 9_000 });
    expect(msg.content).toMatch(/shorter/i);
    expect(msg.content).toMatch(/complete/i);
    // Must still tell the model not to use markdown / commentary; this
    // is the same rule the validation-path retry enforces.
    expect(msg.content).toMatch(/only the json/i);
  });
});

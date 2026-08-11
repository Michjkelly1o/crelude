/**
 * Regression for Round-2 audit § 2.5 — narrative linter grammar guard.
 *
 * The bare-token deletion path can leave grammar residue:
 *   - Adjacent-word duplicates ("send reminders reminders") from prior
 *     deletions that collapsed across newlines.
 *   - Sentence-start lowercase ("WhatsApp is fast." → " is fast.").
 *   - Leading whitespace on lines.
 *
 * This suite locks the post-strip pass that catches all three.
 */
import { describe, expect, it } from 'vitest';

import { lintBreakdownNarrative } from '@/lib/pipeline/narrative-lint';

describe('lintBreakdownNarrative — grammar guard (audit § 2.5)', () => {
  it('re-capitalizes the next sentence after a bare-token deletion at sentence start', () => {
    const md = 'WhatsApp is fast. The user gets a reply.';
    const out = lintBreakdownNarrative(md, ['WhatsApp']);
    // The bare token is stripped. The trailing "is fast." should re-cap
    // to "Is fast." so the prose doesn't look broken.
    expect(out.cleaned).toMatch(/Is fast\./);
    expect(out.cleaned).not.toMatch(/^\s+is fast/);
  });

  it('collapses adjacent-word duplicates (≥4 chars) that earlier deletions exposed', () => {
    // Simulate a markdown that, after stripping, exposes "reminders reminders".
    // Use a pre-formed string to exercise just the duplicate-collapse pass.
    const md = 'We send reminders reminders to users.';
    const out = lintBreakdownNarrative(md, ['unused-marker-to-trigger-linter']);
    expect(out.cleaned).toContain('reminders');
    expect(out.cleaned).not.toMatch(/reminders reminders/);
  });

  it('does NOT collapse SHORT intentional doubles like "had had" or "that that" (≤3 chars exempt)', () => {
    const md = 'He said that that example was helpful.';
    const out = lintBreakdownNarrative(md, ['unused']);
    // "that that" must survive — it's a legitimate English construct.
    expect(out.cleaned).toMatch(/that that/);
  });

  it('strips leading whitespace on a line (but preserves intentional indentation under bullets)', () => {
    const md = '   Heading line.\nFollow up.';
    const out = lintBreakdownNarrative(md, ['unused']);
    expect(out.cleaned.startsWith(' ')).toBe(false);
  });

  it('still produces clean output for the canonical "WhatsApp via Resend" case', () => {
    const md = 'Automated WhatsApp reminders dispatched via Resend.';
    const out = lintBreakdownNarrative(md, ['WhatsApp']);
    // adjRe matches "WhatsApp reminders" → "reminders"; result should
    // read sensibly without the brand mention.
    expect(out.cleaned.toLowerCase()).toContain('reminders');
    expect(out.cleaned).not.toContain('WhatsApp');
    expect(out.cleaned).not.toMatch(/\s{2,}/);
  });

  it('does not insert lowercase-after-period when there was no deletion (idempotent on clean input)', () => {
    const md = 'The Bay Bridge. iPhone is launched.';
    const out = lintBreakdownNarrative(md, []);
    // No tools to strip → no transformations → exact same string.
    expect(out.cleaned).toBe(md);
  });
});

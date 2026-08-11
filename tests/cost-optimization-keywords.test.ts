/**
 * Regression for Round-2 audit § 2.8 — runCostOptimization keyword regex.
 *
 * The old gate was `personal` goal OR literal "MVP". Users writing
 * "bootstrapped", "under $50/month", "tight budget", "lean startup",
 * "indie creator" never hit the cost-swap rule and got the premium
 * baseline. The expanded regex covers the cases the audit named.
 *
 * Tests target `leanCostScope` directly — the pure-function gate —
 * because whether a SWAP actually happens depends on catalog metadata
 * (cheaper alternatives must exist with overlapping capabilities). The
 * regex is the load-bearing piece; we lock its surface here.
 */
import { describe, expect, it } from 'vitest';

import { leanCostScope } from '@/lib/pipeline/architect-rules';

describe('leanCostScope keyword gate (audit § 2.8)', () => {
  // Cases that USED to fire (regression guard — the regex must keep them).
  it('still fires on the literal "MVP" word', () => {
    expect(leanCostScope('saas', 'Build an MVP for a SaaS app')).toBe(true);
    expect(leanCostScope('saas', 'mvp ready in 4 weeks')).toBe(true); // case-insensitive
  });

  it('always fires for "personal" goal regardless of prompt language (legacy contract)', () => {
    expect(leanCostScope('personal', 'Just a thing I want to build')).toBe(true);
    expect(leanCostScope('personal', '我想做一个工具')).toBe(true); // non-English still passes
  });

  // New cases the audit added.
  it('fires on "bootstrapped" / "bootstrapping" / "bootstrap"', () => {
    expect(leanCostScope('saas', 'Build an app — we are bootstrapped')).toBe(true);
    expect(leanCostScope('saas', 'Bootstrapping a SaaS for indie creators')).toBe(true);
    expect(leanCostScope('saas', 'A bootstrap-friendly stack')).toBe(true);
  });

  it('fires on "under $50/month" (and variants without month spacing)', () => {
    expect(leanCostScope('saas', 'Need to stay under $50/month total infra cost')).toBe(true);
    expect(leanCostScope('saas', 'Keep it under $20/mo')).toBe(true);
  });

  it('fires on "tight budget"', () => {
    expect(leanCostScope('saas', 'We have a tight budget — keep tooling minimal')).toBe(true);
  });

  it('fires on "low-cost" and "low cost"', () => {
    expect(leanCostScope('saas', 'Looking for a low-cost stack')).toBe(true);
    expect(leanCostScope('saas', 'We want a low cost launch')).toBe(true);
  });

  it('fires on "indie creator" / "indie hacker" / "indie maker" / bare "indie"', () => {
    expect(leanCostScope('saas', 'A platform for indie creators')).toBe(true);
    expect(leanCostScope('saas', 'Built by an indie hacker for indie hackers')).toBe(true);
    expect(leanCostScope('saas', 'For indie makers')).toBe(true);
    expect(leanCostScope('saas', 'Solo dev / indie project')).toBe(true);
  });

  it('fires on "lean startup" and related "lean X" phrasings', () => {
    expect(leanCostScope('saas', 'A lean startup stack for two-person teams')).toBe(true);
    expect(leanCostScope('saas', 'lean stack please')).toBe(true);
    expect(leanCostScope('saas', 'planning a lean launch')).toBe(true);
  });

  it('fires on "affordable"', () => {
    expect(leanCostScope('saas', 'Need an affordable hosting setup')).toBe(true);
  });

  it('fires on "cheap" / "cheaper" / "cheapest"', () => {
    expect(leanCostScope('saas', 'A cheap automation tool for marketers')).toBe(true);
    expect(leanCostScope('saas', 'Looking for cheaper alternatives to Zapier')).toBe(true);
    expect(leanCostScope('saas', 'The cheapest hosting that works')).toBe(true);
  });

  it('fires on "budget" / "budgeted"', () => {
    expect(leanCostScope('saas', 'Working with a $100/mo budget')).toBe(true);
    expect(leanCostScope('saas', 'Budgeted for one engineer')).toBe(true);
  });

  // Negative cases — confirm the gate doesn't fire on premium prompts.
  it('does NOT fire on a generic SaaS prompt with no cost signal', () => {
    expect(leanCostScope('saas', 'Build a generic SaaS app')).toBe(false);
  });

  it('does NOT fire on enterprise-leaning prompts', () => {
    expect(leanCostScope('saas', 'Build a high-throughput enterprise data platform')).toBe(false);
    expect(leanCostScope('saas', 'Production-grade hosting with SLA guarantees')).toBe(false);
  });

  // Edge case: the goal field comes in with various spellings; the
  // function normalizes it (Phase 6.x pattern), so test the normalization.
  it('handles "personal" variants (case + hyphenation)', () => {
    expect(leanCostScope('Personal', 'no signal')).toBe(true);
    expect(leanCostScope('PERSONAL', 'no signal')).toBe(true);
  });
});

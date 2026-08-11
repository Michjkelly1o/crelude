/**
 * Regression for Round-2 audit § 2.6 — baseline-fill stack-size cap.
 *
 * Vague prompts ("Build a SaaS for indie creators") used to produce
 * 12+ tool stacks that the LLM then justified as if intentional. The
 * cap at 7 keeps the resulting blueprint focused.
 *
 * We test by driving `resolveRequestedToolsRaw` with an empty
 * `requested_tools_raw` — which is the exact code path the route uses
 * for the "Step A returned []" case that flips into baseline-fill.
 */
import { describe, expect, it } from 'vitest';

import { resolveRequestedToolsRaw } from '@/lib/catalog/normalize-stack';

describe('baseline-fill stack-size cap (audit § 2.6)', () => {
  it('produces at most 7 tools for a generic SaaS prompt', () => {
    const { entries } = resolveRequestedToolsRaw([], {
      userPrompt: 'Build a SaaS for indie creators',
      isValidRequest: true,
      extraDropped: [],
    });
    expect(entries.length).toBeLessThanOrEqual(7);
  });

  it('produces at most 7 tools for "automation tool" — another vague prompt class', () => {
    const { entries } = resolveRequestedToolsRaw([], {
      userPrompt: 'Build an automation tool for solo founders',
      isValidRequest: true,
      extraDropped: [],
    });
    expect(entries.length).toBeLessThanOrEqual(7);
  });

  it('returns at least one tool — the cap must not over-prune', () => {
    const { entries } = resolveRequestedToolsRaw([], {
      userPrompt: 'A web app for tracking workouts',
      isValidRequest: true,
      extraDropped: [],
    });
    expect(entries.length).toBeGreaterThan(0);
  });
});

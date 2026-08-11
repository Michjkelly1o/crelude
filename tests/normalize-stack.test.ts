import { describe, expect, it } from 'vitest';

import {
  displayLabelsForRequestedToolsRaw,
  filterRequestedToolsRawAgainstUserPrompt,
  normalizeCanonicalStackFromStepA,
  pruneDroppedToolsCoveredByStack,
  supplementRequestedToolsRawFromPrompt,
} from '@/lib/catalog/normalize-stack';

describe('requested_tools_raw grounding', () => {
  it('supplements Airtable when named in prose but omitted from raw', () => {
    const prompt = 'You must use airtable and Lovable for the UI';
    const out = supplementRequestedToolsRawFromPrompt(prompt, ['Lovable']);
    expect(out.some((x) => x.toLowerCase() === 'airtable')).toBe(true);
  });

  it('long Instagram-style prompt: adds Airtable, strips hallucinated SES', () => {
    const prompt =
      'use airtable, lovable, zapier, n8n, make, lemon squezzy, deepseek AI, supabase, stripe, clerk and supabase auth and auth.js';
    const rawFromModel = [
      'Lovable',
      'Zapier',
      'n8n',
      'make',
      'Lemon Squeezy',
      'DeepSeek AI',
      'Supabase',
      'Stripe',
      'Clerk',
      'Supabase Auth',
      'Auth.js',
      'Amazon SES',
    ];
    const merged = supplementRequestedToolsRawFromPrompt(prompt, rawFromModel);
    const filtered = filterRequestedToolsRawAgainstUserPrompt(prompt, merged);
    expect(filtered.some((x) => /amazon|\bses\b/i.test(x))).toBe(false);
    expect(filtered.some((x) => x.toLowerCase().includes('airtable'))).toBe(true);
  });

  it('drops Amazon SES from raw when user never mentioned it', () => {
    const prompt = 'Use Stripe and Clerk only';
    const out = filterRequestedToolsRawAgainstUserPrompt(prompt, ['Stripe', 'Amazon SES', 'Clerk']);
    expect(out.some((x) => /ses/i.test(x))).toBe(false);
    expect(out).toContain('Stripe');
  });

  it('displayLabels title-cases unknown vendors', () => {
    // Use clearly-fictional vendor names so future catalog growth (e.g. the
    // historical `'airtable'` input now fuzzy-matches to DeepInfra) can't
    // turn this assertion into a moving target. The intent under test is
    // that strings the catalog cannot resolve are surfaced in Title Case.
    const labels = displayLabelsForRequestedToolsRaw(['acmewidgetbox', 'fakevendortool']);
    expect(labels).toContain('Acmewidgetbox');
    expect(labels).toContain('Fakevendortool');
  });

  it('displayLabels dedupes by resolved catalog id (DeepSeek AI vs DeepSeek API)', () => {
    const labels = displayLabelsForRequestedToolsRaw(['DeepSeek AI', 'DeepSeek API', 'deepseek-api']);
    expect(labels).toEqual(['DeepSeek API']);
  });

  it('pruneDroppedToolsCoveredByStack removes synonyms already on stack', () => {
    const pruned = pruneDroppedToolsCoveredByStack(['Airtable', 'Deepseek AI', 'Phantom Co'], [
      ['deepseek-api', 'supabase'],
    ]);
    expect(pruned.map((s) => s.toLowerCase())).toContain('airtable');
    expect(pruned.some((s) => /deepseek/i.test(s))).toBe(false);
    expect(pruned.map((s) => s.toLowerCase())).toContain('phantom co');
  });
});

describe('normalizeCanonicalStackFromStepA', () => {
  it('maps typo vendor string to catalog id via fuzzy/alias', () => {
    const { entries } = normalizeCanonicalStackFromStepA(['lemon squeezey'], {
      userPrompt: 'SaaS with checkout',
      isValidRequest: true,
    });
    expect(entries.some((e) => e === 'lemon-squeezy' || (typeof e === 'object' && e.name?.includes('lemon')))).toBe(
      true
    );
  });

  it('keeps valid catalog ids', () => {
    const { entries } = normalizeCanonicalStackFromStepA(['next-js', 'supabase'], {
      userPrompt: 'blog',
      isValidRequest: true,
    });
    expect(entries).toContain('next-js');
    expect(entries).toContain('supabase');
  });

  it('coerces object with tool id field', () => {
    const { entries } = normalizeCanonicalStackFromStepA([{ id: 'openai-api' }], {
      userPrompt: 'AI app',
      isValidRequest: true,
    });
    expect(entries).toContain('openai-api');
  });

  it('falls back to custom tool for unknown string', () => {
    const { entries } = normalizeCanonicalStackFromStepA(['TotallyUnknownVendorXYZ123'], {
      userPrompt: 'build a thing',
      isValidRequest: true,
    });
    expect(entries.length).toBe(1);
    const e = entries[0];
    expect(typeof e).toBe('object');
    if (typeof e === 'object' && e !== null && 'is_custom' in e) {
      expect(e.is_custom).toBe(true);
      expect(e.name).toContain('TotallyUnknownVendor');
    }
  });

  it('dedupes repeated catalog ids', () => {
    const { entries } = normalizeCanonicalStackFromStepA(['next-js', 'next-js', 'next-js'], {
      userPrompt: 'app',
      isValidRequest: true,
    });
    expect(entries.filter((e) => e === 'next-js').length).toBe(1);
  });

  it('truncates to 32 entries', () => {
    const raw = Array.from({ length: 40 }, (_, i) => `tool-${i}`);
    const { entries } = normalizeCanonicalStackFromStepA(raw, {
      userPrompt: 'big list',
      isValidRequest: true,
    });
    expect(entries.length).toBeLessThanOrEqual(32);
  });

  it('fills baseline when valid request and empty raw stack', () => {
    const { entries } = normalizeCanonicalStackFromStepA([], {
      userPrompt: 'I want a Next.js SaaS with Stripe and Postgres',
      isValidRequest: true,
    });
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((e) => typeof e === 'string' || (typeof e === 'object' && e && 'is_custom' in e))).toBe(true);
  });

  it('does not baseline-fill when request is invalid', () => {
    const { entries } = normalizeCanonicalStackFromStepA([], {
      userPrompt: 'n/a',
      isValidRequest: false,
    });
    expect(entries.length).toBe(0);
  });
});

describe('baseline stack is prompt-aware (2026-08 regression)', () => {
  const idsFor = (prompt: string): string[] => {
    const { entries } = normalizeCanonicalStackFromStepA([], {
      userPrompt: prompt,
      isValidRequest: true,
    });
    return entries.filter((e): e is string => typeof e === 'string');
  };

  const INVENTORY =
    'track my inventory stock, do my business reports, automate my daily task, save all my invoices';
  const NETWORK =
    'save all my network in one place, a dashboard to map my network, and automate message and docs creation so messages send automatically';
  const VIDEO_SUBS =
    'a video course platform where students pay a monthly subscription to watch and we email receipts';

  it('always seeds the mainstream base (frontend + db + auth)', () => {
    const ids = idsFor(INVENTORY);
    expect(ids).toContain('next-js');
    expect(ids).toContain('supabase');
    expect(ids).toContain('clerk');
  });

  it('two different feature prompts produce DIFFERENT stacks (no identical fill)', () => {
    // The old bug: every vendorless prompt collapsed to the same alphabetical
    // core-tool list. These two must diverge.
    expect(idsFor(INVENTORY)).not.toEqual(idsFor(NETWORK));
  });

  it('adds payments ONLY when the prompt signals it', () => {
    // Neither inventory nor network mention paying/subscribing — no payment tool.
    expect(idsFor(INVENTORY)).not.toContain('stripe');
    expect(idsFor(NETWORK)).not.toContain('stripe');
    // The subscription app does get one.
    expect(idsFor(VIDEO_SUBS)).toContain('stripe');
  });

  it('adds automation when the prompt says "automate"', () => {
    expect(idsFor(INVENTORY)).toContain('n8n');
  });
});

/**
 * Unit tests for the AI Prompts schema layer (spec § 7.3-7.4 + § 9.2).
 *
 * Coverage:
 *   - `validateAiPromptPackResponse` — every rule the spec § 7.4 safety
 *     contract names, plus Zod shape drift.
 *   - `parseAiPromptPackCache` — null / corrupt / version-mismatch /
 *     valid paths.
 *   - `buildCacheEntry` — round-trips through the parser.
 */
import { describe, expect, it } from 'vitest';

import {
  AI_PROMPT_PACK_SCHEMA_VERSION,
  buildCacheEntry,
  parseAiPromptPackCache,
  validateAiPromptPackResponse,
} from '@/lib/ai-prompt-pack/schemas';

const ALLOWED = new Set(['stripe', 'next-js', 'supabase', 'custom:Outseta']);

function goodSteps() {
  return [
    {
      category: 'INFRA' as const,
      title: 'Create Stripe account',
      tool_id: 'stripe',
      body: 'Sign up at stripe.com, create a new project, and save the secret + publishable keys to .env.local.',
    },
    {
      category: 'CODE' as const,
      title: 'Wire the Stripe SDK',
      tool_id: 'stripe',
      body: 'Install the stripe package and create a singleton client at lib/stripe.ts that reads STRIPE_SECRET_KEY from process.env.',
    },
    {
      category: 'INFRA' as const,
      title: 'Create Supabase project',
      tool_id: 'supabase',
      body: 'In the Supabase dashboard create a new project. Copy the URL and anon key to .env.local under the public Supabase variables.',
    },
  ];
}

describe('validateAiPromptPackResponse — safety contract (spec § 7.4)', () => {
  it('accepts a well-formed response with allowed tool_ids + INFRA+CODE mix', () => {
    const result = validateAiPromptPackResponse(
      { build_steps: goodSteps() },
      { allowedToolIds: ALLOWED },
    );
    expect(result.ok).toBe(true);
  });

  it('rejects when a step tool_id is NOT in allowedToolIds (hallucination guard)', () => {
    const steps = goodSteps();
    steps[0].tool_id = 'firebase'; // not in allowed set
    const result = validateAiPromptPackResponse(
      { build_steps: steps },
      { allowedToolIds: ALLOWED },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errorSummary).toMatch(/canonical_stack/);
  });

  it('rejects when a step body contains "the LLM"', () => {
    const steps = goodSteps();
    steps[1].body =
      'Generate the Stripe code using the LLM to wire up the webhook handler quickly.';
    const result = validateAiPromptPackResponse(
      { build_steps: steps },
      { allowedToolIds: ALLOWED },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errorSummary).toMatch(/the llm/i);
  });

  it('rejects when a step body contains "catalog"', () => {
    const steps = goodSteps();
    steps[2].body =
      'This step references our catalog for the Supabase setup instructions and runs cleanly.';
    const result = validateAiPromptPackResponse(
      { build_steps: steps },
      { allowedToolIds: ALLOWED },
    );
    expect(result.ok).toBe(false);
  });

  it('rejects when a step body contains "candidate pool"', () => {
    const steps = goodSteps();
    steps[0].body =
      'Pick this option from the candidate pool of payment providers we already filtered for you.';
    const result = validateAiPromptPackResponse(
      { build_steps: steps },
      { allowedToolIds: ALLOWED },
    );
    expect(result.ok).toBe(false);
  });

  it('ALLOWS two consecutive steps sharing tool_id + category (2026-08)', () => {
    // A real build plan legitimately has back-to-back steps on the same tool +
    // category (e.g. several Next.js CODE steps). The old guard hard-failed
    // this and 502'd the generation; it was removed. This must now pass.
    const steps = [
      { category: 'INFRA' as const, title: 'Create the Next.js app', tool_id: 'next-js', body: 'Scaffold a new Next.js project with the app router and set up the base project structure and tsconfig.' },
      { category: 'CODE' as const, title: 'Build the dashboard layout', tool_id: 'next-js', body: 'Create app/layout.tsx and app/page.tsx for the main dashboard shell with the navigation and content area.' },
      { category: 'CODE' as const, title: 'Add the inventory route', tool_id: 'next-js', body: 'Create app/inventory/page.tsx that lists stock items in a table, back-to-back with the previous Next.js CODE step.' },
    ];
    const result = validateAiPromptPackResponse(
      { build_steps: steps },
      { allowedToolIds: ALLOWED },
    );
    expect(result.ok).toBe(true);
  });

  it('allows non-consecutive same-tool-same-category steps (legitimate pattern)', () => {
    // Stripe INFRA at index 0, CODE between, then Stripe INFRA again at index 2.
    const steps = [
      goodSteps()[0], // INFRA stripe
      goodSteps()[1], // CODE stripe
      {
        category: 'INFRA' as const,
        title: 'Set up Stripe webhook endpoint',
        tool_id: 'stripe',
        body: 'In the Stripe dashboard register a webhook endpoint pointing at /api/webhooks/stripe for the events you care about.',
      },
    ];
    const result = validateAiPromptPackResponse(
      { build_steps: steps },
      { allowedToolIds: ALLOWED },
    );
    expect(result.ok).toBe(true);
  });

  it('rejects when there is no INFRA step', () => {
    // Use distinct tool_ids per step so the all-CODE mapping doesn't
    // accidentally trip the consecutive-step repetition guard first.
    const allCode = [
      { category: 'CODE' as const, title: 'Wire Stripe', tool_id: 'stripe', body: 'Install the stripe package and wire the SDK at lib/stripe.ts using STRIPE_SECRET_KEY from env.' },
      { category: 'CODE' as const, title: 'Wire Next page', tool_id: 'next-js', body: 'Create a checkout page at app/checkout/page.tsx that renders the Stripe Elements component for client-side payment.' },
      { category: 'CODE' as const, title: 'Wire Supabase', tool_id: 'supabase', body: 'Create the server-only Supabase client in lib/supabase/server.ts using @supabase/ssr with the env vars.' },
    ];
    const result = validateAiPromptPackResponse(
      { build_steps: allCode },
      { allowedToolIds: ALLOWED },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errorSummary).toMatch(/INFRA/);
  });

  it('rejects when there is no CODE step', () => {
    const allInfra = [
      { category: 'INFRA' as const, title: 'Create Stripe account', tool_id: 'stripe', body: 'Sign up at stripe.com, save secret + publishable keys to env.local with STRIPE_ prefix for both keys.' },
      { category: 'INFRA' as const, title: 'Set Next.js env vars', tool_id: 'next-js', body: 'In Vercel project settings, add the NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY to all environments before deploy.' },
      { category: 'INFRA' as const, title: 'Create Supabase project', tool_id: 'supabase', body: 'In the Supabase dashboard create a new project. Copy the URL and keys to env.local under the SUPABASE_ prefix.' },
    ];
    const result = validateAiPromptPackResponse(
      { build_steps: allInfra },
      { allowedToolIds: ALLOWED },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errorSummary).toMatch(/CODE/);
  });

  it('rejects empty build_steps', () => {
    expect(
      validateAiPromptPackResponse({ build_steps: [] }, { allowedToolIds: ALLOWED }).ok,
    ).toBe(false);
  });

  it('rejects > 20 build_steps', () => {
    const longList = Array.from({ length: 21 }, (_, i) => ({
      category: (i % 2 === 0 ? 'INFRA' : 'CODE') as 'INFRA' | 'CODE',
      title: `Step ${i + 1}`,
      tool_id: i % 2 === 0 ? 'stripe' : 'next-js',
      body: `Body text for step ${i + 1}, padded enough to exceed the 50-character minimum on this rule.`,
    }));
    const result = validateAiPromptPackResponse(
      { build_steps: longList },
      { allowedToolIds: ALLOWED },
    );
    expect(result.ok).toBe(false);
  });

  it('rejects step body shorter than 50 chars', () => {
    const steps = goodSteps();
    steps[0].body = 'Too short.';
    expect(
      validateAiPromptPackResponse({ build_steps: steps }, { allowedToolIds: ALLOWED }).ok,
    ).toBe(false);
  });

  it('rejects step body longer than 1400 chars', () => {
    const steps = goodSteps();
    steps[0].body = 'x'.repeat(1401);
    expect(
      validateAiPromptPackResponse({ build_steps: steps }, { allowedToolIds: ALLOWED }).ok,
    ).toBe(false);
  });

  it('rejects an invalid category', () => {
    expect(
      validateAiPromptPackResponse(
        {
          build_steps: [
            { ...goodSteps()[0], category: 'SETUP' },
            goodSteps()[1],
            goodSteps()[2],
          ],
        },
        { allowedToolIds: ALLOWED },
      ).ok,
    ).toBe(false);
  });

  it('rejects null / non-object inputs', () => {
    expect(
      validateAiPromptPackResponse(null, { allowedToolIds: ALLOWED }).ok,
    ).toBe(false);
    expect(
      validateAiPromptPackResponse('not-an-object', { allowedToolIds: ALLOWED }).ok,
    ).toBe(false);
  });

  it('passes through allowed custom: tool_ids', () => {
    const steps = goodSteps();
    steps[0].tool_id = 'custom:Outseta';
    steps[0].title = 'Set up Outseta';
    const result = validateAiPromptPackResponse(
      { build_steps: steps },
      { allowedToolIds: ALLOWED },
    );
    expect(result.ok).toBe(true);
  });
});

describe('parseAiPromptPackCache — L2 read-side parser', () => {
  function freshEntry() {
    return buildCacheEntry({
      markdown: '# Build plan\n\n> Disclaimer: ...\n\n## Steps',
      matchedConventionLockId: 'next-supabase-clerk-stripe-resend',
      generatedAt: '2026-06-11T00:00:00.000Z',
    });
  }

  it('returns null for null / undefined', () => {
    expect(parseAiPromptPackCache(null)).toBeNull();
    expect(parseAiPromptPackCache(undefined)).toBeNull();
  });

  it('returns null for non-object / corrupt input', () => {
    expect(parseAiPromptPackCache('not-an-object')).toBeNull();
    expect(parseAiPromptPackCache(42)).toBeNull();
    expect(parseAiPromptPackCache([])).toBeNull();
    expect(parseAiPromptPackCache({ markdown: 'no-version-field' })).toBeNull();
  });

  it('recovers a valid entry', () => {
    const entry = freshEntry();
    expect(parseAiPromptPackCache(entry)).toEqual(entry);
  });

  it('returns null when schema_version mismatches', () => {
    const stale = { ...freshEntry(), schema_version: 99 };
    expect(parseAiPromptPackCache(stale)).toBeNull();
  });

  it('returns null when matched_convention_lock_id is the wrong type', () => {
    const wrong = { ...freshEntry(), matched_convention_lock_id: 42 };
    expect(parseAiPromptPackCache(wrong)).toBeNull();
  });

  it('returns null when markdown is empty', () => {
    const wrong = { ...freshEntry(), markdown: '' };
    expect(parseAiPromptPackCache(wrong)).toBeNull();
  });

  it('round-trip — buildCacheEntry produces parseable output', () => {
    const entry = freshEntry();
    expect(entry.schema_version).toBe(AI_PROMPT_PACK_SCHEMA_VERSION);
    expect(entry.matched_convention_lock_id).toBe('next-supabase-clerk-stripe-resend');
    expect(parseAiPromptPackCache(entry)).toEqual(entry);
  });

  it('round-trip with null lock id', () => {
    const entry = buildCacheEntry({
      markdown: '# Plan',
      matchedConventionLockId: null,
      generatedAt: '2026-06-11T00:00:00.000Z',
    });
    expect(entry.matched_convention_lock_id).toBeNull();
    expect(parseAiPromptPackCache(entry)).toEqual(entry);
  });
});

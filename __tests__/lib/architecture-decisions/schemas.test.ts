/**
 * Unit tests for the schema layer of the Architecture Decision Records
 * feature:
 *   - `validateArchitectureDecisionsResponse` — spec § 7.4 safety contract.
 *     Closes "LLM invents a tool id outside the candidate pool" / "LLM
 *     returns a tool id that doesn't exist in the live catalog" /
 *     "LLM emits duplicate picks" / Zod shape drift.
 *   - `parseArchitectureDecisionsCache` — L2 read-side parser. Tolerant
 *     to per-entry corruption (one bad entry doesn't poison the rest)
 *     and to schema-version mismatches.
 *
 * These are the highest-risk pieces of the cache integrity contract —
 * the L2 column never persists data that fails them, and stale entries
 * never replace fresh L3 results.
 */
import { describe, expect, it } from 'vitest';

import { ARCHITECTURE_DECISIONS_SCHEMA_VERSION } from '@/lib/catalog/architecture-decisions';
import {
  buildCacheEntry,
  parseArchitectureDecisionsCache,
  validateArchitectureDecisionsResponse,
} from '@/lib/architecture-decisions/schemas';

const POOL = ['lemon-squeezy', 'paddle', 'mollie', 'braintree'];
const CATALOG = new Set([...POOL, 'stripe', 'next-js', 'supabase']);

const validResponse = {
  picks: [
    {
      tool_id: 'lemon-squeezy',
      tradeoff: 'Simpler tax handling for digital products like courses or ebooks.',
    },
    {
      tool_id: 'paddle',
      tradeoff: 'Merchant-of-record coverage in more countries for global launches.',
    },
  ],
};

describe('validateArchitectureDecisionsResponse — safety contract (spec § 7.4)', () => {
  it('accepts a well-formed response with all picks in the pool', () => {
    const result = validateArchitectureDecisionsResponse(validResponse, {
      candidatePool: POOL,
      catalogIdSet: CATALOG,
    });
    expect(result.ok).toBe(true);
  });

  it('rejects when a pick is NOT in the candidate pool (hallucination guard)', () => {
    const result = validateArchitectureDecisionsResponse(
      {
        picks: [
          { tool_id: 'stripe', tradeoff: 'Already in stack, the LLM should never pick this.' },
        ],
      },
      { candidatePool: POOL, catalogIdSet: CATALOG },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errorSummary).toMatch(/CANDIDATE_POOL/);
    }
  });

  it('rejects when a pick exists in the pool but NOT in the live catalog (defense in depth)', () => {
    const drifted = new Set(POOL.filter((id) => id !== 'lemon-squeezy'));
    const result = validateArchitectureDecisionsResponse(validResponse, {
      candidatePool: POOL,
      catalogIdSet: drifted,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errorSummary).toMatch(/live catalog/);
    }
  });

  it('rejects duplicate picks', () => {
    const result = validateArchitectureDecisionsResponse(
      {
        picks: [
          { tool_id: 'lemon-squeezy', tradeoff: 'Simpler tax for digital products like courses.' },
          { tool_id: 'lemon-squeezy', tradeoff: 'Same tool, different sentence to dodge dedupe.' },
        ],
      },
      { candidatePool: POOL, catalogIdSet: CATALOG },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errorSummary).toMatch(/duplicate/);
    }
  });

  it('rejects an empty picks array (spec § 7.4: 1-4 entries required)', () => {
    const result = validateArchitectureDecisionsResponse(
      { picks: [] },
      { candidatePool: POOL, catalogIdSet: CATALOG },
    );
    expect(result.ok).toBe(false);
  });

  it('rejects a picks array longer than 4', () => {
    const result = validateArchitectureDecisionsResponse(
      {
        picks: [
          { tool_id: 'lemon-squeezy', tradeoff: 'A real tradeoff sentence, 1.' },
          { tool_id: 'paddle', tradeoff: 'A real tradeoff sentence, 2.' },
          { tool_id: 'mollie', tradeoff: 'A real tradeoff sentence, 3.' },
          { tool_id: 'braintree', tradeoff: 'A real tradeoff sentence, 4.' },
          { tool_id: 'stripe', tradeoff: 'A 5th pick which violates the cap.' },
        ],
      },
      { candidatePool: POOL, catalogIdSet: CATALOG },
    );
    expect(result.ok).toBe(false);
  });

  it('rejects tradeoff strings under 20 characters (terse non-answer guard)', () => {
    const result = validateArchitectureDecisionsResponse(
      {
        picks: [{ tool_id: 'lemon-squeezy', tradeoff: 'Cheaper.' }],
      },
      { candidatePool: POOL, catalogIdSet: CATALOG },
    );
    expect(result.ok).toBe(false);
  });

  it('rejects tradeoff strings over 120 characters (1-line constraint)', () => {
    const result = validateArchitectureDecisionsResponse(
      {
        picks: [
          {
            tool_id: 'lemon-squeezy',
            tradeoff: 'x'.repeat(121),
          },
        ],
      },
      { candidatePool: POOL, catalogIdSet: CATALOG },
    );
    expect(result.ok).toBe(false);
  });

  it('rejects shapes that are missing required fields', () => {
    expect(
      validateArchitectureDecisionsResponse(
        { picks: [{ tool_id: 'lemon-squeezy' }] },
        { candidatePool: POOL, catalogIdSet: CATALOG },
      ).ok,
    ).toBe(false);
    expect(
      validateArchitectureDecisionsResponse(
        { picks: [{ tradeoff: 'Some tradeoff sentence that meets the length minimum.' }] },
        { candidatePool: POOL, catalogIdSet: CATALOG },
      ).ok,
    ).toBe(false);
    expect(
      validateArchitectureDecisionsResponse(
        null,
        { candidatePool: POOL, catalogIdSet: CATALOG },
      ).ok,
    ).toBe(false);
  });
});

describe('parseArchitectureDecisionsCache — L2 read-side parser', () => {
  function freshEntry(overrides: Partial<Record<string, unknown>> = {}) {
    return buildCacheEntry({
      alternatives: [
        {
          tool_id: 'lemon-squeezy',
          display_name: 'Lemon Squeezy',
          tradeoff: 'Simpler tax handling for digital products like courses or ebooks.',
          docs_url: 'https://lemonsqueezy.com/docs',
        },
      ],
      generatedAt: '2026-06-10T00:00:00.000Z',
      ...overrides,
    });
  }

  it('returns null for null / undefined input', () => {
    expect(parseArchitectureDecisionsCache(null)).toBeNull();
    expect(parseArchitectureDecisionsCache(undefined)).toBeNull();
  });

  it('returns null when the input is not an object (corrupt column)', () => {
    expect(parseArchitectureDecisionsCache('not-an-object')).toBeNull();
    expect(parseArchitectureDecisionsCache(42)).toBeNull();
    expect(parseArchitectureDecisionsCache(['array', 'not-allowed'])).toBeNull();
  });

  it('returns an empty record when the column is an empty object', () => {
    // Treated as "no entries cached yet", distinguishable from the
    // null/corrupt path which forces a regen.
    expect(parseArchitectureDecisionsCache({})).toEqual({});
  });

  it('recovers a valid entry', () => {
    const entry = freshEntry();
    const cache = parseArchitectureDecisionsCache({ stripe: entry });
    expect(cache).not.toBeNull();
    expect(cache?.stripe).toEqual(entry);
  });

  it('filters out entries whose schema_version does not match the current version', () => {
    const valid = freshEntry();
    const stale = { ...valid, schema_version: 999 };
    const cache = parseArchitectureDecisionsCache({
      stripe: valid,
      'lemon-squeezy': stale,
    });
    expect(cache).not.toBeNull();
    expect(cache?.stripe).toEqual(valid);
    expect(cache?.['lemon-squeezy']).toBeUndefined();
  });

  it('filters out corrupt entries while keeping intact ones', () => {
    const valid = freshEntry();
    const cache = parseArchitectureDecisionsCache({
      stripe: valid,
      'lemon-squeezy': { totally: 'wrong', shape: true },
      paddle: null,
    });
    expect(cache).not.toBeNull();
    expect(Object.keys(cache ?? {})).toEqual(['stripe']);
  });

  it('returns null when nothing recovers AND the column had entries (so the route Sentry-logs)', () => {
    const cache = parseArchitectureDecisionsCache({
      stripe: { broken: true },
      paddle: { also: 'broken' },
    });
    expect(cache).toBeNull();
  });

  it('round-trip — buildCacheEntry produces output parseable by parseArchitectureDecisionsCache', () => {
    const entry = freshEntry();
    expect(entry.schema_version).toBe(ARCHITECTURE_DECISIONS_SCHEMA_VERSION);
    const cache = parseArchitectureDecisionsCache({ stripe: entry });
    expect(cache?.stripe).toEqual(entry);
  });
});

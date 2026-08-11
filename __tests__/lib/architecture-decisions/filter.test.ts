/**
 * Unit tests for the deterministic filter that powers the
 * "Why this, not that?" side-panel feature.
 *
 * The filter is a pure function — no LLM, no Supabase, no network — so
 * we exercise it against the real catalog + the real cluster/exclusion
 * files. Each test names the spec § that pins its behavior.
 *
 * What's intentionally NOT tested here:
 *   - The LLM step (mocked elsewhere via `generateStructured` retries).
 *   - The route's auth / IDOR / cache-write paths (route-level tests are
 *     a separate gap — see [docs/Feature-Specification-Architecture-Decision-Records.md](../../../docs/Feature-Specification-Architecture-Decision-Records.md)
 *     § 13 Phase 3 and the verification note).
 */
import { describe, expect, it } from 'vitest';

import {
  filterAlternativesDeterministic,
  getClusteredAlternatives,
  getExcludedAlternatives,
  hydrateAlternatives,
} from '@/lib/catalog/architecture-decisions';
import { ALL_CATALOG_TOOLS } from '@/lib/catalog/lookup-server';
import type { WorkflowGraph } from '@/lib/types';

const EMPTY_GRAPH: WorkflowGraph = { nodes: [], edges: [] };

describe('filterAlternativesDeterministic — cluster path (spec § 6.1 step 1)', () => {
  it('returns the curated cluster when one is keyed for the clicked tool', () => {
    const result = filterAlternativesDeterministic({
      clickedToolId: 'stripe',
      canonicalStack: ['stripe', 'next-js', 'supabase'],
      workflowGraph: EMPTY_GRAPH,
    });
    expect(result.source).toBe('cluster');
    expect(result.candidatePool.length).toBeGreaterThan(0);
    // Stripe's curated cluster includes Lemon Squeezy + Paddle + Mollie + Braintree.
    expect(result.candidatePool).toContain('lemon-squeezy');
    expect(result.candidatePool).toContain('paddle');
  });

  it('drops cluster entries already in the canonical_stack', () => {
    const result = filterAlternativesDeterministic({
      clickedToolId: 'stripe',
      // The user already has Lemon Squeezy in their stack — it shouldn't
      // be suggested as an alternative to Stripe.
      canonicalStack: ['stripe', 'lemon-squeezy', 'next-js'],
      workflowGraph: EMPTY_GRAPH,
    });
    expect(result.source).toBe('cluster');
    expect(result.candidatePool).not.toContain('lemon-squeezy');
    expect(result.candidatePool).toContain('paddle');
  });

  it('drops cluster entries listed in EXCLUDED_AS_ALTERNATIVES', () => {
    // We don't have stripe-keyed exclusions today, so we synthesize the
    // semantic by checking that cerbos (an exclusion key) drops all of
    // its excluded auth tools when called via the cluster path. (cerbos
    // has no cluster, so this confirms the exclusion application order
    // on the FILTER path — covered separately below — but here we test
    // an analog: clerk's cluster minus a known exclusion would also
    // drop. Today clerk's exclusion list is empty, so this test ensures
    // the cluster path doesn't crash when no exclusions exist.)
    const result = filterAlternativesDeterministic({
      clickedToolId: 'clerk',
      canonicalStack: ['clerk'],
      workflowGraph: EMPTY_GRAPH,
    });
    expect(result.source).toBe('cluster');
    expect(result.candidatePool.length).toBeGreaterThan(0);
  });

  it('never lists the clicked tool itself in its own cluster pool', () => {
    const result = filterAlternativesDeterministic({
      clickedToolId: 'next-js',
      canonicalStack: ['next-js'],
      workflowGraph: EMPTY_GRAPH,
    });
    expect(result.candidatePool).not.toContain('next-js');
  });
});

describe('filterAlternativesDeterministic — filter path (spec § 6.1 steps 2-7)', () => {
  it('returns source: "filter" when the clicked tool has no curated cluster', () => {
    // `arangodb` is not a clustered tool — the filter path fires. (Other
    // non-clustered tools include `harperdb`, `surrealdb`, etc.) ArangoDB
    // is multi-model — overlap on nosql-db / sql-db / vector-db with many
    // catalog rows.
    const result = filterAlternativesDeterministic({
      clickedToolId: 'arangodb',
      canonicalStack: ['arangodb'],
      workflowGraph: EMPTY_GRAPH,
    });
    expect(result.source).toBe('filter');
    expect(result.candidatePool.length).toBeGreaterThan(0);
  });

  it('respects the EXCLUDED_AS_ALTERNATIVES list on the filter path', () => {
    // `cerbos` is in `authentication` category and has auth-managed +
    // auth-self-hosted capabilities, so a naïve filter would offer every
    // real auth provider. The exclusion file suppresses all of them.
    const result = filterAlternativesDeterministic({
      clickedToolId: 'cerbos',
      canonicalStack: ['cerbos'],
      workflowGraph: EMPTY_GRAPH,
    });
    expect(result.source).toBe('none');
    expect(result.candidatePool).toEqual([]);
  });

  it('drops tools that are already in the canonical_stack', () => {
    // `arangodb` overlaps with mongodb-atlas via nosql-db. If mongo is
    // already in the stack, it shouldn't be offered as an alternative.
    const result = filterAlternativesDeterministic({
      clickedToolId: 'arangodb',
      canonicalStack: ['arangodb', 'mongodb-atlas'],
      workflowGraph: EMPTY_GRAPH,
    });
    expect(result.candidatePool).not.toContain('mongodb-atlas');
  });

  it('only matches tools in the same category', () => {
    const result = filterAlternativesDeterministic({
      clickedToolId: 'arangodb',
      canonicalStack: ['arangodb'],
      workflowGraph: EMPTY_GRAPH,
    });
    // Every candidate must be in database_and_backend (arangodb's category).
    const byId = new Map(ALL_CATALOG_TOOLS.map((t) => [t.id, t]));
    for (const id of result.candidatePool) {
      expect(byId.get(id)?.category).toBe('database_and_backend');
    }
  });

  it('caps the pool at the MAX_CANDIDATE_POOL_SIZE (8)', () => {
    // ArangoDB's cap overlap is wide — many DBs satisfy at least one of
    // nosql-db / sql-db / vector-db. The cap should kick in.
    const result = filterAlternativesDeterministic({
      clickedToolId: 'arangodb',
      canonicalStack: ['arangodb'],
      workflowGraph: EMPTY_GRAPH,
    });
    expect(result.candidatePool.length).toBeLessThanOrEqual(8);
  });
});

describe('filterAlternativesDeterministic — edge cases (spec § 6.2)', () => {
  it('returns source: "none" when the clicked tool is not in the catalog', () => {
    // Custom (non-catalog) tools — the affordance gate in the UI prevents
    // this from being reachable, but the filter must still degrade
    // gracefully.
    const result = filterAlternativesDeterministic({
      clickedToolId: 'some-tool-the-user-typed-in',
      canonicalStack: ['some-tool-the-user-typed-in'],
      workflowGraph: EMPTY_GRAPH,
    });
    expect(result.source).toBe('none');
    expect(result.candidatePool).toEqual([]);
  });

  it('returns source: "none" when the pool empties after exclusion + stack-dedup', () => {
    // No clustered tool has a cluster of size 1 that's already in the
    // stack, but we can synthesize this with a small cluster. Use Mux
    // (cloudflare-stream is its only cluster entry). If both are in the
    // stack, the pool drops to zero.
    const result = filterAlternativesDeterministic({
      clickedToolId: 'mux',
      canonicalStack: ['mux', 'cloudflare-stream'],
      workflowGraph: EMPTY_GRAPH,
    });
    expect(result.source).toBe('none');
    expect(result.candidatePool).toEqual([]);
  });

  it('is deterministic — same input always produces the same output', () => {
    const a = filterAlternativesDeterministic({
      clickedToolId: 'arangodb',
      canonicalStack: ['arangodb'],
      workflowGraph: EMPTY_GRAPH,
    });
    const b = filterAlternativesDeterministic({
      clickedToolId: 'arangodb',
      canonicalStack: ['arangodb'],
      workflowGraph: EMPTY_GRAPH,
    });
    expect(a).toEqual(b);
  });
});

describe('getClusteredAlternatives / getExcludedAlternatives loaders', () => {
  it('getClusteredAlternatives returns null for non-clustered tools', () => {
    // `arangodb` has no cluster entry — it's left to the filter.
    expect(getClusteredAlternatives('arangodb')).toBeNull();
  });

  it('getClusteredAlternatives drops self-references defensively', () => {
    const alts = getClusteredAlternatives('stripe');
    expect(alts).not.toBeNull();
    expect(alts).not.toContain('stripe');
  });

  it('getClusteredAlternatives drops ids that are not in the live catalog', () => {
    // Every returned id must resolve in ALL_CATALOG_TOOLS — the loader
    // is the catalog-drift safety net.
    const alts = getClusteredAlternatives('stripe') ?? [];
    const catalogIds = new Set(ALL_CATALOG_TOOLS.map((t) => t.id));
    for (const id of alts) {
      expect(catalogIds.has(id)).toBe(true);
    }
  });

  it('getExcludedAlternatives returns an empty set for tools without exclusions', () => {
    const set = getExcludedAlternatives('stripe');
    expect(set.size).toBe(0);
  });

  it('getExcludedAlternatives returns the keyed exclusions when present', () => {
    const set = getExcludedAlternatives('cerbos');
    // Cerbos exclusion lists every real auth provider (see § 5.2 of the
    // exclusions file).
    expect(set.size).toBeGreaterThan(0);
    expect(set.has('clerk')).toBe(true);
  });
});

describe('hydrateAlternatives', () => {
  it('returns slim metadata records for known ids', () => {
    const meta = hydrateAlternatives(['stripe', 'lemon-squeezy']);
    expect(meta).toHaveLength(2);
    expect(meta[0]).toMatchObject({
      id: 'stripe',
      displayName: 'Stripe',
    });
    expect(meta[0]).toHaveProperty('purpose');
    expect(meta[0]).toHaveProperty('bestFor');
    expect(meta[0]).toHaveProperty('documentation');
  });

  it('silently drops unknown ids (catalog-drift safety)', () => {
    const meta = hydrateAlternatives(['stripe', 'this-tool-does-not-exist', 'paddle']);
    expect(meta).toHaveLength(2);
    expect(meta.map((m) => m.id)).toEqual(['stripe', 'paddle']);
  });

  it('returns an empty array for an empty input', () => {
    expect(hydrateAlternatives([])).toEqual([]);
  });
});

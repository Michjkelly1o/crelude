/**
 * Integrity tests for the hand-curated relationship-metadata files
 * that back the Architecture Decision Records feature:
 *   - `lib/catalog/comparison-clusters.ts` — keyed clusters
 *   - `lib/catalog/excluded-alternatives.ts` — false-positive suppression
 *
 * These tests turn catalog drift (entries pointing at tool ids that have
 * been renamed or removed in Supabase + `npm run sync-catalog`) into a CI
 * break instead of silent data rot — orphan ids would otherwise drop
 * quietly via the read-side loader's defensive filter.
 *
 * See [docs/Feature-Specification-Architecture-Decision-Records.md](../../../docs/Feature-Specification-Architecture-Decision-Records.md)
 * § 5.1-5.2 and § 14 acceptance criterion #9.
 */
import { describe, expect, it } from 'vitest';

import { COMPARISON_CLUSTERS } from '@/lib/catalog/comparison-clusters';
import { EXCLUDED_AS_ALTERNATIVES } from '@/lib/catalog/excluded-alternatives';
import { ALL_CATALOG_TOOLS } from '@/lib/catalog/lookup-server';

const CATALOG_ID_SET = new Set(ALL_CATALOG_TOOLS.map((t) => t.id));

describe('comparison-clusters.ts — integrity', () => {
  it('every key resolves to a real catalog id', () => {
    const orphans: string[] = [];
    for (const key of Object.keys(COMPARISON_CLUSTERS)) {
      if (!CATALOG_ID_SET.has(key)) orphans.push(key);
    }
    expect(orphans).toEqual([]);
  });

  it('every alternative id resolves to a real catalog id', () => {
    const orphans: Array<{ key: string; alt: string }> = [];
    for (const [key, alts] of Object.entries(COMPARISON_CLUSTERS)) {
      for (const alt of alts) {
        if (!CATALOG_ID_SET.has(alt)) orphans.push({ key, alt });
      }
    }
    expect(orphans).toEqual([]);
  });

  it('no tool lists itself as its own alternative (self-reference)', () => {
    const selfRefs: string[] = [];
    for (const [key, alts] of Object.entries(COMPARISON_CLUSTERS)) {
      if (alts.includes(key)) selfRefs.push(key);
    }
    expect(selfRefs).toEqual([]);
  });

  it('no cluster entry contains duplicates within its alternative list', () => {
    const dupes: Array<{ key: string; alt: string }> = [];
    for (const [key, alts] of Object.entries(COMPARISON_CLUSTERS)) {
      const seen = new Set<string>();
      for (const alt of alts) {
        if (seen.has(alt)) dupes.push({ key, alt });
        seen.add(alt);
      }
    }
    expect(dupes).toEqual([]);
  });

  it('coverage stays at or above ~50% of the catalog (smoke test against the ~70% spec target)', () => {
    // Spec § 4.1 targets ~70% coverage; we leave headroom below for
    // intentional pruning of speculative entries. This guards against
    // accidental wholesale deletion of the cluster file (which would
    // silently degrade the feature to filter-only).
    const referenced = new Set<string>();
    for (const [key, alts] of Object.entries(COMPARISON_CLUSTERS)) {
      referenced.add(key);
      for (const alt of alts) referenced.add(alt);
    }
    const coverage = referenced.size / CATALOG_ID_SET.size;
    expect(coverage).toBeGreaterThan(0.5);
  });
});

describe('excluded-alternatives.ts — integrity', () => {
  it('every key resolves to a real catalog id', () => {
    const orphans: string[] = [];
    for (const key of Object.keys(EXCLUDED_AS_ALTERNATIVES)) {
      if (!CATALOG_ID_SET.has(key)) orphans.push(key);
    }
    expect(orphans).toEqual([]);
  });

  it('every excluded id resolves to a real catalog id', () => {
    const orphans: Array<{ key: string; excluded: string }> = [];
    for (const [key, excluded] of Object.entries(EXCLUDED_AS_ALTERNATIVES)) {
      for (const id of excluded) {
        if (!CATALOG_ID_SET.has(id)) orphans.push({ key, excluded: id });
      }
    }
    expect(orphans).toEqual([]);
  });

  it('no tool excludes itself', () => {
    const selfRefs: string[] = [];
    for (const [key, excluded] of Object.entries(EXCLUDED_AS_ALTERNATIVES)) {
      if (excluded.includes(key)) selfRefs.push(key);
    }
    expect(selfRefs).toEqual([]);
  });

  it('no exclusion entry contains duplicates within its list', () => {
    const dupes: Array<{ key: string; alt: string }> = [];
    for (const [key, excluded] of Object.entries(EXCLUDED_AS_ALTERNATIVES)) {
      const seen = new Set<string>();
      for (const id of excluded) {
        if (seen.has(id)) dupes.push({ key, alt: id });
        seen.add(id);
      }
    }
    expect(dupes).toEqual([]);
  });

  it('exclusion keys do NOT overlap with cluster keys (dead entries)', () => {
    // An exclusion keyed on a clustered tool is dead weight — the
    // cluster path short-circuits the filter, and the filter's
    // exclusions never fire on the cluster path. (The cluster path
    // also applies exclusions, but if you have a curated cluster for
    // tool X, hand-edit X's cluster to drop the unwanted ids
    // directly rather than maintain two files.)
    const overlap: string[] = [];
    const clusterKeys = new Set(Object.keys(COMPARISON_CLUSTERS));
    for (const key of Object.keys(EXCLUDED_AS_ALTERNATIVES)) {
      if (clusterKeys.has(key)) overlap.push(key);
    }
    expect(overlap).toEqual([]);
  });
});

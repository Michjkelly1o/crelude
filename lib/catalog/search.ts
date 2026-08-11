/**
 * Catalog fuzzy matching for single vendor strings.
 *
 * `fuzzyMatchCatalogTool` resolves one user-typed vendor name (with typos /
 * spacing) to a catalog tool. Used by `lib/catalog/normalize-stack.ts` when
 * resolving Step A's `requested_tools_raw`.
 *
 * (The old `searchTopTools` keyword-ranking path was removed in the 2026-08
 * stack-selection fix — the baseline stack is now built by capability
 * detection in `normalize-stack.ts`, not fuzzy catalog search.)
 */
import Fuse from 'fuse.js';
import { ALL_CATALOG_TOOLS } from './data';
import type { CatalogTool } from './types';

const FUSE_KEYS = [
  { name: 'displayName', weight: 2.5 },
  { name: 'tags', weight: 2.0 },
  { name: 'capabilities', weight: 1.6 },
  { name: 'ruleProfiles', weight: 1.2 },
  { name: 'category', weight: 1.5 },
  { name: 'bestFor', weight: 1.0 },
  { name: 'purpose', weight: 1.0 },
];

/** Slightly looser Fuse instance for single-mention resolution (normalize-stack). */
const fuseFuzzy = new Fuse(ALL_CATALOG_TOOLS, {
  keys: FUSE_KEYS,
  threshold: 0.48,
  ignoreLocation: true,
  useExtendedSearch: true,
  includeScore: true,
});

/**
 * Best-effort fuzzy match for one vendor string (typos, spacing). Returns null when confidence is low or ambiguous.
 */
export function fuzzyMatchCatalogTool(query: string): CatalogTool | null {
  const q = query.trim();
  if (q.length < 2) return null;
  const results = fuseFuzzy.search(q, { limit: 5 });
  if (!results.length) return null;
  const top = results[0];
  const sc = top.score ?? 1;
  if (sc > 0.42) return null;
  if (results.length >= 2) {
    const sc2 = results[1].score ?? 1;
    const id0 = top.item.id;
    const id1 = results[1].item.id;
    if (id0 !== id1 && Math.abs(sc - sc2) < 0.008) {
      const pick = [top.item, results[1].item].sort((a, b) => a.id.localeCompare(b.id))[0];
      return pick;
    }
  }
  return top.item;
}

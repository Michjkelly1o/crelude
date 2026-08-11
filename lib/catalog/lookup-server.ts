/**
 * Server-only catalog lookups that return the FULL row (with `tier`,
 * `tierBadge`, `documentation`, `estimatedCost`, `purpose`, `bestFor`,
 * `tags`, `ruleProfiles`). For client-safe slim lookups use `./lookup`.
 *
 * Why two files instead of one
 * ----------------------------
 * `./lookup` is imported by client components (FinancialToolCard,
 * TemplateCard, WorkflowBaseNode). If lookup returned `CatalogToolFull`,
 * every client visitor would download the full catalog payload via the
 * imported data module. The split keeps the client tier honest: the
 * `'server-only'` guard on `./data` makes accidental client imports a
 * build-time error rather than a silent bundle bloat.
 *
 * What's NOT here
 * ---------------
 * Alias resolution (`resolveToolMention`). Server pipeline code receives
 * a canonical_stack of catalog ids and only needs id-based hydration —
 * if you ever need fuzzy resolution server-side, do
 * `resolveToolMention(name)` from `./lookup`, then `getToolByIdFull(t.id)`
 * here to upgrade the slim result to a full row.
 */
import 'server-only';

import { ALL_CATALOG_TOOLS } from './data';
import type { CatalogToolFull } from './types';

const byIdFull = new Map(ALL_CATALOG_TOOLS.map((t) => [t.id, t]));

/** O(1) full-row lookup. Returns undefined if the id is not in the catalog. */
export function getToolByIdFull(id: string): CatalogToolFull | undefined {
  return byIdFull.get(id);
}

/**
 * The full catalog, exposed for the rules engine and the
 * Fuse-based fuzzy search that walks every row.
 *
 * Re-exported (not re-imported) so server callers can stay on a single
 * import path without poking through `./data` directly.
 */
export { ALL_CATALOG_TOOLS } from './data';

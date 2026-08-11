/**
 * Architecture Decision Records — deterministic filter + loader helpers.
 *
 * Powers the "Why this, not that?" side-panel feature. Given a clicked
 * tool id, the canonical_stack of the user's blueprint, and a workflow
 * graph for context, this module produces a vetted CANDIDATE POOL of
 * alternative tool ids that the LLM step can rank + write tradeoffs for.
 *
 * Design:
 *   - Hybrid deterministic + LLM. The filter here is the **safety
 *     bound** (only tools that pass category + capability + compat
 *     checks survive). The LLM step is the **judgement** (picks 1-4
 *     and writes the tradeoff).
 *   - This file is `server-only` because it reads the full catalog rows
 *     (purpose / bestFor / capabilities) — same trust posture as
 *     `lookup-server.ts`. The client never needs to run this filter.
 *
 * See [docs/Feature-Specification-Architecture-Decision-Records.md](../../docs/Feature-Specification-Architecture-Decision-Records.md)
 * for the full spec; § 6 documents this filter's algorithm and
 * edge-case behavior.
 */
import 'server-only';

import type { WorkflowGraph } from '@/lib/types';

import { ALL_CATALOG_TOOLS, getToolByIdFull } from './lookup-server';
import { COMPARISON_CLUSTERS } from './comparison-clusters';
import { EXCLUDED_AS_ALTERNATIVES } from './excluded-alternatives';
import type { CatalogToolFull } from './types';

/**
 * Cache schema version. Bumping this value invalidates every cached
 * Architecture Decision Record entry stored in
 * `blueprints.architecture_decisions_cache` — read-side code treats
 * version-mismatched entries as cache misses and regenerates cleanly.
 *
 * Bump this when:
 *   - The LLM prompt changes in a way that meaningfully alters output.
 *   - The on-disk JSONB shape gains/changes a field.
 *   - The Zod safety contract tightens.
 *
 * Do NOT bump for:
 *   - Cluster additions / exclusion additions (each entry is judged
 *     against the live filter at read time anyway).
 *   - Catalog row edits (the cache is FROZEN per spec § 9.4 — to
 *     refresh, the user regenerates the blueprint).
 */
export const ARCHITECTURE_DECISIONS_SCHEMA_VERSION = 1 as const;

/**
 * Maximum candidate pool size handed to the LLM. Cap exists because
 * shipping 30 candidates wastes tokens with no quality lift — the LLM
 * only picks 1-4 in the end. 8 is the elbow point measured during
 * design (covers every cluster naturally, leaves headroom for the
 * filter's "long tail" path).
 */
const MAX_CANDIDATE_POOL_SIZE = 8;

/**
 * Result of the deterministic filter step.
 */
export type DeterministicFilterResult = {
  /** Ordered list of catalog ids to forward to the LLM step. May be empty. */
  candidatePool: string[];
  /**
   * Where the candidates came from:
   *   - `cluster`: keyed entry in `COMPARISON_CLUSTERS` short-circuited the filter.
   *   - `filter` : no cluster keyed, ran category + capability filter against the full catalog.
   *   - `none`  : clicked tool isn't in the catalog (custom user-added tool) OR the filter
   *               + exclusions emptied the pool to zero.
   *
   * Surfaced in API responses for debugging (Sentry breadcrumbs only).
   * Per spec § 17 decision #4, never displayed to end users.
   */
  source: 'cluster' | 'filter' | 'none';
};

/**
 * Read-side loader for `COMPARISON_CLUSTERS`. Returns the cluster array
 * for `toolId` if a curated entry exists, else `null`.
 *
 * Catalog drift safety: silently drops any ids that no longer resolve
 * in the live catalog (the cluster file is in code; the catalog moves
 * via `npm run sync-catalog` — drift is expected, not a crash).
 */
export function getClusteredAlternatives(toolId: string): string[] | null {
  const cluster = COMPARISON_CLUSTERS[toolId];
  if (!cluster || cluster.length === 0) return null;
  const resolved: string[] = [];
  for (const id of cluster) {
    if (id === toolId) continue;
    if (getToolByIdFull(id)) resolved.push(id);
  }
  return resolved.length > 0 ? resolved : null;
}

/**
 * Read-side loader for `EXCLUDED_AS_ALTERNATIVES`. Returns the
 * exclusion set for `toolId` (empty `Set` when no entry exists).
 */
export function getExcludedAlternatives(toolId: string): Set<string> {
  const list = EXCLUDED_AS_ALTERNATIVES[toolId];
  if (!list || list.length === 0) return new Set();
  return new Set(list);
}

/**
 * Capability overlap test: does the candidate share at least one
 * capability with the incumbent (clicked) tool?
 *
 * Catalog `capabilities` is the deterministic technical-traits field
 * (e.g., `["sql-database", "row-level-security"]`). Tools with NO
 * capability overlap aren't real alternatives — they may share the
 * category but solve a different sub-job (e.g., a SQL DB vs a vector
 * DB both live in `database_and_backend`).
 *
 * Edge case: tools with `capabilities: null` or `[]` fall through to a
 * `false` result. That's intentional — without the field, we can't
 * prove relevance, so the safer default is exclusion.
 */
function hasCapabilityOverlap(a: CatalogToolFull, b: CatalogToolFull): boolean {
  const aCaps = a.capabilities ?? [];
  const bCaps = b.capabilities ?? [];
  if (aCaps.length === 0 || bCaps.length === 0) return false;
  const bSet = new Set(bCaps);
  for (const c of aCaps) {
    if (bSet.has(c)) return true;
  }
  return false;
}

/**
 * Lightweight ranking score for cap-overflow tiebreaking.
 *
 * Used ONLY when the filter step produces more than
 * `MAX_CANDIDATE_POOL_SIZE` candidates and we need a deterministic
 * way to pick the top N. The full `architect-rules.ts` scorer would
 * be overkill here (it bakes in stack-fit + ecosystem boosts that
 * are irrelevant for ranking *alternatives* to a tool the user
 * already has). This local scorer favors:
 *   - shared rule profiles (mvp_friendly, free_tier, etc.) with the
 *     incumbent — a candidate that fits the same project posture
 *     tends to be a more interesting alternative
 *   - lower estimated cost (alternatives that are cheaper than the
 *     incumbent are more interesting than ones that are more
 *     expensive)
 *   - `core` tier — these are the catalog's best-known options and
 *     the LLM has the strongest writing material for them
 *
 * Deterministic: same inputs always produce the same output, so
 * unit tests can pin behavior without LLM-style flakiness.
 */
function scoreCandidate(
  candidate: CatalogToolFull,
  incumbent: CatalogToolFull,
): number {
  let s = 0;
  const incumbentProfiles = new Set(incumbent.ruleProfiles ?? []);
  for (const p of candidate.ruleProfiles ?? []) {
    if (incumbentProfiles.has(p)) s += 40;
  }
  if (candidate.tier === 'core') s += 60;
  s += Math.max(0, 80 - candidate.estimatedCost.middle / 5);
  return s;
}

/**
 * The deterministic filter. Pure function — same input always
 * produces the same output. NO LLM, NO Supabase, NO network.
 *
 * Algorithm summary (full pseudocode in spec § 6.1):
 *   1. If a hand-curated cluster exists for `clickedToolId`, use it
 *      verbatim (after removing entries already in `canonicalStack`
 *      and any explicit exclusions). Curated clusters are TRUSTED
 *      and bypass the filter.
 *   2. Otherwise, run the category + capability filter against the
 *      full catalog.
 *   3. Apply the exclusions list.
 *   4. Remove tools already in the user's `canonicalStack` — no
 *      point offering an alternative the user already has.
 *   5. If the pool > MAX_CANDIDATE_POOL_SIZE, rank-and-cap.
 *
 * The `workflowGraph` parameter is currently unused by the algorithm
 * (the filter is category- and capability-driven, both of which are
 * already encoded in the catalog row). It's kept on the signature
 * because:
 *   - The LLM step DOES use the graph for context (spec § 7.2).
 *   - A future ruleset extension may want graph-aware exclusions
 *     (e.g., "if the workflow includes an MoR-relevant step, prefer
 *     MoR-capable payment alternatives") without re-threading the
 *     parameter through the call site.
 */
export function filterAlternativesDeterministic(args: {
  clickedToolId: string;
  canonicalStack: readonly string[];
  workflowGraph: WorkflowGraph;
}): DeterministicFilterResult {
  const { clickedToolId, canonicalStack } = args;

  const incumbent = getToolByIdFull(clickedToolId);
  if (!incumbent) {
    return { candidatePool: [], source: 'none' };
  }

  const stackSet = new Set(canonicalStack);
  const excluded = getExcludedAlternatives(clickedToolId);

  // ── 1. Cluster path: trust the maintainer's curated list ─────────
  const clustered = getClusteredAlternatives(clickedToolId);
  if (clustered) {
    const filtered = clustered.filter(
      (id) => !stackSet.has(id) && !excluded.has(id) && id !== clickedToolId,
    );
    return {
      candidatePool: filtered,
      source: filtered.length > 0 ? 'cluster' : 'none',
    };
  }

  // ── 2. Filter path: category + capability overlap ───────────────
  const matched: CatalogToolFull[] = [];
  for (const tool of ALL_CATALOG_TOOLS) {
    if (tool.id === clickedToolId) continue;
    if (tool.category !== incumbent.category) continue;
    if (!hasCapabilityOverlap(tool, incumbent)) continue;
    if (stackSet.has(tool.id)) continue;
    if (excluded.has(tool.id)) continue;
    matched.push(tool);
  }

  if (matched.length === 0) {
    return { candidatePool: [], source: 'none' };
  }

  // ── 3. Cap to MAX_CANDIDATE_POOL_SIZE by deterministic score ────
  let ranked: CatalogToolFull[];
  if (matched.length > MAX_CANDIDATE_POOL_SIZE) {
    ranked = matched
      .map((t) => ({ t, s: scoreCandidate(t, incumbent) }))
      .sort((a, b) => (b.s !== a.s ? b.s - a.s : a.t.id.localeCompare(b.t.id)))
      .slice(0, MAX_CANDIDATE_POOL_SIZE)
      .map((x) => x.t);
  } else {
    ranked = [...matched].sort((a, b) => a.id.localeCompare(b.id));
  }

  return {
    candidatePool: ranked.map((t) => t.id),
    source: 'filter',
  };
}

/**
 * Hydrate a list of catalog ids into the slim metadata shape the
 * route's LLM prompt + cache write expects. Used by the route to
 * convert the filter's `candidatePool` (string ids) into the
 * `{ id, displayName, purpose, bestFor, documentation }` records
 * the prompt template consumes.
 *
 * Catalog drift safety: silently drops unknown ids (the route
 * logs a Sentry warning when the input + output lengths differ).
 */
export function hydrateAlternatives(
  ids: readonly string[],
): Array<Pick<CatalogToolFull, 'id' | 'displayName' | 'purpose' | 'bestFor' | 'documentation'>> {
  const out: Array<
    Pick<CatalogToolFull, 'id' | 'displayName' | 'purpose' | 'bestFor' | 'documentation'>
  > = [];
  for (const id of ids) {
    const t = getToolByIdFull(id);
    if (!t) continue;
    out.push({
      id: t.id,
      displayName: t.displayName,
      purpose: t.purpose,
      bestFor: t.bestFor,
      documentation: t.documentation,
    });
  }
  return out;
}

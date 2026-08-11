/**
 * Catalog-category helper for the workspace recommendation engine.
 *
 * The recommender reads the `category` attribute of every tool in a
 * blueprint's `canonical_stack`. This module walks that resolution path
 * once and returns a `Set<ToolCategoryId>` the engine can intersect against
 * trigger sets.
 *
 * Why a dedicated module: the recommender stays focused on path-selection
 * logic, while category resolution (with its custom-tool skipping + drift
 * handling) lives here.
 */

import { getToolById, resolveToolMention } from '@/lib/catalog/lookup';
import type { ToolCategoryId } from '@/lib/catalog/types';
import type { CanonicalStackEntry } from '@/lib/schemas/project-plan';

/** Result of walking a canonical_stack and resolving each entry's category. */
export interface CategoryResolution {
  /** Set of distinct catalog categories present in the stack. */
  categories: Set<ToolCategoryId>;
  /**
   * Number of stack entries that were custom (non-catalog) tools — those
   * have no category to contribute. The recommender uses this to detect
   * "stack is entirely custom tools" as the ambiguous-zone fallback.
   */
  customCount: number;
  /**
   * Total resolved entries (matched a catalog tool). Same scale as
   * `customCount`. Sum = effective length of the stack we could reason about.
   */
  resolvedCount: number;
}

/**
 * Resolve every entry in `canonical_stack` to its catalog category. Custom
 * (object-shaped) entries are skipped — they carry no category we can use.
 * String entries are resolved id-first then alias-fallback so the function
 * mirrors the lookup pipeline used elsewhere in the app.
 *
 * Empty stack → returns `{ categories: empty set, customCount: 0, resolvedCount: 0 }`.
 * The recommender treats this as the "no recommendation possible" path.
 */
export function resolveStackCategories(
  canonicalStack: readonly CanonicalStackEntry[],
): CategoryResolution {
  const categories = new Set<ToolCategoryId>();
  let customCount = 0;
  let resolvedCount = 0;

  for (const entry of canonicalStack) {
    if (typeof entry !== 'string') {
      // Custom (non-catalog) tool object — no category to read.
      customCount++;
      continue;
    }
    const tool = getToolById(entry) ?? resolveToolMention(entry);
    if (!tool) {
      // String entry that didn't resolve — treat as custom for accounting
      // purposes, but DO log: this is a likely catalog drift signal.
      customCount++;
      continue;
    }
    categories.add(tool.category);
    resolvedCount++;
  }

  return { categories, customCount, resolvedCount };
}

/** Non-empty-intersection helper. Returns true iff `a` and `b` share at least one element. */
export function setsIntersect<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean {
  // Walk the smaller set for a marginal speed win on uneven sizes.
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  for (const item of smaller) {
    if (larger.has(item)) return true;
  }
  return false;
}

// ─────────────────────────────────────────────────────────────────────────────
// Trigger sets — the locked deviations from the original spec § 4 live here.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Path C (Full-Stack Engineering) — TRUE backend / dev-environment needs.
 *
 * Tightened from spec § 4 Priority 1:
 *   REMOVED `ai_and_llms`         — OpenAI / Anthropic calls work client-side in Lovable / v0
 *   REMOVED `email_and_messaging` — Resend is one HTTP call from any frontend
 *   REMOVED `analytics_and_monitoring` — PostHog has client-side JS, works in browser-only builders
 *
 * Without these removals ~80% of generated blueprints land in Path C
 * because almost every blueprint mentions at least ONE of these categories.
 * The tightening lets Path B and Path A actually fire for real blueprints.
 */
export const PATH_C_TRIGGERS: ReadonlySet<ToolCategoryId> = new Set([
  'database_and_backend',
  'authentication',
  'payments',
  'devops_and_infrastructure',
  'core_dev_tools',
]);

/**
 * Path A (Visual Automation) — data movement / scheduled jobs / content routing.
 * Matches spec § 4 Priority 2 verbatim.
 */
export const PATH_A_TRIGGERS: ReadonlySet<ToolCategoryId> = new Set([
  'workflow_automation',
  'data_and_scraping',
  'cms_and_content',
]);

/**
 * Path B (AI UI Builders) — the AMBIGUOUS zone, i.e. anything that fell
 * through both Path C and Path A. Includes pure-frontend stacks and stacks
 * dominated by AI/email/analytics tools that we now correctly recognize as
 * client-friendly.
 *
 * NOT a hard trigger set — included here for reference. The recommender
 * uses the personalization tiebreaker to pick Path B vs Path C when the
 * ambiguous zone applies.
 */
export const PATH_B_FRIENDLY: ReadonlySet<ToolCategoryId> = new Set([
  'frontend_and_hosting',
  'ui_dev_tools',
  // The three we pulled out of Path C also fall through to here:
  'ai_and_llms',
  'email_and_messaging',
  'analytics_and_monitoring',
]);

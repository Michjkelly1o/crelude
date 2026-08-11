/**
 * The deterministic recommendation engine.
 *
 * Reads (canonical_stack, comfort_level, primary_goal) → returns ONE of
 * three workspace paths plus a 3-platform tile row. No AI, no network,
 * no persistence — pure function. Identical inputs → identical outputs
 * across all users / sessions / devices.
 *
 * The waterfall (spec § 7.3):
 *   1. Path C if categories ∩ PATH_C_TRIGGERS is non-empty
 *   2. Else Path A if categories ∩ PATH_A_TRIGGERS is non-empty
 *   3. Else the AMBIGUOUS zone — broken by personalization:
 *        - `comfort_level === 'scripter'` → Path C  (user wants code regardless)
 *        - else                            → Path B  (vibe-code it)
 *
 * Returns `null` for the empty-state case (no stack, all-custom stack, or
 * no resolvable categories). The component renders nothing when null.
 */

import * as Sentry from '@sentry/nextjs';

import type { Blueprint } from '@/lib/types';
import {
  PATH_A_TRIGGERS,
  PATH_C_TRIGGERS,
  resolveStackCategories,
  setsIntersect,
} from '@/lib/workspace-recommendation/categories';
import { getPlatformsForPath } from '@/lib/workspace-recommendation/platforms';
import type {
  WorkspacePathId,
  WorkspaceRecommendation,
} from '@/lib/workspace-recommendation/types';

/**
 * Slim input shape — explicit dependencies rather than the full Blueprint.
 * Lets template-viewer and live-blueprint call sites pass the same fields
 * without one of them having to construct a fake Blueprint object.
 */
export interface RecommendationInput {
  canonical_stack?: Blueprint['canonical_stack'];
  comfort_level?: Blueprint['comfort_level'];
  primary_goal?: Blueprint['primary_goal'];
}

/**
 * Picks the path id given resolved category state + personalization signals.
 * Split out so the platform-selection step downstream can be tested
 * independently of path selection.
 */
function selectPath(input: {
  categories: ReadonlySet<string>;
  resolvedCount: number;
  customCount: number;
  comfortLevel: string | undefined;
}): WorkspacePathId {
  // Cast through `unknown` because the trigger sets are typed against
  // `ToolCategoryId` but `categories` may contain string values from
  // catalog drift. `setsIntersect` only cares about string equality.
  const cats = input.categories as ReadonlySet<string>;
  const cTriggers = PATH_C_TRIGGERS as unknown as ReadonlySet<string>;
  const aTriggers = PATH_A_TRIGGERS as unknown as ReadonlySet<string>;

  if (setsIntersect(cats, cTriggers)) return 'full_stack';
  if (setsIntersect(cats, aTriggers)) return 'visual_automation';

  // Ambiguous zone — apply the personalization tiebreaker.
  //
  // Why scripter→C: a scripter who chose a frontend-only stack still wants
  // a real IDE. Lovable's chat-based workflow chafes against the scripter
  // mindset. Better to err on giving them code.
  //
  // Default (visual / unset comfort_level) lands on B — safer for users
  // who haven't expressed a preference for code.
  if (input.comfortLevel === 'scripter') return 'full_stack';
  return 'ai_ui_builder';
}

/**
 * Main public entry point. Returns `null` to signal "render nothing" in:
 *   - Empty `canonical_stack`
 *   - Stack consisting entirely of custom (non-catalog) tools with no
 *     resolvable category — we have no signal to recommend from
 *
 * On a brand-new catalog category we haven't classified (i.e. the stack
 * resolved successfully but no category matched any trigger), we fall
 * through to the ambiguous zone naturally — the tiebreaker still produces
 * a recommendation. A Sentry breadcrumb fires so we notice categories we
 * should explicitly map in future iterations.
 */
export function recommendWorkspace(
  input: RecommendationInput,
): WorkspaceRecommendation | null {
  const stack = input.canonical_stack ?? [];
  if (stack.length === 0) return null;

  const { categories, customCount, resolvedCount } = resolveStackCategories(stack);

  // All-custom (or all-unresolvable) — no signal. Don't render a misleading
  // recommendation derived from comfort_level alone, since the user clearly
  // went off the beaten path on tooling.
  if (resolvedCount === 0 && customCount > 0) return null;

  const path = selectPath({
    categories,
    resolvedCount,
    customCount,
    comfortLevel: input.comfort_level,
  });

  // Telemetry hook for spec § 7.10: log when the ambiguous-category fallback
  // fires despite the stack having resolved categories that simply didn't
  // match any trigger. Tells us we have categories worth classifying.
  const matchedAny =
    setsIntersect(
      categories as ReadonlySet<string>,
      PATH_C_TRIGGERS as unknown as ReadonlySet<string>,
    ) ||
    setsIntersect(
      categories as ReadonlySet<string>,
      PATH_A_TRIGGERS as unknown as ReadonlySet<string>,
    );
  if (!matchedAny && categories.size > 0) {
    Sentry.addBreadcrumb({
      category: 'workspace-recommendation',
      level: 'info',
      message: 'ambiguous-zone fallback fired',
      data: {
        unmappedCategories: Array.from(categories).join(','),
        comfortLevel: input.comfort_level ?? 'unknown',
        chosenPath: path,
      },
    });
  }

  const platforms = getPlatformsForPath(path, stack);
  return { path, platforms };
}

/**
 * Platform pool for the workspace recommendation feature.
 *
 * Single source of truth for which logos can appear in each path's tile row.
 * Adding / swapping / re-ordering a platform is a one-line edit here — no
 * component changes required. Phase 2 affiliate URLs land in the same
 * entries (the `affiliateUrl` field on `Platform`).
 *
 * Pool size: 4-5 per path. The runtime picks the top 3 via
 * `getPlatformsForPath()` — see the dynamic substitution rule below.
 */

import type { CanonicalStackEntry } from '@/lib/schemas/project-plan';
import type { Platform, WorkspacePathId } from '@/lib/workspace-recommendation/types';

/**
 * Platforms with `catalogId` are tools that ALSO exist in our product
 * catalog. When a user's blueprint includes one of these as a tool, that
 * platform is promoted to the primary slot (position 0) via dynamic
 * substitution — see `getPlatformsForPath`.
 *
 * Platforms WITHOUT `catalogId` are "synthetic" entries that exist only
 * as workspace recommendations (we don't track them as tools because they
 * aren't building blocks of architectures — they're IDEs or builders).
 */
export const PLATFORM_POOLS: Record<WorkspacePathId, readonly Platform[]> = {
  visual_automation: [
    { id: 'n8n', displayName: 'n8n', website: 'https://n8n.io', catalogId: 'n8n' },
    { id: 'make-com', displayName: 'Make.com', website: 'https://make.com', catalogId: 'make-com' },
    { id: 'zapier', displayName: 'Zapier', website: 'https://zapier.com', catalogId: 'zapier' },
    { id: 'pipedream', displayName: 'Pipedream', website: 'https://pipedream.com', catalogId: 'pipedream' },
  ],
  ai_ui_builder: [
    { id: 'lovable', displayName: 'Lovable', website: 'https://lovable.dev', catalogId: 'lovable' },
    { id: 'v0', displayName: 'v0', website: 'https://v0.dev', catalogId: 'v0' },
    { id: 'bolt-new', displayName: 'Bolt.new', website: 'https://bolt.new' },
    { id: 'replit-agent', displayName: 'Replit Agent', website: 'https://replit.com' },
  ],
  full_stack: [
    { id: 'cursor', displayName: 'Cursor', website: 'https://cursor.com' },
    { id: 'windsurf', displayName: 'Windsurf', website: 'https://windsurf.com' },
    { id: 'github-copilot', displayName: 'GitHub Copilot', website: 'https://github.com/features/copilot' },
    { id: 'cline', displayName: 'Cline', website: 'https://cline.bot' },
  ],
} as const;

/**
 * Returns EXACTLY 3 platforms to display for the given path, ordered with
 * the primary at position 0. The primary is dynamically chosen to match
 * what's already in the user's stack when possible — e.g. if a Path A
 * blueprint already includes n8n, n8n is the primary tile (rather than
 * pushing Make.com as the suggestion when n8n is right there).
 *
 * Algorithm:
 *   1. Build a Set<string> of catalog ids in the user's canonical_stack
 *   2. Walk the pool in order; the FIRST platform whose `catalogId` is in
 *      the stack becomes the primary (position 0)
 *   3. Fill positions 1 + 2 from the rest of the pool in pool-declared order
 *   4. If no platform in the pool matches the stack, return pool[0..2] as-is
 *
 * Guarantees:
 *   - Always returns exactly 3 entries (pool sizes are 4+ so this holds)
 *   - Stable order: same blueprint → same result on every render
 *   - Never duplicates: the promoted primary is filtered from the alternates
 */
export function getPlatformsForPath(
  path: WorkspacePathId,
  canonicalStack: readonly CanonicalStackEntry[],
): [Platform, Platform, Platform] {
  const pool = PLATFORM_POOLS[path];

  // Build the set of catalog ids the user explicitly chose. Custom (object)
  // entries don't have catalog ids — they can't drive substitution.
  const stackCatalogIds = new Set<string>();
  for (const entry of canonicalStack) {
    if (typeof entry === 'string') stackCatalogIds.add(entry);
  }

  // Find the first pool platform whose catalogId is in the user's stack.
  const primary =
    pool.find((p) => p.catalogId !== undefined && stackCatalogIds.has(p.catalogId)) ?? pool[0];

  // Two alternates from the pool, in pool order, excluding the primary.
  const alternates = pool.filter((p) => p.id !== primary.id).slice(0, 2);

  // Pool sizes are 4+, so this assertion is always satisfied. We force the
  // tuple shape so the caller doesn't need a defensive null check on
  // platforms[1] / platforms[2].
  if (alternates.length < 2) {
    // Degenerate case (pool shrunk to < 3 entries) — fall back to the pool
    // as-is. Acceptable because it would mean a maintainer typo, not a
    // user-input edge case.
    throw new Error(
      `Workspace platform pool for "${path}" has fewer than 3 entries — fix \`PLATFORM_POOLS\`.`,
    );
  }
  return [primary, alternates[0], alternates[1]];
}

/**
 * Types for the Dynamic Workspace Recommendation feature.
 *
 * The feature answers "where do I build this?" after the architecture
 * blueprint is generated. Pure deterministic logic — no AI, no persistence,
 * no DB column. Computed at render time from the blueprint's
 * `canonical_stack` + `comfort_level` + `primary_goal`.
 *
 * See `docs/Feature-Specification-Dynamic-Workspace-Recommendation.md` for
 * the locked decisions (§ 7.0) and the trigger-set tightening rationale.
 */

/**
 * The three execution paths the recommender chooses between. IDs are stable
 * strings (NOT human-readable labels) so they can be persisted in telemetry
 * or future affiliate-click logs without breaking when display text changes.
 */
export type WorkspacePathId =
  | 'visual_automation'
  | 'ai_ui_builder'
  | 'full_stack';

/**
 * One platform recommended on the canvas. v1 displays the logo + a tooltip
 * with `displayName` and opens `website` in a new tab. Phase 2 swaps the
 * link target to `affiliateUrl` when populated; v1 ignores the field.
 */
export interface Platform {
  /** Stable id — kebab-case slug matching either a catalog tool id or a synthetic id for non-catalog platforms. */
  id: string;
  /** Pretty name shown in the hover tooltip (e.g. "Cursor"). */
  displayName: string;
  /**
   * Canonical website used both for the click target AND as the logo
   * resolution seed for `buildStackLogoCandidates`.
   */
  website: string;
  /**
   * When this platform also exists as a tool in `lib/catalog/data.ts`, the
   * id is set here. Drives the dynamic-substitution rule in
   * `getPlatformsForPath`: if the blueprint's canonical_stack includes this
   * catalog id, the platform is promoted to position 0 (the primary tile).
   */
  catalogId?: string;
  /**
   * Reserved for Phase 2. When populated AND v1 ships the affiliate flip,
   * the `<a href>` swaps to this URL instead of `website`. v1 ignores it.
   */
  affiliateUrl?: string;
}

/** The component's input — `recommendWorkspace()` returns one of these or null. */
export interface WorkspaceRecommendation {
  path: WorkspacePathId;
  /**
   * Exactly 3 platforms, ordered: primary (position 0) + 2 alternates.
   * The primary is dynamically chosen to match what's in the user's stack
   * when possible; otherwise it's the pool's default order.
   */
  platforms: [Platform, Platform, Platform];
}

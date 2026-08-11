/**
 * App-wide motion presets.
 *
 * Single source of truth for every animation timing, easing, and
 * variant shape used in the app. Components import from here instead
 * of hand-rolling timing constants — that's the difference between
 * "everything moves the same way" (premium feel) and "every PR
 * re-invents its own timing" (amateur feel).
 *
 * Design philosophy (see [docs/Motion-Audit-2026-06.md](../../docs/Motion-Audit-2026-06.md) for the full rationale):
 *   - Mostly springs, never linear, ease-out for fades.
 *   - All durations < 400ms.
 *   - GPU-friendly properties only (transform + opacity). NO width,
 *     height, top, left, box-shadow, filter — those trigger layout
 *     recalc and tank perf on mid-tier hardware.
 *   - Every animation respects `prefers-reduced-motion` via the
 *     `instantTransition()` helper at the bottom of this file.
 *
 * Inspired by the motion patterns at https://transitions.dev/ — the
 * Linear / Vercel / Apple school of "you only notice it when it's
 * missing." Springs for things that move, ease-out for things that
 * fade, never longer than 400ms, never linear.
 */

import type { Transition, Variants } from 'framer-motion';

// ─────────────────────────────────────────────────────────────────────────────
// Transitions — the timing/easing for each "kind" of motion
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Main surfaces — modal cards, dialog cards, anything large entering or
 * leaving the viewport. Quick + slight settle, no perceptible bounce.
 *
 * Use with: `MODAL_CARD_VARIANTS`, `SHEET_VARIANTS`.
 */
export const SURFACE_SPRING: Transition = {
  type: 'spring',
  stiffness: 360,
  damping: 32,
  mass: 1,
};

/**
 * Drawers + side panels — heavier-feeling object with slower settle.
 * Conveys "drawer pulled out" rather than "card popped in."
 *
 * Use with: `DRAWER_RIGHT_VARIANTS`, `SHEET_VARIANTS`.
 */
export const DRAWER_SPRING: Transition = {
  type: 'spring',
  stiffness: 300,
  damping: 30,
  mass: 1,
};

/**
 * Tight + snappy — dropdowns, popovers, tooltips, hover micro-feedback.
 * Should feel instant but still smooth. Higher stiffness, same damping
 * ratio so it doesn't overshoot.
 *
 * Use with: `DROPDOWN_VARIANTS`, `HOVER_FEEDBACK_VARIANTS`.
 */
export const SNAPPY_SPRING: Transition = {
  type: 'spring',
  stiffness: 500,
  damping: 30,
  mass: 0.8,
};

/**
 * Press / tap feedback — slight overshoot on bounce-back so the tap
 * registers as a physical event. Use ONLY on momentary affordances
 * (button press, card tap); never on continuous motion like slides.
 */
export const PRESS_SPRING: Transition = {
  type: 'spring',
  stiffness: 600,
  damping: 20,
  mass: 0.6,
};

/**
 * Backdrop fades, state-machine body swaps (loading → success → error),
 * tab cross-fades. Tween rather than spring because there's no physical
 * object to model — just an opacity transition.
 */
export const SUBTLE_FADE: Transition = {
  duration: 0.2,
  ease: 'easeOut',
};

/**
 * Slightly faster tween for very small UI changes (icon swaps, checkmark
 * appearance). Tight enough to feel instant.
 */
export const QUICK_FADE: Transition = {
  duration: 0.12,
  ease: 'easeOut',
};

/**
 * Signature "premium" curve. The Apple `ease-out-quint` easing — sharp
 * acceleration, long graceful tail. Use **sparingly** for moments that
 * should feel deliberately expensive (the very first reveal of a key
 * surface, a hero animation). Overused = everything looks the same.
 */
export const PREMIUM_EASE: Transition = {
  duration: 0.6,
  ease: [0.16, 1, 0.3, 1],
};

/**
 * List item staggering. Used with `staggerChildren` on a parent
 * `motion.div`. Caps the total stagger window at ~500ms even on long
 * lists by capping at the per-item delay × child count.
 *
 * Use with: `STAGGER_CONTAINER_VARIANTS` + `STAGGER_ITEM_VARIANTS`.
 */
export const STAGGER_DELAY_SECONDS = 0.04; // 40ms — feels lively, not slow

// ─────────────────────────────────────────────────────────────────────────────
// Variants — the from/to shapes for common animations
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Modal / dialog card. Quick scale-in with opacity fade. Pairs with
 * `SURFACE_SPRING` for the transition.
 */
export const MODAL_CARD_VARIANTS: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  visible: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.96 },
};

/**
 * Modal / panel backdrop. Opacity-only — the backdrop has no "shape"
 * to animate. Pairs with `SUBTLE_FADE`.
 */
export const BACKDROP_VARIANTS: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
  exit: { opacity: 0 },
};

/**
 * Right-edge slide-in (desktop side panels — ADR, Version History).
 *
 * The off-screen position uses `calc(100% + 1rem)` instead of just
 * `100%`. The extra `1rem` (16px) buffer accounts for panels that are
 * positioned with an edge inset (e.g. `right-3` = 12px from the
 * viewport edge). Without the buffer, the spring's at-rest position
 * leaves a 12px sliver visible at the right edge — the user perceives
 * this as the panel "stopping" mid-slide and then vanishing when
 * AnimatePresence unmounts the DOM. The 16px buffer (> 12px) ensures
 * the spring settles fully off-screen even with the inset, so the
 * vanish is invisible to the user. Panels without insets are
 * unaffected — the extra 16px of travel is imperceptible.
 *
 * Pairs with `DRAWER_SPRING`.
 */
export const DRAWER_RIGHT_VARIANTS: Variants = {
  hidden: { opacity: 1, x: 'calc(100% + 1rem)' },
  visible: { opacity: 1, x: 0 },
  exit: { opacity: 1, x: 'calc(100% + 1rem)' },
};

/**
 * Bottom-sheet slide-up (mobile equivalents of side panels).
 *
 * Same `calc(100% + 1rem)` buffer as `DRAWER_RIGHT_VARIANTS` — accounts
 * for panels positioned with `bottom-3` inset so the spring's at-rest
 * position is fully below the viewport instead of leaving a visible
 * sliver at the bottom edge. Pairs with `DRAWER_SPRING`.
 */
export const SHEET_UP_VARIANTS: Variants = {
  hidden: { opacity: 1, y: 'calc(100% + 1rem)' },
  visible: { opacity: 1, y: 0 },
  exit: { opacity: 1, y: 'calc(100% + 1rem)' },
};

/**
 * State-machine body swap — loading → success → error. Tiny y-translate
 * gives subtle continuity without distracting from the content arriving.
 * Pairs with `SUBTLE_FADE`. Use with `<AnimatePresence mode="wait">`.
 */
export const BODY_SWAP_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 4 },
  visible: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
};

/**
 * Dropdown / popover entrance — slight scale-from-origin with opacity.
 * Origin should be set via CSS `transform-origin` on the parent based on
 * which corner the dropdown anchors to. Pairs with `SNAPPY_SPRING`.
 */
export const DROPDOWN_VARIANTS: Variants = {
  hidden: { opacity: 0, scale: 0.95 },
  visible: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.95 },
};

// Removed: HOVER_LIFT (scale: 1.02) + TAP_PRESS (scale: 0.98).
// App-wide rule: no scale transforms on hover, active, or tap. Hover
// affordance lives on color/border/shadow only. See the "no-scale-on-
// hover" memory at ~/.claude/.../memory/no-scale-on-hover.md for the
// full rationale. If you need feedback on a hover/tap, use
// `hover:bg-secondary` / `hover:border-border` / `active:opacity-90`
// — NOT scale.

/**
 * Tab panel cross-fade. Pairs with `SUBTLE_FADE`. Use with
 * `<AnimatePresence mode="wait">`.
 */
export const TAB_PANEL_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 4 },
  visible: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
};

// ─────────────────────────────────────────────────────────────────────────────
// Stagger container + child — for animating lists
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Parent variant for a staggered list. Apply to the `motion.ul` /
 * `motion.div` that wraps the list items.
 *
 * The `delayChildren` lets the parent finish its own animation (if any)
 * before the children start.
 */
export const STAGGER_CONTAINER_VARIANTS: Variants = {
  hidden: { opacity: 1 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: STAGGER_DELAY_SECONDS,
      delayChildren: 0.05,
    },
  },
};

/**
 * Child variant for items inside a staggered container. Each item fades
 * + slides up by 8px.
 */
export const STAGGER_ITEM_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: SUBTLE_FADE,
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Reduced-motion helper
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns either the supplied transition OR a zero-duration tween if the
 * user has `prefers-reduced-motion: reduce` set.
 *
 * Use at every animation site:
 *
 *   const reduced = useReducedMotion();
 *   <motion.div transition={instantTransition(SURFACE_SPRING, reduced)} ... />
 *
 * The global `<MotionConfig reducedMotion="user">` in
 * [components/MotionRoot.tsx](../../components/MotionRoot.tsx) handles
 * most cases automatically, but this helper is the explicit per-call
 * escape hatch when a component needs precise control (e.g., to force
 * instant for a specific transition while keeping others animated).
 */
export function instantTransition(
  base: Transition,
  reduced: boolean | null,
): Transition {
  if (reduced) return { duration: 0 };
  return base;
}

/**
 * Variant equivalent — returns the variant unchanged OR a "no-motion"
 * version that sets the visible state instantly without intermediate
 * frames. Use for the rare case where a component-level variant needs
 * to short-circuit (the global MotionConfig usually handles this).
 *
 * Most code shouldn't need this — prefer `instantTransition()` on the
 * transition prop instead.
 */
export function instantVariants(
  base: Variants,
  reduced: boolean | null,
): Variants {
  if (!reduced) return base;
  // Collapse every state into the "visible" target so framer-motion has
  // nothing to interpolate.
  const visible = base.visible ?? {};
  return {
    hidden: visible,
    visible,
    exit: visible,
  };
}

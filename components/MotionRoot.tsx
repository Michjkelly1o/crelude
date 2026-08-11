'use client';

/**
 * Global reduced-motion respector for framer-motion.
 *
 * Framer Motion runs JS-driven animations (requestAnimationFrame + value
 * interpolation), so the CSS `@media (prefers-reduced-motion: reduce)`
 * block in app/globals.css does NOT silence them — that block only zeroes
 * out CSS animations and transitions. This component wraps every
 * descendant in <MotionConfig reducedMotion="user">, which tells framer
 * to read the user's OS-level "Reduce motion" preference and skip animations
 * accordingly.
 *
 * "user" mode is the right choice (vs "always" / "never"):
 *   - never  → ignores the OS pref entirely (motion sickness risk)
 *   - always → forces all animations off even for users who like motion
 *   - user   → tracks the OS pref live (matches CSS @media behavior)
 *
 * Lives in its own client wrapper so app/layout.tsx can stay a server
 * component — `MotionConfig` itself is fine in the server tree, but having
 * a single, well-named wrapper makes the a11y intent explicit at the
 * layout-import site.
 */

import { MotionConfig } from 'framer-motion';

export function MotionRoot({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

'use client';

// Soft, ambient grain-gradient backdrop for the home page. Colors follow the
// app palette — warm orange + amber accents over a neutral stone backdrop —
// and adapt per theme so the surface stays readable in both light and dark.

import { useTheme } from 'next-themes';
import { GrainGradient } from '@paper-design/shaders-react';

/**
 * Stone backdrop colors anchored to globals.css:
 * - light: warm cream near --stone-50 (#f6f6f4)
 * - dark:  warm deep near --stone-900 (#1c1917)
 */
const BG_LIGHT = 'hsl(60, 20%, 98%)';
const BG_DARK = 'hsl(20, 14%, 4%)';

/**
 * Accent palette — soft pastels on light so the home stays calm; saturated
 * brand orange / amber / coral on dark for a warmer ambient glow.
 */
const ACCENTS_LIGHT = [
  'hsla(20, 75%, 44%, 0.35)',  // soft peach (orange-500 family)
  'hsla(30, 18%, 93%, 1.00)',  // warm amber
  'hsla(27, 43%, 96%, 1.00)',  // soft coral
];
const ACCENTS_DARK = [
  'hsla(24, 91%, 17%, 1.00)', // brand orange (--orange-500)
  'hsl(20, 10%, 7%)',  // deep amber
  'hsl(20, 10%, 7%)',  // deep coral
];

export function GradientBackground() {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  return (
    <div
      aria-hidden
      // `fixed` so the gradient covers the full viewport, not just the home
      // view's content box (otherwise the sidebar column + main's p-3 gutter
      // would clip it).
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <GrainGradient
        style={{ height: '100%', width: '100%' }}
        colorBack={isDark ? BG_DARK : BG_LIGHT}
        softness={0.8}
        intensity={isDark ? 0.6 : 0.6}
        noise={0}
        shape="corners"
        offsetX={0}
        offsetY={0}
        scale={1.5}
        rotation={0}
        speed={1.5}
        colors={isDark ? ACCENTS_DARK : ACCENTS_LIGHT}
      />
    </div>
  );
}

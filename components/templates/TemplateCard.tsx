'use client';

/**
 * Card surface for the Templates gallery.
 *
 * Design: Figma node 1823-5594 (Default) / 1823-5593 (Hover)
 *
 * Structure (pure CSS — no SVG):
 *  - Outer shell: stone-200 bg, p-1, rounded-[24px]
 *  - Inner card: radial gradient fill (stone-25 → stone-200 → stone-50),
 *    rounded-[20px], overflow-hidden
 *  - Dark corner: stone-800 div clipped with CSS clip-path polygon to trace
 *    the Figma diagonal step boundary. Parent overflow-hidden rounds the corners.
 *  - Content: icon badge (top-left), category + title (bottom-left),
 *    stack logos (bottom, hover-revealed on desktop)
 *  - Bookmark: absolute on outer shell, hover-revealed
 *
 * Hover behaviours (preserved):
 *  - -translate-y-0.5 lift + deep drop shadow
 *  - Bookmark fades in
 *  - Logo row expands (desktop only)
 */

import Link from 'next/link';
import { memo, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { resolveToolMention } from '@/lib/catalog/lookup';
import { ToolLogo as SharedToolLogo } from '@/components/ui/tool-logo';
import { getTemplateIcon } from '@/components/templates/template-icons';
import type { Template } from '@/lib/templates/types';

/**
 * Tiny page/file illustration used in the stacked-files motion behind the
 * dark zone. Just a paper-coloured rounded rect with horizontal "text lines"
 * inside. Lives at the card scale (50×64-ish), not the hero-component scale.
 */
function FileSheet() {
  return (
    <div className="w-full h-full rounded-md bg-gradient-to-b from-stone-50 via-stone-100 to-stone-200 p-1.5 shadow-[0_2px_6px_rgba(0,0,0,0.18)] flex flex-col gap-[6px]">
      <div className="h-[4px] bg-stone-400/40 rounded-full" />
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="flex gap-1">
          <div className="flex-1 h-[4px] bg-stone-400/40 rounded-full" />
          <div className="flex-[0.5] h-[4px] bg-stone-400/40 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/**
 * Three "sheets" stacked behind the dark corner — closed state has them
 * tight together (and mostly hidden by the corner's orange fill above);
 * open state fans them out laterally + slides them down past the corner's
 * diagonal boundary so they emerge into the visible light area.
 *
 * ORDER MATTERS: rendered in array order, so DOM order = stacking order.
 * Left and Right come first (behind), Center comes last (on top of the
 * stack) — matches the source folder component without needing inline
 * z-index values that could leak above the SVG dark corner layer.
 */
const FILE_VARIANTS = [
  // Left — rendered first (behind the center sheet)
  { closed: { rotate: -3, x: -18, y: 12 }, open: { rotate: -12, x: -52, y: 24 } },
  // Right — rendered second (behind the center sheet)
  { closed: { rotate: 3, x: 18, y: 12 }, open: { rotate: 12, x: 52, y: 24 } },
  // Center — rendered LAST so it sits on TOP of the side sheets
  { closed: { rotate: 0, x: 0, y: 0 }, open: { rotate: 0, x: 0, y: -4 } },
];

/** Spring matches the source component's "natural pop" feel. */
const FILE_SPRING = {
  type: 'spring' as const,
  stiffness: 170,
  damping: 20,
  bounce: 0.18,
};

interface TemplateCardProps {
  template: Template;
  isSaved: boolean;
  /**
   * Toggle handler — receives the template id so a parent can pass ONE
   * stable callback for every card in a virtualized list. The card calls
   * it with its own `template.template_id` internally. This is the only
   * reason React.memo (below) actually skips re-renders — an inline
   * arrow at the call site would make the prop reference unequal every
   * frame and re-render every card on every pan tick.
   */
  onToggleSave: (id: string) => void;
}

const CATEGORY_LABEL_OVERRIDES: Record<string, string> = {
  saas: 'SaaS',
  ai: 'AI',
  b2b: 'B2B',
  b2c: 'B2C',
  api: 'API',
  crm: 'CRM',
  cms: 'CMS',
  mvp: 'MVP',
  ui: 'UI',
  ux: 'UX',
};
function formatCategory(tag: string): string {
  const lower = tag.toLowerCase();
  return CATEGORY_LABEL_OVERRIDES[lower] ?? lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * 32px circular logo chip — wrapped over the shared `<ToolLogo>` so the
 * SAME tool renders the same image bytes as in the Recommended Tech Stack
 * section, workflow dependency tiles, and Where-to-Build.
 *
 * Two TemplateCard-specific tweaks layered on top of the shared component:
 *   - Circular chrome (`rounded-full border border-white bg-white`)
 *   - `forceLightTheme` — template cards have pastel accent backdrops
 *     that stay light in both UI themes, so the dark variant logo would
 *     clash. This is the only call site that needs the override.
 */
function StackLogo({ name }: { name: string }) {
  const tool = useMemo(() => resolveToolMention(name), [name]);
  const displayName = tool?.displayName ?? name;
  return (
    <div title={displayName}>
      <SharedToolLogo
        websiteUrl={tool?.website}
        displayName={displayName}
        className="size-8 rounded-full border border-white bg-white"
        forceLightTheme
      />
    </div>
  );
}

/**
 * Dark corner SVG path (viewBox 0 0 1 1, scaled via preserveAspectRatio="none").
 *
 * Derived from the Figma SVG (node 1823-5609, viewBox 252×276) by:
 *   1. Converting SVG path coords → inner-card coords (subtract 10 from x, add 27 to y)
 *   2. Normalizing to 0–1 range (÷ 232 for x, ÷ 292 for y)
 *   3. Reversing the boundary direction (we want the dark area ABOVE the curve)
 *   4. Including cubic bezier curves for the smooth diagonal step transitions
 *
 * The path traces: top-left → top-right → right edge down to diagonal →
 * diagonal boundary (with bezier curves) → back to top-left.
 * Parent overflow-hidden + rounded-[20px] clips the corners automatically.
 */
const DARK_CORNER_PATH =
  'M 0 0 L 1 0 L 1 0.345 ' +
  'C 1 0.307 0.961 0.276 0.914 0.276 ' +  // right corner bezier
  'L 0.544 0.276 ' +                       // post-diagonal horizontal
  'C 0.517 0.276 0.490 0.266 0.474 0.248 ' + // diagonal-end bezier
  'L 0.388 0.152 ' +                       // straight diagonal
  'C 0.372 0.134 0.346 0.123 0.318 0.123 ' + // diagonal-start bezier
  'L 0.086 0.123 ' +                       // top horizontal
  'C 0.039 0.123 0 0.154 0 0.192 ' +       // top-left corner bezier
  'L 0 0 Z';

// Wrapped in `React.memo` (export at bottom) so a parent re-render that
// passes the SAME `template`, `isSaved`, and `onToggleSave` skips this
// card's reconcile entirely — load-bearing for TemplatesCanvas, which
// rebuilds the visible-cells list as the user pans. Together with the
// stable `onToggleSave` callback passed from the canvas, this is what
// makes pan smooth on a busy gallery.
function TemplateCardInner({ template, isSaved, onToggleSave }: TemplateCardProps) {
  const { meta } = template;
  // Fall back to a generic glyph if the template references an icon name
  // that hasn't been added to the map yet — avoids a crash on author error.
  const Icon = getTemplateIcon(meta.icon);
  // Drives the framer-motion `animate` prop on the stacked file sheets.
  // We track hover with React state (rather than CSS `group-hover`) because
  // framer-motion's spring physics need a real value change to animate.
  const [isHovered, setIsHovered] = useState(false);

  const logoNames = useMemo(() => {
    const names: string[] = [];
    for (const entry of meta.canonical_stack) {
      if (names.length >= 4) break;
      if (typeof entry === 'string') names.push(entry);
      else names.push(entry.name);
    }
    return names;
  }, [meta.canonical_stack]);

  return (
    <Link
      href={`/templates/${template.template_id}`}
      aria-label={`Open template: ${meta.title}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsHovered(true)}
      onBlur={() => setIsHovered(false)}
      className={cn(
        // Outer shell — Figma: bg-stone-200, p-4px, rounded-24px
        'group relative block aspect-[4/5] w-full overflow-hidden rounded-[24px] bg-stone-200 p-1',
        // Hover: lift + drop shadow (preserved)
        'transition-all duration-300 ease-out',
        'hover:-translate-y-0.5 hover:shadow-[0px_18px_50px_-20px_rgba(0,0,0,0.1)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background'
      )}
    >
      {/* Bookmark button — absolute on outer shell */}
      <button
        type="button"
        aria-label={isSaved ? 'Remove from saved' : 'Save template'}
        aria-pressed={isSaved}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggleSave(template.template_id);
        }}
        className={cn(
          'absolute right-2.5 top-2.5 z-20 flex size-10 items-center justify-center rounded-full',
          'border-[1.5px] border-stone-200 bg-white text-stone-800 overflow-hidden',
          'transition-all duration-200 hover:bg-stone-50',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/40',
          isSaved ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
        )}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-[inherit]"
          style={{
            boxShadow:
              'inset 0px -2px 3px 0px rgba(0,0,0,0.1), inset 0px 4px 8px 0px rgba(255,255,255,0.9)',
          }}
        />
        {isSaved ? (
          <BookmarkCheck className="relative size-4" strokeWidth={2.4} />
        ) : (
          <Bookmark className="relative size-4" strokeWidth={2.4} />
        )}
      </button>

      {/*
        FRAME B — fills inside Frame A's 4px padding.
        Has the radial color as its background (the warm orange/peach tone
        that's revealed THROUGH the notch in the white SVG body above).

        Layer stack (bottom → top, per the user's spec):
          Frame B (radial color)  ← THIS DIV, no z
          File sheets             ← z-[1]
          SVG background (white)  ← z-[2], has the notch cutout
          Content (Frame C)       ← z-[3]
      */}
      <div
        // `pt-9` (36px) is the top padding the user spec'd. Because Frame D
        // inside uses `h-full`, the padding shrinks Frame D's height by 36px
        // — which in turn shrinks the SVG and Frame C inside Frame D.
        className="relative h-full overflow-hidden rounded-[20px] pt-12"
        style={{
          // Warm peach radial — what shows through the notch.
          background:
            'radial-gradient(120% 90% at 20% 18%, var(--orange-900) 0%, var(--stone-950) 30%, var(--orange-900) 60%, var(--stone-900) 100%)',
        }}
      >

        {/* Stacked file sheets — sit ABOVE Frame B (radial) but BELOW the
            white SVG body. They're visible only WHERE the white SVG has a
            notch (transparent area). Everywhere else, the white SVG covers
            them. On hover they spring UP into the notch area, becoming
            visible against the radial backdrop. */}
        <div className="pointer-events-none absolute inset-x-0 top-2 z-[1]">
          {FILE_VARIANTS.map((variants, i) => (
            <div
              key={i}
              // `left-1/2` + negative `margin-left` of half the width
              // centers each sheet horizontally without using `translate-x`
              // (which would conflict with framer-motion's transform output).
              className="absolute top-2 left-1/2 h-[120px] w-[100px]"
              style={{ marginLeft: -50 }}
            >
              <motion.div
                className="h-full w-full"
                initial={variants.closed}
                animate={isHovered ? variants.open : variants.closed}
                transition={FILE_SPRING}
              >
                <FileSheet />
              </motion.div>
            </div>
          ))}
        </div>

        {/*
          FRAME D — wraps the SVG background + Frame C content.
          Sits BELOW Frame B's 36px top padding and fills the remaining
          area (`relative h-full` → Frame B's content height). Because
          BOTH the SVG and Frame C are inside Frame D and use `absolute
          inset-0 size-full` / `h-full`, they both shrink/grow with Frame
          D — which is what the user's spec required: pt-9 on Frame B
          should affect the SVG height AND Frame C, in one wrapper.
        */}
        <div className="relative h-full">

          {/* SVG background — the WHITE card body with a NOTCH cut out at the
            top-left (from `background.svg`). Sits at z-[2], ABOVE the file
            sheets but BELOW the content. Where its path has fill, it COVERS
            the sheets behind it; where the notch is (no fill, transparent),
            the sheets show through against Frame B's radial backdrop. */}
          <svg
            aria-hidden
            className="pointer-events-none absolute inset-0 size-full z-[2]"
            viewBox="0 0 232 256"
            preserveAspectRatio="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <radialGradient
                id={`card-bg-${template.template_id}`}
                cx="0"
                cy="0"
                r="1"
                gradientTransform="matrix(232 256 -232 250.012 0 0)"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0.201418" stopColor="#FBFBF9" />
                <stop offset="0.85" stopColor="#E7E5E4" />
                <stop offset="1" stopColor="#F6F6F4" />
              </radialGradient>
            </defs>
            <path
              d="M20 0.5H73.7217C80.0116 0.500148 85.9157 3.53405 89.5771 8.64844L109.61 36.6318C113.46 42.0084 119.666 45.1981 126.278 45.1982H212C222.769 45.1982 231.5 53.9288 231.5 64.6982V236C231.5 246.77 222.77 255.5 212 255.5H20C9.23045 255.5 0.5 246.77 0.5 236V20L0.506836 19.4971C0.769372 9.12709 9.12709 0.769372 19.4971 0.506836L20 0.5Z"
              fill={`url(#card-bg-${template.template_id})`}
              stroke="#D6D3D1"
              strokeWidth={"2px"}
            />
          </svg>

          {/* Frame C — content: three vertical sections (icon top, category+title
            middle, logos bottom). Fills Frame D. `z-[3]` keeps it on top of
            the SVG (z-[2]) within Frame D. No top padding here because Frame
            B's pt-9 already provides the 36px gap above this. */}
          <div className="relative z-[3] flex h-full flex-col items-start px-4 pb-4 pt-3">

            {/* Icon badge — Figma: w-66 h-40 rounded-14 border-stone-300 bg-stone-800.
              Icon comes from `meta.icon` so each template has its own glyph. */}
            <div className="relative flex h-10 w-[66px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-stone-300">
              <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[14px] bg-stone-800" />
              <Icon className="relative size-6 text-stone-25" strokeWidth={1.6} />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-[inherit]"
                style={{
                  boxShadow:
                    'inset 0px -2px 3px 0px rgba(0,0,0,0.1), inset 0px -3px 5px 0px rgba(0,0,0,0.9)',
                }}
              />
            </div>

            {/* Middle — category + title vertically centered between the icon
              badge above and the logo row below. `flex-1` claims the remaining
              vertical space; `justify-center` centers the content within it. */}
            <div className="flex w-full flex-1 flex-col justify-center gap-0.5 text-left">
              {/* Category — Figma: text-sm/medium gray-500 */}
              <p className="text-sm font-medium leading-5 text-gray-500">
                {formatCategory(meta.category_tags[0] ?? 'Template')}
              </p>

              {/* Title — Instrument Serif (the same display face the home hero
                  uses via `font-heading`). Distinct from the Geist body type.
                  `leading-9` (36px) on `text-3xl` (30px) = ~1.2 ratio, the
                  standard for display serif. Previously `leading-6` (24px) was
                  SMALLER than the font-size, which clipped cap heights and
                  descenders between the two wrapped lines (`line-clamp-2`). */}
              <h3 className="font-heading line-clamp-2 text-3xl font-normal leading-8 text-stone-800">
                {meta.title}
              </h3>
            </div>

            {/* Bottom — stack logos. Hidden by default; expand in on hover/focus.
              Sitting in their own flex slot so the middle text content stays
              put when the logos appear/disappear. */}
            <div
              className={cn(
                'flex h-8 w-full shrink-0 -space-x-2',
                // Collapsed default: zero height, zero margin, invisible.
                'mt-0 max-h-0 overflow-hidden opacity-0',
                'transition-all duration-300 ease-out',
                // Reveal on hover (mouse) OR keyboard focus on the card link.
                'group-hover:mt-2 group-hover:max-h-8 group-hover:opacity-100',
                'group-focus-visible:mt-2 group-focus-visible:max-h-8 group-focus-visible:opacity-100'
              )}
            >
              {logoNames.map((n) => (
                <StackLogo key={n} name={n} />
              ))}
            </div>
          </div>
        </div>{/* /Frame D */}
      </div>{/* /Frame B */}
    </Link>
  );
}

export const TemplateCard = memo(TemplateCardInner);
TemplateCard.displayName = 'TemplateCard';

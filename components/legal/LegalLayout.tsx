'use client';

// Shared layout for legal + help + release-notes pages.
// Two variants:
//   `flat`      — every section expanded, floating TOC on the right for
//                 long-form documents (Privacy, Terms, Help).
//   `accordion` — each section is a native <details> element; first
//                 section is open by default so recent content is
//                 always visible. Used by Release Notes so users can
//                 scan headers without wading through prose.

import { useRef } from 'react';
import Link from 'next/link';
import { ChevronDown, LifeBuoy, Scale, ShieldCheck, Sparkles, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Logo } from '@/components/layout/Logo';
import { Divider } from '@/components/ui/divider';
import { DynamicIslandTOC } from '@/components/ui/dynamic-island-toc';
import { FeaturedIcon } from '@/components/ui/featured-icon';

/**
 * String → Lucide icon map. Callers pass a string name because
 * LegalLayout is a Client Component and its callers are Server
 * Components (privacy/terms/help/release-notes need to export
 * `metadata`, which is Server-only). Function references can't cross
 * that boundary — but strings serialize fine. Extend this map when
 * a new page needs a new icon.
 */
const LEGAL_ICONS: Record<string, LucideIcon> = {
  'shield-check': ShieldCheck,
  scale: Scale,
  sparkles: Sparkles,
  'life-buoy': LifeBuoy,
};

export type LegalIconName = keyof typeof LEGAL_ICONS;

export interface LegalSection {
  id: string;
  heading: string;
  content: React.ReactNode;
}

export interface LegalLayoutProps {
  title: string;
  lastUpdated: string;
  intro: string;
  sections: LegalSection[];
  contentId: string;
  /**
   * `flat` (default) — sections expanded, TOC on side. For long-form
   * documents like Privacy / Terms / Help.
   *
   * `accordion` — each section is a native <details> element. The
   * first section defaults to open (so the user sees recent content),
   * the rest are collapsed.
   */
  variant?: 'flat' | 'accordion';
  /**
   * Optional icon rendered in a `FeaturedIcon` tile beside the page
   * title. Pass one of the keys in the `LEGAL_ICONS` map (add a new
   * key + entry in that map if you need a new icon). We use a string
   * identifier instead of the Lucide component itself because
   * function references can't be passed from Server Components (the
   * pages that call this) to Client Components (this file).
   */
  icon?: LegalIconName;
}

/**
 * Single source of truth for legal-page text styles (Privacy + Terms).
 * Edit sizes / weights HERE — both pages stay in sync.
 */
const TEXT = {
  title: 'text-3xl font-semibold leading-[32px] tracking-tight text-foreground lg:text-4xl lg:leading-[40px]',
  date: 'text-sm font-medium lg:text-lg leading-5 text-muted-foreground',
  heading: 'mb-2 text-lg font-semibold leading-6 text-foreground lg:text-xl',
  body: 'text-sm font-normal leading-[22px] text-muted-foreground lg:text-lg lg:leading-[26px]',
} as const;

export function LegalLayout({
  title,
  lastUpdated,
  intro,
  sections,
  contentId,
  variant = 'flat',
  icon: iconName,
}: LegalLayoutProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const isAccordion = variant === 'accordion';
  // Resolve the caller's string identifier to the actual Lucide
  // component. This indirection is what allows Server Components to
  // pass an icon through — see LEGAL_ICONS + LegalLayoutProps.icon.
  const Icon = iconName ? LEGAL_ICONS[iconName] : undefined;

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-background text-foreground">
      {/* ── Scrollable area ─────────────────────────────────────────── */}
      <div
        ref={scrollRef}
        id={contentId}
        className="flex-1 overflow-y-auto overscroll-contain"
      >
        {/* Header — not sticky, no border, no bg, just logo */}
        <header className="px-5 pt-5 pb-2 lg:px-10">
          <Link href="/" aria-label="Back to home">
            <Logo />
          </Link>
        </header>

        {/* Content */}
        <main className="mx-auto max-w-3xl px-5 py-8 lg:px-10 lg:py-12">
          {/* Header row — FeaturedIcon tile + title + date. Icon is
              stacked ABOVE the title on mobile (icon is 48px, would
              cramp beside the wrap-wrapped title in narrow viewports)
              and inline BESIDE on desktop. Matches the /shared-
              blueprints header pattern. */}
          <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
            {Icon && <FeaturedIcon icon={Icon} type="md" />}
            <div className="flex flex-1 flex-col gap-2 min-w-0">
              <h1 className={TEXT.title}>{title}</h1>
              <p className={TEXT.date}>{lastUpdated}</p>
            </div>
          </div>

          {/* Intro */}
          <p className={TEXT.body}>{intro}</p>

          <Divider type="no-text" className="my-6" />

          {/* Sections */}
          {isAccordion ? (
            // Accordion variant — each section is a native <details>.
            // Native <details>/<summary> gives us free keyboard support
            // (Enter/Space toggles), correct ARIA, and no JS state to
            // maintain. First section is open by default so the recent
            // release is visible on load. Chevron rotation is driven by
            // the `group-open:` variant Tailwind ships out of the box.
            <div className="flex flex-col gap-3">
              {sections.map((s, i) => (
                <details
                  key={s.id}
                  id={s.id}
                  open={i === 0}
                  className={cn(
                    'group scroll-mt-6 rounded-[16px] border border-border bg-card',
                    'transition-colors hover:border-foreground/20',
                  )}
                >
                  <summary
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-4 rounded-[16px] px-5 py-4',
                      'list-none [&::-webkit-details-marker]:hidden',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/40',
                    )}
                  >
                    <h2 className={cn(TEXT.heading, 'mb-0')}>{s.heading}</h2>
                    <ChevronDown
                      className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
                      aria-hidden
                    />
                  </summary>
                  <div
                    className={cn(
                      'space-y-3 border-t border-border px-5 pt-4 pb-5 [&_strong]:text-inherit',
                      TEXT.body,
                    )}
                  >
                    {s.content}
                  </div>
                </details>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-8">
              {sections.map((s) => (
                <section key={s.id} id={s.id} className="scroll-mt-6">
                  <h2 className={TEXT.heading}>{s.heading}</h2>
                  <div className={cn('space-y-3 [&_strong]:text-inherit', TEXT.body)}>
                    {s.content}
                  </div>
                </section>
              ))}
            </div>
          )}

          {/* Bottom padding so last section isn't hidden behind the island */}
          <div className="h-28" />
        </main>
      </div>

      {/* Floating island TOC. Rendered for BOTH variants — invaluable
          once release-notes has 10+ entries or a legal doc has many
          sections. In accordion mode the h2 lives INSIDE the summary
          (always visible even when the section is collapsed), so the
          same `h2` selector works for both — clicking a TOC entry
          scrolls the summary into view, and the user can click to
          expand from there. */}
      <DynamicIslandTOC
        scrollRef={scrollRef}
        contentSelector={`#${contentId} h2`}
      />
    </div>
  );
}

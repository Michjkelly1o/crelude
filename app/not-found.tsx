/**
 * Root 404 page (audit § 1.8).
 *
 * Catches:
 *   - Unmatched URLs anywhere in the App Router tree (typo'd paths,
 *     legacy slugs the user bookmarked, share-link drift after a slug
 *     rename).
 *   - Explicit `notFound()` calls from Server Components — currently
 *     only `app/templates/[id]/page.tsx` does this, but it has its own
 *     `not-found.tsx` for template-specific recovery messaging.
 *
 * Renders inside the root layout so the user keeps Clerk auth context,
 * the theme, fonts, etc — no naked browser-error page. The original
 * complaint in the audit was that a typo'd `/templates/<id>` (one of
 * the retired legacy slugs) bubbled to Next's bare default; the
 * template-specific 404 alongside this one handles that branch directly,
 * and this file catches everything else.
 *
 * Server Component on purpose — no client interactivity required, so
 * we keep the static fast path. `<GradientBackground />` is a Client
 * Component but Server Components can render Client Components, so the
 * warm ambient backdrop matches the home page without forcing the
 * whole route to ship a client bundle.
 */
import type { Metadata } from 'next';
import Link from 'next/link';

import { GradientBackground } from '@/components/ui/gradient-background';
import { buttonInnerVariants, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Page not found — Crelude',
};

// "ANSI Shadow"-style ASCII "404". Rendered inside a <pre> with
// `font-mono` and `whitespace-pre` so the block-drawing characters
// line up across every theme/font. Faded via `text-foreground/30` so
// it reads as decoration, not the headline.
const ASCII_404 = String.raw`
██╗  ██╗ ██████╗ ██╗  ██╗
██║  ██║██╔═████╗██║  ██║
███████║██║██╔██║███████║
╚════██║████╔╝██║╚════██║
     ██║╚██████╔╝     ██║
     ╚═╝ ╚═════╝      ╚═╝
`.trim();

export default function NotFound() {
  return (
    <>
      {/* Same warm-stone ambient backdrop the home page uses, so the
          404 doesn't read as a different surface. `fixed inset-0 -z-10`
          inside the component keeps it behind everything. */}
      <GradientBackground />

      <main
        id="main-content"
        tabIndex={-1}
        className="relative flex min-h-svh items-center justify-center px-5 py-12 sm:px-6 sm:py-16"
      >
        {/* Content card — matches the WelcomeCard / IdeaCardStack chrome:
            rounded-2xl, border-border, bg-card with light backdrop blur
            so the gradient still shows through. */}
        <div
          className={cn(
            'w-full max-w-lg space-y-7 rounded-2xl border border-border bg-card/85 p-7 backdrop-blur-sm',
            'shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)] sm:space-y-8 sm:p-10',
          )}
        >
          {/* ASCII 404 — decorative, hidden from screen readers since
              the `<h1>` below carries the real semantic message. */}
          <pre
            aria-hidden="true"
            className={cn(
              'overflow-x-auto whitespace-pre text-center font-mono leading-tight',
              'text-foreground/35 text-[10px] sm:text-sm',
            )}
          >
            {ASCII_404}
          </pre>

          {/* Heading block */}
          <div className="space-y-2 text-center">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Page not found
            </p>
            <h1 className="text-2xl font-semibold leading-tight text-foreground sm:text-3xl">
              We couldn&apos;t find that page.
            </h1>
            <p className="mx-auto max-w-sm text-sm leading-relaxed text-muted-foreground">
              The page you tried to reach doesn&apos;t exist, was moved, or the
              link you followed was wrong.
            </p>
          </div>

          {/* CTA — back to home. Single button is the right shape here: the
              user didn't pick a destination, so the only meaningful next
              step is the app's entry surface. */}
          <div className="flex justify-center">
            <Link
              href="/"
              className={cn(
                buttonVariants({ hierarchy: 'Primary', size: 'md' }),
                'no-underline',
              )}
            >
              <span className={buttonInnerVariants({ hierarchy: 'Primary', size: 'md' })}>
                <span>Home</span>
              </span>
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}

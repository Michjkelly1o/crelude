/**
 * Template-specific 404 (audit § 1.8, optional fix).
 *
 * Fires when `app/templates/[id]/page.tsx` calls `notFound()` for an
 * unknown template id. Catches:
 *   - Old / retired template slugs that users may have bookmarked.
 *   - Typo'd share links.
 *   - Template ids removed in a later deploy.
 *
 * Distinct from the root `app/not-found.tsx` because the recovery copy
 * + CTA is template-specific (link to the gallery) — generic 404 copy
 * would lose that "you were trying to view a template" context.
 *
 * Server Component on purpose; no client state needed.
 */
import type { Metadata } from 'next';
import Link from 'next/link';

import { buttonInnerVariants, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Template not found — Crelude',
};

export default function TemplateNotFound() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-screen items-center justify-center bg-background px-6 py-16"
    >
      <div className="w-full max-w-md space-y-6 text-center">
        <div className="space-y-2">
          <p className="text-sm font-medium uppercase tracking-wider text-muted-foreground">
            Template not found
          </p>
          <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">
            That template no longer exists.
          </h1>
          <p className="text-sm text-muted-foreground">
            It may have been removed in a recent update, or the link you
            followed was wrong. Browse the gallery for the current set of
            curated templates.
          </p>
        </div>

        <div className="flex flex-col items-center gap-2 sm:flex-row sm:justify-center">
          <Link
            href="/templates"
            className={cn(
              buttonVariants({ hierarchy: 'Primary', size: 'md' }),
              'no-underline',
            )}
          >
            <span className={buttonInnerVariants({ hierarchy: 'Primary', size: 'md' })}>
              <span>Browse templates</span>
            </span>
          </Link>
          <Link
            href="/"
            className={cn(
              buttonVariants({ hierarchy: 'Secondary gray', size: 'md' }),
              'no-underline',
            )}
          >
            <span className={buttonInnerVariants({ hierarchy: 'Secondary gray', size: 'md' })}>
              <span>Home</span>
            </span>
          </Link>
        </div>
      </div>
    </main>
  );
}

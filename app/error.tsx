'use client';

/**
 * Segment-level error boundary (audit § 1.8).
 *
 * Catches any error thrown inside the root layout's `{children}` tree
 * EXCEPT for ones that escape past the layout — those still fall through
 * to `global-error.tsx`. Crucially, this boundary preserves the layout
 * chrome (font CSS, ThemeProvider, ClerkProvider, Sentry user context)
 * so the user lands on a styled recovery screen instead of Next.js's
 * bare default UI.
 *
 * The previous behavior was "any runtime error in `/` bubbles to
 * Next.js's bare default" — users got stuck on a blank page with no
 * recovery path. Now they get:
 *   1. A clear "something went wrong" message,
 *   2. A "Try again" button that calls `reset()` to re-render the
 *      segment (recovers from transient client-side errors without a
 *      full reload),
 *   3. A "Home" link as the fallback navigation — uses a full reload
 *      (`<a href="/">`) so the recovery is robust even when the client
 *      bundle itself is the source of the error,
 *   4. A trace id (the React-error `digest`) so support can correlate
 *      this error with the Sentry event captured below.
 */
import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';

import { Button, buttonInnerVariants, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error, {
      tags: { boundary: 'app/error.tsx' },
      extra: { digest: error.digest },
    });
  }, [error]);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-screen items-center justify-center bg-background px-6 py-16"
    >
      <div className="w-full max-w-md space-y-6 text-center">
        <div className="space-y-2">
          <p className="text-sm font-medium uppercase tracking-wider text-muted-foreground">
            Unexpected error
          </p>
          <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">
            Something went wrong.
          </h1>
          <p className="text-sm text-muted-foreground">
            The page hit an unexpected error. You can retry or head back home —
            the error has been reported automatically.
          </p>
        </div>

        <div className="flex flex-col items-center gap-2 sm:flex-row sm:justify-center">
          <Button onClick={reset} hierarchy="Primary" size="md">
            Try again
          </Button>
          {/*
            Hard navigation (plain anchor → full reload) is the deliberate
            choice for the fallback. If the JS bundle itself is what's
            broken, a SPA `<Link>` would route to "/" using the same broken
            bundle and the user would be no better off. The reload purges
            client state.
          */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/"
            className={cn(
              buttonVariants({ hierarchy: 'Secondary gray', size: 'md' }),
              'no-underline',
            )}
          >
            <span className={buttonInnerVariants({ hierarchy: 'Secondary gray', size: 'md' })}>
              <span>Home</span>
            </span>
          </a>
        </div>

        {error.digest ? (
          <p className="text-xs text-muted-foreground">
            Trace id:{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.7rem] text-foreground">
              {error.digest}
            </code>
          </p>
        ) : null}
      </div>
    </main>
  );
}

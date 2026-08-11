'use client';

/**
 * Shared "you need an account" state for the secondary-generation surfaces
 * (Database Schema, Alternative Tools, AI Prompts) when the viewer isn't
 * signed in — e.g. someone opening a shared blueprint in a logged-out
 * browser. Those routes 401 for anonymous requests; before this component
 * the modals surfaced the raw "Unauthenticated" error + a "Try again" button
 * that just re-fired the same doomed request. Now they render a friendly
 * prompt with a real Log in / Sign up call-to-action.
 *
 * The CTA is a plain anchor to `/sign-in` (Clerk's hosted sign-in page, which
 * links onward to sign-up). A full navigation is intentional — it leaves the
 * read-only shared view for the auth flow.
 */
import { LogIn } from 'lucide-react';

import { buttonInnerVariants, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function AuthRequiredState({
  /** Verb phrase completing "…create an account to {action}". */
  action = 'use this feature',
}: {
  action?: string;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
      <div className="flex size-10 items-center justify-center rounded-full border border-border bg-secondary">
        <LogIn className="size-5 text-foreground" aria-hidden />
      </div>
      <div>
        <p className="text-sm font-medium text-foreground">
          Create a free account to continue
        </p>
        <p className="mt-1 max-w-sm text-xs text-emphasis-muted">
          Sign in to {action}, then duplicate this blueprint to your workspace.
        </p>
      </div>
      <a
        href="/sign-in"
        className={cn(buttonVariants({ hierarchy: 'Primary', size: 'sm' }), 'no-underline')}
      >
        <span className={buttonInnerVariants({ hierarchy: 'Primary', size: 'sm' })}>
          <span>Log in</span>
        </span>
      </a>
    </div>
  );
}

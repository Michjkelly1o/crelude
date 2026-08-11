'use client';

/**
 * Attaches the signed-in Clerk user to every Sentry event in the browser.
 * Without this, the Sentry dashboard shows errors with no idea WHO hit them
 * — you can't filter "what's user X seeing?" or count distinct users
 * affected by a regression.
 *
 * Mount once near the root (inside ClerkProvider so `useUser` works). The
 * component renders nothing — it's a side-effect island.
 *
 * Server-side errors don't get user context this way (Sentry runs in a
 * separate scope on the server). For per-route attribution we'd add
 * `Sentry.setUser` inside individual route handlers after `auth()` — can
 * layer on later if we need it.
 */

import { useEffect } from 'react';
import { useUser } from '@clerk/nextjs';
import * as Sentry from '@sentry/nextjs';

export function SentryUserSync() {
  const { user, isLoaded } = useUser();

  useEffect(() => {
    if (!isLoaded) return;
    if (user) {
      Sentry.setUser({
        id: user.id,
        email: user.primaryEmailAddress?.emailAddress,
        username: user.username ?? user.fullName ?? undefined,
      });
    } else {
      // Signed out → clear the user from Sentry's scope so subsequent
      // errors aren't tagged with the previous session.
      Sentry.setUser(null);
    }
  }, [user, isLoaded]);

  return null;
}

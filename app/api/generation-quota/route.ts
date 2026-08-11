/**
 * GET `/api/generation-quota` — returns the signed-in user's current
 * generation budget. Powers the "Generation X/Y left" pill in the sidebar.
 *
 * Response shape:
 *   { unlimited: true }                                              // admin
 *   { unlimited: false, daily: { used: N, limit: M, remaining: K } } // regular user
 *
 * 401 if not signed in. 200 with a degraded payload if the count query
 * fails — UI shows "—" rather than blocking the app.
 */
import { auth } from '@clerk/nextjs/server';
import * as Sentry from '@sentry/nextjs';

import {
  countGenerationsSince,
  getBypassUserIds,
  getDailyQuota,
} from '@/lib/generation-quota';

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return Response.json(
      { error: 'Not signed in', code: 'UNAUTHENTICATED' },
      { status: 401 }
    );
  }
  Sentry.setUser({ id: userId });

  if (getBypassUserIds().has(userId)) {
    return Response.json({ unlimited: true });
  }

  const limit = getDailyQuota();
  const used = await countGenerationsSince(userId, 24 * 60 * 60 * 1000);
  if (used === null) {
    // Degraded: don't break the UI on a transient Supabase hiccup.
    return Response.json({ unlimited: false, daily: { used: 0, limit, remaining: limit } });
  }
  return Response.json({
    unlimited: false,
    daily: { used, limit, remaining: Math.max(0, limit - used) },
  });
}

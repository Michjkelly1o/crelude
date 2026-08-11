/**
 * POST /api/account/delete — wipes every row owned by the signed-in user from
 * Supabase, then deletes the Clerk user. After this returns, the client should
 * call `signOut()` and route to /sign-in.
 *
 * Requires the standard Clerk env `CLERK_SECRET_KEY` (used by `clerkClient()`).
 *
 * SAFETY GATE (audit 2026-07-01, H5): the request body MUST include
 * `{ confirm: "<user's primary email address>" }`. This is a defense-in-
 * depth guard on top of the auth cookie:
 *
 *   - A signed-in user typing their own email into the delete modal
 *     proves intent — a stray click or misfire can't wipe their data.
 *   - A CSRF-style forced POST from another origin can't succeed
 *     without knowing the victim's email (Clerk's SameSite=Lax
 *     already blocks most CSRF, but the guard is here whether or
 *     not the browser honors it).
 *   - Case-insensitive match with trim() so a caller pasting an
 *     email with an accidental trailing space doesn't get punished.
 *
 * The UI (`delete-account-modal.tsx`) surfaces this as a required
 * text field with an "type your email to continue" prompt — the API
 * enforces the same contract server-side, so bypassing the UI still
 * fails safely.
 */
import { auth, clerkClient } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';

import { getServiceSupabase } from '@/lib/supabase-server';

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  }
  Sentry.setUser({ id: userId });

  // ── Confirmation gate ──────────────────────────────────────
  let confirm: string | undefined;
  try {
    const body = (await req.json()) as { confirm?: unknown };
    if (typeof body.confirm === 'string') confirm = body.confirm.trim();
  } catch {
    return NextResponse.json(
      { error: 'Body must be { confirm: "<your email>" }' },
      { status: 400 },
    );
  }
  if (!confirm) {
    return NextResponse.json(
      { error: 'Missing confirmation. Type your email address to proceed.' },
      { status: 400 },
    );
  }

  // Resolve the caller's email to compare against `confirm`. Failure to
  // load the Clerk user is a 500 (not 400) because the caller isn't at
  // fault — the delete would fail at step 2 anyway.
  let expectedEmail: string | null = null;
  try {
    const clerk = await clerkClient();
    const clerkUser = await clerk.users.getUser(userId);
    expectedEmail =
      clerkUser.emailAddresses.find((e) => e.id === clerkUser.primaryEmailAddressId)
        ?.emailAddress ?? null;
  } catch (err) {
    console.error('[/api/account/delete] failed to load Clerk user:', err);
    return NextResponse.json(
      { error: 'Could not verify your account. Try again in a moment.' },
      { status: 500 },
    );
  }
  if (!expectedEmail) {
    return NextResponse.json(
      { error: 'Your account has no primary email; contact support.' },
      { status: 500 },
    );
  }
  // Case-insensitive comparison — email addresses are case-insensitive
  // in the local-part per RFC 5321 §2.4 in practice, and Clerk lowercases
  // on storage anyway, but we lowercase both sides to be safe.
  if (confirm.toLowerCase() !== expectedEmail.toLowerCase()) {
    return NextResponse.json(
      { error: 'That email does not match your account. Deletion cancelled.' },
      { status: 400 },
    );
  }

  // 1. Wipe every blueprint row for this user. Run first so failure here doesn't
  //    orphan the Clerk user.
  try {
    const supabase = getServiceSupabase();
    const { error } = await supabase.from('blueprints').delete().eq('user_id', userId);
    if (error) {
      console.error('[/api/account/delete] supabase wipe failed:', error);
      return NextResponse.json(
        { error: 'Could not delete your stored data. Try again in a moment.' },
        { status: 500 }
      );
    }
  } catch (err) {
    console.error('[/api/account/delete] supabase unreachable:', err);
    return NextResponse.json(
      { error: 'Could not reach our database. Try again in a moment.' },
      { status: 500 }
    );
  }

  // 2. Delete the Clerk user. clerkClient() throws if CLERK_SECRET_KEY is missing.
  try {
    const clerk = await clerkClient();
    await clerk.users.deleteUser(userId);
  } catch (err) {
    console.error('[/api/account/delete] clerk delete failed:', err);
    return NextResponse.json(
      { error: 'Your data was removed but the account could not be deleted. Contact support.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}

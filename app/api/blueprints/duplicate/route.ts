/**
 * POST /api/blueprints/duplicate
 *
 * Copies a PUBLIC shared blueprint into the caller's account. This is
 * the "Duplicate this blueprint" action on the read-only `/shared/{slug}`
 * page — anonymous visitors get bounced to the sign-in prompt first, so
 * every request that reaches this handler is authenticated.
 *
 * Request body: `{ share_slug: string }`.
 *   `share_slug` MUST point at a row where `is_public = true`. Only
 *   PUBLIC rows can be duplicated by third parties — this route is not
 *   a general-purpose "copy any blueprint" mechanism.
 *
 * Response (200 OK):
 *   { ok: true, blueprint: Blueprint }
 *
 * The duplicated row:
 *   - Owned by the CALLER (`user_id = auth().userId`)
 *   - is_public = false, share_slug = null (the copy is private by
 *     default; the new owner can share it if they want)
 *   - is_starred = false, mutation_version resets
 *   - Title gets a `"(Copy)"` suffix so the new owner can spot it in
 *     their Recents list
 *
 * SECURITY notes:
 *   - The source lookup requires `is_public = true`. Duplicating a
 *     private blueprint by id is not possible through this route.
 *   - The insert doesn't accept a caller-supplied `user_id` — the
 *     value is always the auth()-resolved Clerk id. Defense against
 *     an attacker copying to a victim's account.
 */
import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';

import { consumeIpToken, extractClientIp } from '@/lib/ip-rate-limit';
import { getServiceSupabase } from '@/lib/supabase-server';

const SLUG_RE = /^[A-Za-z0-9]{12}$/;

export async function POST(req: Request) {
  // Audit hardening M-3: per-IP rate limit gate. Duplicate creates a
  // new blueprint row per call — unbounded repetition would bloat
  // the caller's own account. 20/min bucket shared with other
  // rate-limited endpoints.
  const ipResult = await consumeIpToken(extractClientIp(req));
  if (!ipResult.allowed) {
    const retryAfterSec = Math.ceil(ipResult.retryAfterMs / 1000);
    return NextResponse.json(
      {
        error: `Too many requests from this network. Please wait ${retryAfterSec}s and try again.`,
        code: 'IP_RATE_LIMITED',
      },
      { status: 429, headers: { 'Retry-After': String(retryAfterSec) } },
    );
  }

  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  }
  Sentry.setUser({ id: userId });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const parsed = (body ?? {}) as { share_slug?: unknown };
  if (typeof parsed.share_slug !== 'string' || !SLUG_RE.test(parsed.share_slug)) {
    return NextResponse.json(
      { error: 'Body must be { share_slug: string } (12 base62 chars)' },
      { status: 400 },
    );
  }
  const slug = parsed.share_slug;

  try {
    const supabase = getServiceSupabase();

    // Fetch the source blueprint (public rows only — same filter as the
    // public GET endpoint). If the owner has since revoked share, or
    // the slug is bogus, the caller gets 404 and no data leaks.
    const { data: source, error: fetchError } = await supabase
      .from('blueprints')
      .select(
        `
        title,
        input_text,
        comfort_level,
        primary_goal,
        text_result,
        hero_metrics,
        architect_advisory,
        workflow_json,
        is_valid,
        rejection_message,
        requires_database,
        canonical_stack
      `,
      )
      .eq('is_public', true)
      .eq('share_slug', slug)
      .maybeSingle();
    if (fetchError) {
      Sentry.captureException(fetchError);
      return NextResponse.json({ error: 'Database error' }, { status: 500 });
    }
    if (!source) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    // Build the insert payload. The caller's user_id + private defaults
    // for share/star are enforced HERE — the source's public/starred
    // flags are intentionally NOT carried over.
    const now = new Date().toISOString();
    const insertPayload = {
      user_id: userId,
      title: `${source.title} (Copy)`.slice(0, 500),
      input_text: source.input_text,
      comfort_level: source.comfort_level,
      primary_goal: source.primary_goal,
      text_result: source.text_result,
      hero_metrics: source.hero_metrics,
      architect_advisory: source.architect_advisory,
      workflow_json: source.workflow_json,
      is_valid: source.is_valid,
      rejection_message: source.rejection_message,
      requires_database: source.requires_database,
      canonical_stack: source.canonical_stack,
      is_starred: false,
      is_public: false,
      share_slug: null,
      share_created_at: null,
      created_at: now,
      updated_at: now,
    };

    const { data: inserted, error: insertError } = await supabase
      .from('blueprints')
      .insert(insertPayload)
      .select('*')
      .single();
    if (insertError) {
      Sentry.captureException(insertError);
      return NextResponse.json({ error: 'Database error' }, { status: 500 });
    }

    return NextResponse.json({ ok: true, blueprint: inserted });
  } catch (err) {
    Sentry.captureException(err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

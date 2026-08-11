/**
 * GET /api/shared/:slug — PUBLIC endpoint. No auth required.
 *
 * Fetches a blueprint by its public share slug. The row is only returned
 * if `is_public = true` on the DB row — a slug pointing at a row whose
 * owner has since revoked share returns 404, matching the visible URL
 * behavior expected by clients.
 *
 * The service-role Supabase client bypasses RLS (denied-by-default for
 * anon), which is the correct isolation model here: RLS stays paranoid
 * so a leaked anon key can't read ANY row directly, and public access
 * flows exclusively through this route with an `.eq('is_public', true)`
 * filter as the sole gate. If the filter is ever removed, the public
 * DB anon path is still blocked.
 *
 * Response fields intentionally omit ownership + version metadata:
 *   - `user_id` is stripped so an anonymous viewer can't correlate a
 *     shared blueprint with a Clerk id.
 *   - Version history (`versions`, `current_version_index`,
 *     `mutation_version`) is omitted — the shared view is a snapshot
 *     of the current top-level fields, not a version browser.
 *
 * Public routes bypass Clerk's middleware gate via the allow-list in
 * `proxy.ts` → `isPublicRoute` also allows /api/shared/*.
 */
import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';

import { consumeIpToken, extractClientIp } from '@/lib/ip-rate-limit';
import { getServiceSupabase } from '@/lib/supabase-server';

type Params = { params: Promise<{ slug: string }> };

/**
 * Slug shape guard. Must match the shape emitted by the share route:
 * 12 chars, base62. Reject anything else with 400 instead of hitting
 * the DB — cheap defense against enumeration probes.
 */
const SLUG_RE = /^[A-Za-z0-9]{12}$/;

export async function GET(req: Request, { params }: Params) {
  // Audit hardening M-3: per-IP rate limit. Public endpoint that could
  // otherwise be scraped for enumeration or DoS'd via bogus slugs. The
  // regex guard below already rejects malformed slugs at zero DB cost,
  // but the IP gate caps total throughput per network so a rapid-fire
  // scanner can't burn Supabase egress. 20/min bucket shared with
  // other rate-limited endpoints.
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

  const { slug } = await params;
  if (!SLUG_RE.test(slug)) {
    return NextResponse.json({ error: 'Invalid share slug' }, { status: 400 });
  }

  try {
    const supabase = getServiceSupabase();
    // The two-clause filter (`is_public = true` AND `share_slug = slug`)
    // means a revoked share OR a mistyped slug both hit 404 — same UX,
    // safer response surface (no distinguishing signal for enumeration).
    const { data, error } = await supabase
      .from('blueprints')
      .select(
        `
        id,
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
        canonical_stack,
        is_public,
        share_slug,
        share_created_at,
        created_at,
        updated_at
      `,
      )
      .eq('is_public', true)
      .eq('share_slug', slug)
      .maybeSingle();
    if (error) {
      Sentry.captureException(error);
      return NextResponse.json({ error: 'Database error' }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    return NextResponse.json(data);
  } catch (err) {
    Sentry.captureException(err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

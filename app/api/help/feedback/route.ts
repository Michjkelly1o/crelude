/**
 * POST /api/help/feedback — record a thumbs-up/down vote on a help article.
 *
 * Request body: `{ articleSlug: string, helpful: boolean }`
 * Response: 200 OK on success, 400/429/500 on failures.
 *
 * PUBLIC endpoint — accepts anonymous feedback (user_id null in DB).
 * A signed-in Clerk user gets their id stamped for future analytics.
 *
 * Defense against spam:
 *   1. IP rate limit — same 20/min bucket as other public endpoints
 *   2. Slug regex — rejects malformed slugs pre-DB (cheap)
 *   3. Dedup hash — (article_slug || ip || user_agent) SHA-256 stored
 *      in `submission_hash`. Repeat submissions from the same fingerprint
 *      return 200 OK without a new insert (idempotent — the UI shows
 *      "Thanks for your feedback" either way, so retry-safe on network
 *      hiccups)
 */
import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import * as Sentry from '@sentry/nextjs';

import { consumeIpToken, extractClientIp } from '@/lib/ip-rate-limit';
import { getServiceSupabase } from '@/lib/supabase-server';

const SLUG_RE = /^[a-z0-9-]{1,120}$/;

export async function POST(req: Request) {
  // 1. IP rate limit — protects against thumb-bombing an article to skew
  // aggregate helpfulness stats.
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

  // 2. Body validation
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const parsed = (body ?? {}) as { articleSlug?: unknown; helpful?: unknown };
  if (
    typeof parsed.articleSlug !== 'string' ||
    !SLUG_RE.test(parsed.articleSlug)
  ) {
    return NextResponse.json(
      { error: 'Body.articleSlug must be a valid slug' },
      { status: 400 },
    );
  }
  if (typeof parsed.helpful !== 'boolean') {
    return NextResponse.json(
      { error: 'Body.helpful must be a boolean' },
      { status: 400 },
    );
  }

  // 3. Attach caller identity (optional). Anonymous submissions allowed.
  const { userId } = await auth();

  // 4. Build the dedup fingerprint. Not cryptographically strong — the
  // point is "same person + same browser + same article = one row".
  const ip = extractClientIp(req);
  const userAgent = req.headers.get('user-agent') || '';
  const submissionHash = createHash('sha256')
    .update(`${parsed.articleSlug}::${ip}::${userAgent}`)
    .digest('hex');

  try {
    const supabase = getServiceSupabase();

    // Dedup check — if this fingerprint already voted on this article,
    // return 200 without inserting again. Idempotent for network retries.
    const { data: existing } = await supabase
      .from('article_feedback')
      .select('id')
      .eq('article_slug', parsed.articleSlug)
      .eq('submission_hash', submissionHash)
      .maybeSingle();
    if (existing) {
      return NextResponse.json({ ok: true, deduped: true });
    }

    const { error } = await supabase.from('article_feedback').insert({
      article_slug: parsed.articleSlug,
      helpful: parsed.helpful,
      user_id: userId ?? null,
      submission_hash: submissionHash,
    });
    if (error) {
      Sentry.captureException(error);
      return NextResponse.json({ error: 'Database error' }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    Sentry.captureException(err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

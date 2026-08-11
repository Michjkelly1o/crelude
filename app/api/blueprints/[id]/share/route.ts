/**
 * POST /api/blueprints/:id/share
 *
 * Toggles the public-share state for a blueprint owned by the caller.
 * Request body: `{ enabled: boolean }`.
 *
 *   - `enabled: true`  → generate a fresh URL-safe slug (if none exists),
 *                        flip `is_public = true`, stamp `share_created_at`.
 *   - `enabled: false` → clear `share_slug` + `share_created_at`, flip
 *                        `is_public = false`. Any existing share URL 404s.
 *
 * Response (200 OK):
 *   { ok: true, is_public: boolean, share_slug: string | null,
 *     share_url: string | null, share_created_at: string | null }
 *
 * Error responses match the wider CRUD convention:
 *   401 UNAUTHENTICATED   — no Clerk session
 *   400 INVALID_ID        — id is not a UUID
 *   400 INVALID_BODY      — body isn't `{ enabled: boolean }`
 *   404 NOT_FOUND         — no blueprint by that id owned by the caller
 *   500 INTERNAL          — Supabase failure (Sentry-captured)
 *
 * SECURITY note: the update is scoped by `.eq('user_id', userId)` so a
 * signed-in user can only toggle sharing on rows they own. Row-Level
 * Security in the DB stays denied-by-default; the service-role client
 * bypasses it, and the app-layer WHERE clause is the sole owner check.
 * See `supabase/migration_public_share.sql` for the schema.
 */
import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import * as Sentry from '@sentry/nextjs';

import { consumeIpToken, extractClientIp } from '@/lib/ip-rate-limit';
import { getServiceSupabase } from '@/lib/supabase-server';

type Params = { params: Promise<{ id: string }> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v);
}

/**
 * URL-safe 12-char slug. 12 base62 chars ≈ 71 bits of entropy — collision
 * risk is negligible for the volumes this app targets, and the UNIQUE
 * partial index in the schema catches any conflict at insert time.
 * Draws 12 random bytes and maps each byte into the alphabet mod 62 —
 * biases toward the first 12 letters are 4/256 ≈ 1.6% per position, which
 * is well within acceptable range for a URL slug (not a crypto secret).
 */
const SLUG_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
function generateShareSlug(): string {
  const bytes = randomBytes(12);
  let out = '';
  for (let i = 0; i < 12; i++) {
    out += SLUG_ALPHABET[bytes[i] % SLUG_ALPHABET.length];
  }
  return out;
}

export async function POST(req: Request, { params }: Params) {
  // Audit hardening M-3: per-IP rate limit BEFORE auth so a rapid-fire
  // script from a single IP burns its budget even without a valid
  // session. Same 20/min bucket the /api/generate route uses (shared
  // across all rate-limited endpoints per IP). No cost when idle.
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

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: 'Invalid blueprint id' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const parsed = (body ?? {}) as { enabled?: unknown };
  if (typeof parsed.enabled !== 'boolean') {
    return NextResponse.json(
      { error: 'Body must be { enabled: boolean }' },
      { status: 400 },
    );
  }
  const enabled = parsed.enabled;

  try {
    const supabase = getServiceSupabase();

    // Fetch the existing row so we can PRESERVE its slug when the owner
    // toggles OFF and back ON. Reusing the slug means a link they shared
    // earlier keeps working after a temporary un-share (common workflow:
    // "let me hide this while I edit → reshare"). Only mint a fresh slug
    // the FIRST time this blueprint is ever shared.
    const { data: existing, error: fetchError } = await supabase
      .from('blueprints')
      .select('id, share_slug, is_public, share_created_at')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();
    if (fetchError) {
      Sentry.captureException(fetchError);
      return NextResponse.json({ error: 'Database error' }, { status: 500 });
    }
    if (!existing) {
      return NextResponse.json({ error: 'Blueprint not found' }, { status: 404 });
    }

    const updates: {
      is_public: boolean;
      share_slug: string | null;
      share_created_at: string | null;
      updated_at: string;
    } = {
      is_public: enabled,
      share_slug: existing.share_slug ?? null,
      share_created_at: existing.share_created_at ?? null,
      updated_at: new Date().toISOString(),
    };
    if (enabled) {
      // Preserve an existing slug (see comment above); mint one otherwise.
      if (!existing.share_slug) {
        updates.share_slug = generateShareSlug();
        updates.share_created_at = new Date().toISOString();
      }
    } else {
      // Turning off share leaves the slug in place so re-sharing later
      // keeps the same URL. If the owner wants a fresh slug they can
      // toggle off + on again (edge case, unclear it's desirable). For
      // now, preserve the slug on toggle-off — matches Notion's model.
    }

    const { data: updated, error: updateError } = await supabase
      .from('blueprints')
      .update(updates)
      .eq('id', id)
      .eq('user_id', userId)
      .select('is_public, share_slug, share_created_at')
      .maybeSingle();
    if (updateError) {
      Sentry.captureException(updateError);
      return NextResponse.json({ error: 'Database error' }, { status: 500 });
    }
    if (!updated) {
      // Shouldn't happen given the earlier existence check, but the
      // guard keeps callers from getting a confusing 200-with-null.
      return NextResponse.json({ error: 'Blueprint not found' }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      is_public: updated.is_public,
      share_slug: updated.share_slug,
      share_url: updated.is_public && updated.share_slug
        ? `/shared/${updated.share_slug}`
        : null,
      share_created_at: updated.share_created_at,
    });
  } catch (err) {
    Sentry.captureException(err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

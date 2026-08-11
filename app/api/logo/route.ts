/**
 * GET /api/logo?url=<encoded logo-CDN url>
 *
 * Same-origin proxy for external logo images. The workflow-diagram PNG export
 * (html-to-image) cannot reliably embed cross-origin images — re-serving them
 * from our own origin makes them embeddable, so logos appear in the export.
 *
 * SSRF-guarded: only the known logo CDN hosts may be proxied, https only.
 */
import { NextRequest, NextResponse } from 'next/server';

/**
 * Hosts allowed through the proxy. The SSRF guard MUST be a strict allow-list,
 * not a denylist — anything outside this set is rejected with 403 before we
 * touch the network. Order doesn't matter (it's a Set), but the rationale for
 * each entry does:
 *
 *   img.logo.dev      — primary logo CDN, produced by `buildStackLogoCandidates`
 *                       in lib/logo-url.ts. Default path for every tool in the
 *                       catalog when NEXT_PUBLIC_LOGO_DEV_PUBLISHABLE_KEY is set.
 *   logo.clearbit.com — legacy logo CDN, kept so historical blueprint payloads
 *                       (created before the logo.dev migration) keep rendering
 *                       correctly. `extractDomainFromLogoUrl` still recognizes
 *                       this host when an old payload's `logoUrl` field points
 *                       at it.
 * REMOVED 2026-07-01 (audit M5): `www.google.com` was previously allowed
 * as a fallback for the historical `https://www.google.com/s2/favicons?…`
 * path. The legacy fallback chain was removed months earlier; no code
 * path in this codebase produces those URLs anymore. Keeping the host
 * in the allow-list was a small but unnecessary security surface — a
 * bug in favicon serving there could have been proxied through our
 * origin. Removed after grep confirmed zero in-tree callers.
 *
 * Adding a new host here is a security decision: confirm the host serves
 * static image assets (no redirects to attacker-controlled hosts), only
 * exposes public CDN traffic, and is reachable over HTTPS.
 */
const ALLOWED_HOSTS = new Set([
  'img.logo.dev',
  'logo.clearbit.com',
]);

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('url');
  if (!raw) {
    return NextResponse.json({ error: 'Missing url' }, { status: 400 });
  }

  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid url' }, { status: 400 });
  }
  if (target.protocol !== 'https:' || !ALLOWED_HOSTS.has(target.hostname)) {
    return NextResponse.json({ error: 'Host not allowed' }, { status: 403 });
  }

  try {
    const upstream = await fetch(target.toString(), {
      headers: { Accept: 'image/*' },
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) {
      return NextResponse.json({ error: 'Upstream error' }, { status: 502 });
    }
    const contentType = upstream.headers.get('content-type') ?? 'image/png';
    if (!contentType.startsWith('image/')) {
      return NextResponse.json({ error: 'Not an image' }, { status: 502 });
    }
    const body = await upstream.arrayBuffer();
    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        // Cache hard — logos are effectively immutable per URL (size +
        // theme + brand domain are all baked in). 30-day browser cache,
        // 1-year CDN edge cache. `stale-while-revalidate` lets the CDN
        // serve a stale logo for a week while it revalidates in the
        // background, so an upstream blip never blanks tiles.
        'Cache-Control': 'public, max-age=2592000, s-maxage=31536000, stale-while-revalidate=604800, immutable',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Fetch failed' }, { status: 502 });
  }
}

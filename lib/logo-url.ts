/**
 * Logo.dev (https://img.logo.dev) URL helpers + legacy Clearbit support.
 * Uses NEXT_PUBLIC_LOGO_DEV_PUBLISHABLE_KEY when set (publishable / client-safe).
 */

export type LogoDevTheme = 'light' | 'dark' | 'auto';

// Default logo size. The five surfaces that render a logo all display it
// somewhere in 28-40px range, so a 64px asset is the ceiling we ever need
// at retina density (2x on the largest surface). The pre-Phase-4 default
// was 128px, which doubled the on-the-wire byte count for every logo.
// Call sites that need a larger asset pass `size` explicitly.
const DEFAULT_SIZE = 64;

/**
 * Extract brand domain from a logo CDN URL (Clearbit legacy or Logo.dev).
 * Returns e.g. `stripe.com`, or null if unrecognized.
 */
export function extractDomainFromLogoUrl(href: string): string | null {
  if (!href || typeof href !== 'string') return null;
  try {
    const u = new URL(href);
    const host = u.hostname.toLowerCase();
    if (host === 'logo.clearbit.com') {
      const seg = u.pathname.replace(/^\//, '').split('/')[0];
      return seg ? seg.trim() : null;
    }
    if (host === 'img.logo.dev') {
      const seg = u.pathname.replace(/^\//, '').split('/')[0];
      return seg ? seg.trim() : null;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Hostname (without a leading `www.`) parsed from any website URL. This is the
 * bridge that lets callers who only know a tool's website — the Financial
 * Forecast and the Workflow Diagram — resolve the SAME logo.dev image as the
 * Recommended Stack, instead of falling back to a low-res Google favicon.
 */
function hostFromWebsiteUrl(website: string): string | null {
  const w = (website ?? '').trim();
  if (!w) return null;
  try {
    const u = new URL(w.startsWith('http') ? w : `https://${w}`);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    return host || null;
  } catch {
    return null;
  }
}

/** Best-effort marketing site URL when only the logo image URL is known. */
export function inferWebsiteFromLogoUrl(logoUrl: string): string | null {
  const d = extractDomainFromLogoUrl(logoUrl);
  if (!d) return null;
  return `https://${d}`;
}

/**
 * Build a Logo.dev image URL. Theme should match the UI surface behind the logo
 * (`dark` for dark backgrounds, `light` for light — per Logo.dev docs).
 */
export function buildLogoDevUrl(
  domain: string,
  options: {
    theme: LogoDevTheme;
    size?: number;
    /** PNG recommended for transparency + theme adjustments. */
    format?: 'png' | 'webp' | 'jpg';
  }
): string {
  const params = new URLSearchParams();
  const pub = process.env.NEXT_PUBLIC_LOGO_DEV_PUBLISHABLE_KEY;
  if (pub) params.set('token', pub);
  params.set('theme', options.theme);
  params.set('format', options.format ?? 'png');
  params.set('size', String(options.size ?? DEFAULT_SIZE));
  params.set('retina', 'true');
  const q = params.toString();
  return `https://img.logo.dev/${encodeURIComponent(domain)}?${q}`;
}

/**
 * The logo image URL for a tool — ONE deterministic logo.dev image, so every
 * section (Recommended Stack, Financial Forecast, Workflow Diagram) renders the
 * IDENTICAL logo. The domain is taken from the logo CDN URL when available,
 * otherwise derived from the tool's website.
 *
 * Returned as a single-item array for the legacy `candidates[idx]` callers; on
 * load failure they fall back to their own placeholder — which is consistent
 * across sections too. (A previous multi-theme + Google-favicon fallback chain
 * could resolve to different images per section — the bug this removes.)
 */
export function buildStackLogoCandidates(
  logoUrl: string,
  websiteUrl: string,
  uiTheme: 'light' | 'dark'
): string[] {
  const domain =
    (logoUrl ? extractDomainFromLogoUrl(logoUrl) : null) ??
    hostFromWebsiteUrl(websiteUrl);

  if (domain) {
    return [buildLogoDevUrl(domain, { theme: uiTheme === 'dark' ? 'dark' : 'light' })];
  }
  if (logoUrl.trim()) {
    return [logoUrl.trim()];
  }
  return [];
}

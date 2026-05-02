/**
 * Logo.dev (https://img.logo.dev) URL helpers + legacy Clearbit support.
 * Uses NEXT_PUBLIC_LOGO_DEV_PUBLISHABLE_KEY when set (publishable / client-safe).
 */

export type LogoDevTheme = 'light' | 'dark' | 'auto';

const DEFAULT_SIZE = 128;

/** Dedupe while preserving order. */
function dedupeUrls(urls: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const u of urls) {
    const s = u.trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
}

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
 * Ordered list of image URLs to try: Logo.dev (theme → auto → alternate theme),
 * then legacy raw URL, then Google favicon fallback.
 */
export function buildStackLogoCandidates(
  logoUrl: string,
  websiteUrl: string,
  uiTheme: 'light' | 'dark'
): string[] {
  const list: string[] = [];
  const domain = logoUrl ? extractDomainFromLogoUrl(logoUrl) : null;

  if (domain) {
    const primary: LogoDevTheme = uiTheme === 'dark' ? 'dark' : 'light';
    const alternate: LogoDevTheme = uiTheme === 'dark' ? 'light' : 'dark';
    list.push(buildLogoDevUrl(domain, { theme: primary }));
    list.push(buildLogoDevUrl(domain, { theme: 'auto' }));
    list.push(buildLogoDevUrl(domain, { theme: alternate }));
  } else if (logoUrl.trim()) {
    list.push(logoUrl.trim());
  }

  const site =
    (websiteUrl && websiteUrl.trim()) ||
    (domain ? `https://${domain}` : inferWebsiteFromLogoUrl(logoUrl)) ||
    '';
  if (site) {
    try {
      const u = new URL(site.startsWith('http') ? site : `https://${site}`);
      const fav = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(u.hostname)}&sz=64`;
      list.push(fav);
    } catch {
      /* skip favicon */
    }
  }

  return dedupeUrls(list);
}

/**
 * robots.txt (audit 2026-07-01, M3).
 *
 * Now that the /templates, /shared/*, /, and /sign-in pages are public
 * (post-Phase-1 middleware inversion), crawlers can index them. This
 * file explicitly allows the public surface AND blocks the dev-test
 * routes + all API routes — /api/logo would waste crawler budget on
 * proxied CDN images, and the LLM-backed generation routes have quota
 * costs a crawler shouldn't burn through.
 *
 * `NEXT_PUBLIC_APP_URL` (or Vercel's `NEXT_PUBLIC_VERCEL_URL`) provides
 * the canonical origin for the sitemap link — falls back to a
 * placeholder in local dev so the file is still valid.
 */
import type { MetadataRoute } from 'next';

function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL;
  if (explicit) return explicit.replace(/\/$/, '');
  const vercel = process.env.NEXT_PUBLIC_VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  return 'http://localhost:3000';
}

export default function robots(): MetadataRoute.Robots {
  const site = getSiteUrl();
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/templates',
          '/templates/',
          '/shared/',
          '/sign-in',
          '/privacy',
          '/terms',
          '/release-notes',
          '/help',
        ],
        disallow: [
          '/api/',
          '/dev/',
          '/n8n-scaffold-test',
          '/pdf-test',
          '/database-schema-test',
          // Individual signed-in dashboards. These live under `/` too but
          // any URL with `?b=<id>` is a private surface — crawlers should
          // stop at the root.
          '/?b=',
          // Private per-user dashboard — not for search indexing.
          '/shared-blueprints',
        ],
      },
    ],
    sitemap: `${site}/sitemap.xml`,
  };
}

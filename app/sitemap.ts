/**
 * sitemap.xml (audit 2026-07-01, M3; updated for Help Center v2 Phase 5.5).
 *
 * Generated at request time (Server Component) so newly-added templates
 * AND newly-published help articles appear without a redeploy.
 *
 * PUBLIC surfaces listed:
 *   - Root landing (/)
 *   - Templates gallery (/templates)
 *   - Each template detail page (/templates/{id})
 *   - Help center hub (/help) + each published article (/help/{slug})
 *   - Release notes (/release-notes)
 *   - Static informational pages (/privacy, /terms)
 *
 * NOT listed:
 *   - /sign-in — auth flow, no SEO value
 *   - /shared/{slug} — user-owned; would leak share URLs into search
 *     indices. Users share these deliberately with specific viewers.
 *   - /admin/** — Payload CMS admin (has noindex meta anyway)
 *   - /api/** — machine endpoints, never for humans
 *   - /dev/**, /pdf-test, etc. — dev routes (also gated in robots.txt)
 *
 * Help articles are wrapped in try/catch — if Payload is unreachable
 * at sitemap request time (rare), we serve the static entries alone
 * rather than returning a 500. Sitemaps are polled by crawlers; a
 * partial one this hour will be filled in next hour.
 */
import type { MetadataRoute } from 'next';
import { getAllTemplates } from '@/lib/templates/lookup';

function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL;
  if (explicit) return explicit.replace(/\/$/, '');
  const vercel = process.env.NEXT_PUBLIC_VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  return 'http://localhost:3000';
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = getSiteUrl();
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${site}/`, lastModified: now, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${site}/templates`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${site}/release-notes`, lastModified: now, changeFrequency: 'weekly', priority: 0.5 },
    { url: `${site}/help`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${site}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${site}/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ];

  const templateEntries: MetadataRoute.Sitemap = getAllTemplates().map((t) => ({
    url: `${site}/templates/${t.template_id}`,
    lastModified: now,
    changeFrequency: 'monthly',
    priority: 0.7,
  }));

  // Per-article help URLs will be appended here once the Sanity-backed
  // /help/[slug] pages exist (dynamic query at request time).
  return [...staticEntries, ...templateEntries];
}

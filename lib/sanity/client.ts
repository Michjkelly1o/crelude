/**
 * Sanity read client for the public site.
 *
 * Used by Server Components + route handlers to fetch published Help
 * content. Configured for CDN reads (fast, cached) of PUBLISHED content
 * only — no token needed for that.
 *
 * `useCdn: true` serves from Sanity's global CDN (fast, eventually
 * consistent — content appears within seconds of publishing).
 *
 * Returns `null` when Sanity isn't configured yet (no env vars) so the
 * query layer can no-op gracefully instead of constructing a client
 * against an empty projectId. See `sanity/env.ts`.
 */
import { createClient, type SanityClient } from 'next-sanity';

import { apiVersion, dataset, isSanityConfigured, projectId } from '@/sanity/env';

export const sanityClient: SanityClient | null = isSanityConfigured
  ? createClient({
      projectId,
      dataset,
      apiVersion,
      useCdn: true,
      perspective: 'published',
    })
  : null;

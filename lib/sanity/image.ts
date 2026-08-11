/**
 * Sanity image URL builder.
 *
 * Turns a Sanity image reference (from an article's `featuredImage` or
 * an inline body image) into a CDN URL, with on-the-fly resize/crop/
 * format transformations. This is Sanity's built-in image CDN — the
 * reason we don't need R2/S3.
 *
 * Usage:
 *   urlForImage(article.featuredImage).width(1200).height(630).url()
 */
import imageUrlBuilder from '@sanity/image-url';
import type { SanityImageSource } from '@sanity/image-url';

import { dataset, isSanityConfigured, projectId } from '@/sanity/env';

// Only construct the builder when Sanity is actually configured. An empty or
// invalid projectId makes `imageUrlBuilder` throw AT MODULE LOAD ("projectId
// can only contain a-z, 0-9 and dashes") — which crashed the /help/[slug]
// build. Guarding here mirrors the null-client pattern in lib/sanity/client.ts.
const builder = isSanityConfigured ? imageUrlBuilder({ projectId, dataset }) : null;

/** Image-URL builder for a Sanity image ref, or `null` when Sanity isn't configured. */
export function urlForImage(source: SanityImageSource) {
  return builder ? builder.image(source).auto('format').fit('max') : null;
}

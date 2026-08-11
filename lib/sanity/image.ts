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

import { dataset, projectId } from '@/sanity/env';

const builder = imageUrlBuilder({ projectId, dataset });

export function urlForImage(source: SanityImageSource) {
  return builder.image(source).auto('format').fit('max');
}

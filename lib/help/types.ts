/**
 * TypeScript types for the Sanity-backed Help Center.
 *
 * Hand-written to mirror the schemas in `sanity/schemaTypes/`. When you
 * later run Sanity's typegen (`sanity typegen generate`) you can swap to
 * the generated types — but hand types keep the public site decoupled
 * from the Studio build and are easy to read.
 *
 * KEEP IN SYNC with:
 *   - sanity/schemaTypes/helpArticle.ts
 *   - sanity/schemaTypes/helpCategory.ts
 */
import type { PortableTextBlock } from '@portabletext/react';
import type { SanityImageSource } from '@sanity/image-url';

export interface HelpCategory {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  order: number;
}

/** A Sanity image with the extra alt/caption fields our schema adds. */
export interface HelpImage {
  asset?: SanityImageSource;
  alt?: string;
  caption?: string;
  // The raw ref is enough for urlForImage(); index sig keeps TS happy
  // when the GROQ projection returns the whole image object.
  [key: string]: unknown;
}

export interface HelpArticleListItem {
  _id: string;
  title: string;
  slug: string;
  description: string;
  readMinutes?: number;
  publishedAt?: string;
  /** Flattened from the category reference in the GROQ projection. */
  categoryName: string;
  categorySlug: string;
}

export interface HelpArticleFull extends HelpArticleListItem {
  _updatedAt: string;
  _createdAt: string;
  featuredImage?: HelpImage | null;
  /** Portable Text — rendered by @portabletext/react. */
  body: PortableTextBlock[];
  relatedArticles: HelpArticleListItem[];
}

/**
 * Server-only GROQ queries for the public Help Center.
 *
 * All fetch functions run in Server Components / route handlers. Only
 * PUBLISHED articles surface publicly — the `publishedAt` gate filters
 * out drafts + future-dated posts.
 *
 * GRACEFUL DEGRADATION: every function returns empty results when Sanity
 * isn't configured (no env vars yet), so the /help hub renders its empty
 * state instead of crashing. Wire in the env vars and content flows.
 *
 * `next: { revalidate }` gives ISR-style caching — pages refresh from
 * Sanity at most every 60s without a redeploy.
 */
import 'server-only';
import { sanityClient } from '@/lib/sanity/client';
import type {
  HelpArticleFull,
  HelpArticleListItem,
  HelpCategory,
} from '@/lib/help/types';

const REVALIDATE = 60;

const PUBLISHED_FILTER =
  '_type == "helpArticle" && defined(publishedAt) && publishedAt <= now()';

const LIST_PROJECTION = `{
  _id,
  title,
  "slug": slug.current,
  description,
  readMinutes,
  publishedAt,
  "categoryName": category->name,
  "categorySlug": category->slug.current
}`;

export async function getPublishedArticles(): Promise<HelpArticleListItem[]> {
  if (!sanityClient) return [];
  return sanityClient.fetch(
    `*[${PUBLISHED_FILTER}] | order(title asc) ${LIST_PROJECTION}`,
    {},
    { next: { revalidate: REVALIDATE, tags: ['help'] } },
  );
}

export async function getCategoriesOrdered(): Promise<HelpCategory[]> {
  if (!sanityClient) return [];
  return sanityClient.fetch(
    `*[_type == "helpCategory"] | order(order asc) {
      _id, name, "slug": slug.current, description, order
    }`,
    {},
    { next: { revalidate: REVALIDATE, tags: ['help'] } },
  );
}

export async function getArticleBySlug(
  slug: string,
): Promise<HelpArticleFull | null> {
  if (!sanityClient) return null;
  return sanityClient.fetch(
    `*[${PUBLISHED_FILTER} && slug.current == $slug][0]{
      _id,
      _createdAt,
      _updatedAt,
      title,
      "slug": slug.current,
      description,
      readMinutes,
      publishedAt,
      featuredImage,
      body,
      "categoryName": category->name,
      "categorySlug": category->slug.current,
      "relatedArticles": relatedArticles[]->${LIST_PROJECTION}
    }`,
    { slug },
    { next: { revalidate: REVALIDATE, tags: ['help'] } },
  );
}

export async function getAllPublishedSlugs(): Promise<string[]> {
  if (!sanityClient) return [];
  const rows = await sanityClient.fetch<{ slug: string }[]>(
    `*[${PUBLISHED_FILTER} && defined(slug.current)]{ "slug": slug.current }`,
    {},
    { next: { revalidate: REVALIDATE, tags: ['help'] } },
  );
  return rows.map((r) => r.slug);
}

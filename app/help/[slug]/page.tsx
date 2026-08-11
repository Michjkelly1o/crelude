/**
 * Help article detail — /help/{slug}
 *
 * Server Component reading from Sanity. 404s if the slug is missing or
 * unpublished. Renders breadcrumbs (+ JSON-LD), title + properties,
 * Portable Text body, related articles, feedback, and a floating TOC.
 *
 * SEO: per-article title, description, canonical, Open Graph + Twitter
 * cards, and JSON-LD Article schema. Articles are dynamically rendered
 * (ISR via the query's revalidate) so publishing in the Studio surfaces
 * within ~60s without a redeploy.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Clock, Calendar } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { Divider } from '@/components/ui/divider';
import { HelpBreadcrumbs } from '@/components/help/HelpBreadcrumbs';
import { HelpArticleBody } from '@/components/help/HelpArticleBody';
import { RelatedArticles } from '@/components/help/RelatedArticles';
import { WasThisHelpful } from '@/components/help/WasThisHelpful';
import { HelpSearchTrigger } from '@/components/help/HelpSearchTrigger';
import { HelpArticleScroll } from '@/components/help/HelpArticleScroll';
import { TocIslandClient } from '@/components/help/TocIslandClient';
import { urlForImage } from '@/lib/sanity/image';
import {
  getArticleBySlug,
  getAllPublishedSlugs,
  getPublishedArticles,
} from '@/lib/sanity/queries';
import type { HelpArticleFull } from '@/lib/help/types';

type Params = { params: Promise<{ slug: string }> };

/** Pre-render published article slugs when Sanity is configured. */
export async function generateStaticParams() {
  try {
    const slugs = await getAllPublishedSlugs();
    return slugs.map((slug) => ({ slug }));
  } catch {
    return [];
  }
}

function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL;
  if (explicit) return explicit.replace(/\/$/, '');
  const vercel = process.env.NEXT_PUBLIC_VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  return 'http://localhost:3000';
}

function ogImageFor(article: HelpArticleFull, site: string): string {
  if (article.featuredImage?.asset) {
    try {
      const url = urlForImage(article.featuredImage as never)
        ?.width(1200)
        .height(630)
        .url();
      if (url) return url;
    } catch {
      /* fall through to default */
    }
  }
  return `${site}/logo/light-logo.webp`;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  let article: HelpArticleFull | null = null;
  try {
    article = await getArticleBySlug(slug);
  } catch {
    return { title: 'Help — Crelude' };
  }
  if (!article) return { title: 'Article not found — Crelude Help' };

  const site = getSiteUrl();
  const canonical = `${site}/help/${article.slug}`;
  const image = ogImageFor(article, site);

  return {
    title: `${article.title} — Crelude Help`,
    description: article.description,
    alternates: { canonical },
    openGraph: {
      title: article.title,
      description: article.description,
      type: 'article',
      url: canonical,
      images: [{ url: image }],
      publishedTime: article.publishedAt,
      modifiedTime: article._updatedAt,
    },
    twitter: {
      card: 'summary_large_image',
      title: article.title,
      description: article.description,
      images: [image],
    },
  };
}

export default async function HelpArticlePage({ params }: Params) {
  const { slug } = await params;
  let article: HelpArticleFull | null = null;
  try {
    article = await getArticleBySlug(slug);
  } catch {
    notFound();
  }
  if (!article) notFound();

  const allArticles = await getPublishedArticles();
  const site = getSiteUrl();
  const canonical = `${site}/help/${article.slug}`;
  const image = ogImageFor(article, site);

  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    author: { '@type': 'Organization', name: 'Crelude', url: site },
    publisher: { '@type': 'Organization', name: 'Crelude', url: site },
    datePublished: article.publishedAt ?? article._createdAt,
    dateModified: article._updatedAt,
    image,
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
  };

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-background text-foreground">
      <HelpArticleScroll>
        <header className="px-5 pt-5 pb-2 lg:px-10">
          <Link href="/" aria-label="Back to home">
            <Logo />
          </Link>
        </header>

        <main
          id="help-article-content"
          className="mx-auto max-w-3xl px-5 py-8 lg:px-10 lg:py-12"
        >
          <HelpBreadcrumbs
            categoryName={article.categoryName}
            categorySlug={article.categorySlug}
            articleTitle={article.title}
            articleSlug={article.slug}
            origin={site}
          />

          <h1 className="text-3xl font-semibold leading-[36px] tracking-tight text-foreground lg:text-4xl lg:leading-[44px]">
            {article.title}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="size-3.5" />
              Updated {new Date(article._updatedAt).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </span>
            {article.readMinutes ? (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3.5" />
                {article.readMinutes} min read
              </span>
            ) : null}
          </div>

          <div className="mt-6">
            <HelpSearchTrigger articles={allArticles} />
          </div>

          <Divider type="no-text" className="my-8" />

          <HelpArticleBody body={article.body} />

          <RelatedArticles articles={article.relatedArticles ?? []} />

          <Divider type="no-text" className="my-8" />

          <WasThisHelpful articleSlug={article.slug} />

          <div className="h-24" />
        </main>
      </HelpArticleScroll>

      <TocIslandClient contentId="help-article-content" />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }}
      />
    </div>
  );
}

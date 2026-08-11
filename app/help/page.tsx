/**
 * Help Center hub — /help
 *
 * Server Component. Reads published articles + categories from Sanity,
 * groups by category, renders sections top-to-bottom by `category.order`.
 * A floating search pill (Cmd/Ctrl-K) opens the article search.
 *
 * TRANSITION-SAFE: when Sanity has no published articles yet (before you
 * seed content, or before the env vars are set), it falls back to the
 * static help topics (StaticHelpFallback) so /help is always useful.
 * The moment you publish an article in the Studio, the dynamic hub takes
 * over automatically.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { LifeBuoy } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { Divider } from '@/components/ui/divider';
import { FeaturedIcon } from '@/components/ui/featured-icon';
import { HelpArticleCard } from '@/components/help/HelpArticleCard';
import { HelpSearchTrigger } from '@/components/help/HelpSearchTrigger';
import { StaticHelpFallback } from '@/components/help/StaticHelpFallback';
import {
  getPublishedArticles,
  getCategoriesOrdered,
} from '@/lib/sanity/queries';
import type { HelpArticleListItem, HelpCategory } from '@/lib/help/types';

export const metadata: Metadata = {
  title: 'Help Center — Crelude',
  description: 'Guides + answers for using Crelude — generating blueprints, sharing links, quotas, and account management.',
  openGraph: {
    title: 'Help Center — Crelude',
    description: 'Guides + answers for using Crelude.',
  },
};

/** Bucket articles by their category slug (flattened in the projection). */
function groupByCategory(
  articles: HelpArticleListItem[],
): Map<string, HelpArticleListItem[]> {
  const buckets = new Map<string, HelpArticleListItem[]>();
  for (const a of articles) {
    const key = a.categorySlug || '__uncategorized__';
    const list = buckets.get(key) ?? [];
    list.push(a);
    buckets.set(key, list);
  }
  return buckets;
}

export default async function HelpHubPage() {
  const [articles, categories] = await Promise.all([
    getPublishedArticles(),
    getCategoriesOrdered(),
  ]);

  // No Sanity content yet → serve the static baseline so /help is useful.
  if (articles.length === 0) {
    return <StaticHelpFallback />;
  }

  const grouped = groupByCategory(articles);

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-background text-foreground">
      <div className="flex-1 overflow-y-auto overscroll-contain">
        <header className="px-5 pt-5 pb-2 lg:px-10">
          <Link href="/" aria-label="Back to home">
            <Logo />
          </Link>
        </header>

        <main className="mx-auto max-w-4xl px-5 py-8 lg:px-10 lg:py-12">
          <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
            <FeaturedIcon icon={LifeBuoy} type="md" />
            <div className="flex flex-1 flex-col gap-2 min-w-0">
              <h1 className="text-3xl font-semibold leading-[32px] tracking-tight text-foreground lg:text-4xl lg:leading-[40px]">
                Help Center
              </h1>
              <p className="text-sm font-medium leading-5 text-muted-foreground lg:text-lg">
                Guides + answers for using Crelude.
              </p>
            </div>
          </div>

          <div className="mt-6">
            <HelpSearchTrigger articles={articles} />
          </div>

          <Divider type="no-text" className="my-8" />

          <HelpCategorySections categories={categories} grouped={grouped} />

          <div className="h-24" />
        </main>
      </div>
    </div>
  );
}

function HelpCategorySections({
  categories,
  grouped,
}: {
  categories: HelpCategory[];
  grouped: Map<string, HelpArticleListItem[]>;
}) {
  const uncategorized = grouped.get('__uncategorized__') ?? [];

  return (
    <div className="flex flex-col gap-10">
      {categories.map((cat) => {
        const items = grouped.get(cat.slug) ?? [];
        if (items.length === 0) return null;
        return (
          <section key={cat._id} id={cat.slug} className="scroll-mt-6">
            <div className="mb-4">
              <h2 className="text-lg font-semibold leading-6 text-foreground lg:text-xl">
                {cat.name}
              </h2>
              {cat.description && (
                <p className="mt-1 text-sm text-muted-foreground">{cat.description}</p>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {items.map((a) => (
                <HelpArticleCard key={a._id} article={a} />
              ))}
            </div>
          </section>
        );
      })}

      {uncategorized.length > 0 && (
        <section id="other" className="scroll-mt-6">
          <h2 className="mb-4 text-lg font-semibold leading-6 text-foreground lg:text-xl">
            Other
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {uncategorized.map((a) => (
              <HelpArticleCard key={a._id} article={a} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

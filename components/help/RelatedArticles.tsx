import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { HelpArticleListItem } from '@/lib/help/types';

/**
 * "You might also like" list rendered at the article footer.
 *
 * Only renders when the author has hand-picked related articles in
 * Sanity (`relatedArticles` field on the helpArticle schema). If empty,
 * the whole block is suppressed — no "No related articles" placeholder.
 *
 * Each item is a compact card matching the /shared-blueprints row
 * pattern (title + description + arrow). Keeps typography tight so
 * the section reads as a footer, not a second body.
 */
export function RelatedArticles({
  articles,
}: {
  articles: HelpArticleListItem[];
}) {
  if (articles.length === 0) return null;

  return (
    <section aria-labelledby="related-articles-heading" className="mt-10">
      <h2
        id="related-articles-heading"
        className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground"
      >
        Related articles
      </h2>
      <ul className="flex flex-col gap-2">
        {articles.map((a) => (
          <li key={a._id}>
            <Link
              href={`/help/${a.slug}`}
              className={cn(
                'group flex items-center justify-between gap-4 rounded-[12px] border border-border bg-card px-4 py-3',
                'transition-colors hover:border-foreground/20 hover:bg-secondary/40',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/40',
              )}
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-foreground group-hover:underline">
                  {a.title}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {a.description}
                </div>
              </div>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

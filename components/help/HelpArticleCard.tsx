import Link from 'next/link';
import { ArrowRight, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { HelpArticleListItem } from '@/lib/help/types';

/**
 * Card rendered on the /help hub for one article. Compact, tap-friendly
 * on mobile (full-width), 2-3 column grid on desktop (handled by the
 * parent grid in app/help/page.tsx).
 *
 * Design:
 *   - Title (h3, semibold, foreground)
 *   - Description (2-line clamp, muted)
 *   - Bottom row: read minutes · "Read →"
 *   - Whole card is a link — clicking anywhere navigates
 */
export function HelpArticleCard({ article }: { article: HelpArticleListItem }) {
  return (
    <Link
      href={`/help/${article.slug}`}
      className={cn(
        'group block rounded-[16px] border border-border bg-card p-5 transition-colors',
        'hover:border-foreground/20 hover:bg-secondary/40',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/40',
      )}
    >
      <h3 className="text-base font-semibold text-foreground group-hover:underline">
        {article.title}
      </h3>
      <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
        {article.description}
      </p>
      <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
        {article.readMinutes ? (
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3" />
            {article.readMinutes} min read
          </span>
        ) : (
          <span />
        )}
        <span className="inline-flex items-center gap-1 text-foreground/70 transition-colors group-hover:text-foreground">
          Read
          <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

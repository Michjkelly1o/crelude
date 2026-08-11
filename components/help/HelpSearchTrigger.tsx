'use client';

/**
 * Search trigger + modal wrapper for the Help Center.
 *
 * Rendered on /help hub AND /help/[slug] pages. On mount:
 *   - Renders a search-input-looking pill with placeholder + Cmd/Ctrl-K hint
 *   - Registers a global Cmd/Ctrl-K keyboard shortcut that opens the modal
 *   - Passes the article index (title + description + slug + category)
 *     to `HelpSearchModal` for fuzzy matching (no network call —
 *     everything's already in the initial payload since the hub
 *     already fetched the full article list)
 */
import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { HelpSearchModal, type SearchableArticle } from '@/components/help/HelpSearchModal';
import type { HelpArticleListItem } from '@/lib/help/types';

interface HelpSearchTriggerProps {
  /**
   * Articles for search. Passed down as PLAIN JSON from the Server
   * Component so no additional fetch is needed on the client. We
   * project to a lean subset (title/description/slug/category name)
   * to keep the payload small.
   */
  articles: HelpArticleListItem[];
}

export function HelpSearchTrigger({ articles }: HelpSearchTriggerProps) {
  const [open, setOpen] = useState(false);

  // Project to the searchable subset. The GROQ list projection already
  // flattens the category to `categoryName`, so we read it directly.
  const searchable: SearchableArticle[] = articles.map((a) => ({
    slug: a.slug,
    title: a.title,
    description: a.description,
    categoryName: a.categoryName ?? '',
  }));

  // Cmd/Ctrl-K global shortcut. Effect runs once — the listener stays
  // registered for the page lifecycle since Next.js keeps this component
  // mounted for the duration of the /help/* route group.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'group flex w-full items-center justify-between gap-3 rounded-[12px] border border-border bg-card px-4 py-3 text-left transition-colors',
          'hover:border-foreground/20 hover:bg-secondary/40',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/40',
        )}
        aria-label="Search help articles"
      >
        <span className="flex items-center gap-3 min-w-0 flex-1">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate text-sm text-muted-foreground">
            Search articles…
          </span>
        </span>
        <kbd
          className={cn(
            'hidden shrink-0 items-center gap-1 rounded-md border border-border bg-secondary/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline-flex',
          )}
        >
          <span className="text-[11px]">⌘</span>K
        </kbd>
      </button>
      <HelpSearchModal
        open={open}
        onClose={() => setOpen(false)}
        articles={searchable}
      />
    </>
  );
}

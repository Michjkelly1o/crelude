'use client';

/**
 * Help Center search modal.
 *
 * Opens via Cmd/Ctrl-K anywhere in /help/*. Client-side fuzzy match
 * over the pre-fetched article index — no network call per keystroke,
 * so search feels instant.
 *
 * Matching strategy: simple substring match on title + description +
 * categoryName (case-insensitive). Enough for ~50-100 articles. If we
 * grow past that we'll swap the matcher for `fuse.js` (drop-in — the
 * component signature doesn't change).
 *
 * A11y: focus trapped in modal, Esc closes, ↑↓ navigate results,
 * Enter opens the highlighted result. Follows the same pattern as
 * TemplateSearchModal for consistency across the app.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Search, X, FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';
import { FeaturedIcon } from '@/components/ui/featured-icon';
import {
  BACKDROP_VARIANTS,
  MODAL_CARD_VARIANTS,
  SUBTLE_FADE,
  SURFACE_SPRING,
  instantTransition,
} from '@/lib/motion/presets';

export interface SearchableArticle {
  slug: string;
  title: string;
  description: string;
  categoryName: string;
}

interface HelpSearchModalProps {
  open: boolean;
  onClose: () => void;
  articles: SearchableArticle[];
}

export function HelpSearchModal({ open, onClose, articles }: HelpSearchModalProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeCategory, setActiveCategory] = useState<'all' | string>('all');

  // Unique category names in first-seen order — drives the filter tabs,
  // mirroring TemplateSearchModal. Help only has a handful of categories,
  // so (unlike templates) we show all of them rather than a top-N slice.
  const categories = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const a of articles) {
      if (a.categoryName && !seen.has(a.categoryName)) {
        seen.add(a.categoryName);
        out.push(a.categoryName);
      }
    }
    return out;
  }, [articles]);
  const overlayRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reduced = useReducedMotion();

  useFocusTrap(cardRef, open);

  // Auto-focus the input on open. Also reset the query + active index
  // so re-opening starts fresh (matches TemplateSearchModal UX).
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    setActiveCategory('all');
    // Delay focus one tick — modal card mounts after the transition
    // trigger, and calling focus() before render can miss.
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(t);
  }, [open]);

  // Esc closes; ↑↓ navigate; Enter opens
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, Math.max(0, results.length - 1)));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const hit = results[activeIndex];
        if (hit) {
          router.push(`/help/${hit.slug}`);
          onClose();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // `results` + `activeIndex` are the read dependencies — recompute the
    // handler when either changes so ↑↓ / Enter always see current state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeIndex, articles, query, activeCategory]);

  // Substring match. Case-insensitive across title + description + category.
  // Results sorted by "title match wins over description match wins over
  // category match" so the most-relevant hit floats to the top.
  const results = useMemo(() => {
    // Category tab filters first (like TemplateSearchModal), then text search
    // is applied on top — the two intersect.
    const base =
      activeCategory === 'all'
        ? articles
        : articles.filter((a) => a.categoryName === activeCategory);
    const q = query.trim().toLowerCase();
    if (!q) return base.slice(0, 10); // Show top 10 when idle.
    const scored = base
      .map((a) => {
        const t = a.title.toLowerCase();
        const d = a.description.toLowerCase();
        const c = a.categoryName.toLowerCase();
        let score = 0;
        if (t.includes(q)) score += 100;
        if (d.includes(q)) score += 30;
        if (c.includes(q)) score += 10;
        // Boost matches at the START of the title (typical search intent).
        if (t.startsWith(q)) score += 50;
        return { a, score };
      })
      .filter((r) => r.score > 0)
      .sort((x, y) => y.score - x.score)
      .slice(0, 20)
      .map((r) => r.a);
    return scored;
  }, [query, articles, activeCategory]);

  // Reset active index when the query OR category filter changes so ↑↓ start
  // from the top of the new result set.
  useEffect(() => {
    setActiveIndex(0);
  }, [query, activeCategory]);

  if (typeof document === 'undefined') return null;

  const modal = (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          aria-modal="true"
          role="dialog"
          aria-labelledby="help-search-title"
        >
          {/* Backdrop */}
          <motion.div
            ref={overlayRef}
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={onClose}
            variants={BACKDROP_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={instantTransition(SUBTLE_FADE, reduced)}
          />
          {/* Card */}
          <motion.div
            ref={cardRef}
            className="relative z-10 mx-3 flex h-[480px] max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-border-subtle bg-card shadow-[0px_20px_24px_-4px_rgba(10,13,18,0.1),0px_8px_8px_-4px_rgba(10,13,18,0.04)]"
            variants={MODAL_CARD_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={instantTransition(SURFACE_SPRING, reduced)}
          >
            {/* Input */}
            <div className="flex items-center gap-3 border-b border-border-subtle px-4 py-3">
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search help articles…"
                aria-label="Search help articles"
                id="help-search-title"
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close search"
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Category tabs — same outline-pill pattern as TemplateSearchModal.
                Horizontal scroll if they overflow (rare with ~3 categories). */}
            {categories.length > 0 && (
              <div className="border-b border-border-subtle">
                <div className="flex items-center gap-1.5 overflow-x-auto px-3 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <CategoryTab
                    active={activeCategory === 'all'}
                    onClick={() => setActiveCategory('all')}
                  >
                    All
                  </CategoryTab>
                  {categories.map((cat) => (
                    <CategoryTab
                      key={cat}
                      active={activeCategory === cat}
                      onClick={() => setActiveCategory(cat)}
                    >
                      {cat}
                    </CategoryTab>
                  ))}
                </div>
              </div>
            )}

            {/* Results */}
            <div className="flex-1 min-h-0 overflow-y-auto p-2">
              {results.length === 0 ? (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  No articles match &quot;{query}&quot;.
                </div>
              ) : (
                <ul>
                  {results.map((r, i) => (
                    <li key={r.slug}>
                      <button
                        type="button"
                        onClick={() => {
                          router.push(`/help/${r.slug}`);
                          onClose();
                        }}
                        onMouseEnter={() => setActiveIndex(i)}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left transition-colors',
                          i === activeIndex && 'bg-secondary',
                        )}
                      >
                        {/* Same sm featured icon as TemplateSearchModal rows. */}
                        <FeaturedIcon icon={FileText} type="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-foreground">
                            {r.title}
                          </div>
                          <div className="truncate text-xs text-muted-foreground">
                            {r.categoryName} · {r.description}
                          </div>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return createPortal(modal, document.body);
}

/** Outline pill used for the category filter strip — mirrors TemplateSearchModal. */
function CategoryTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'flex h-7 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors',
        active
          ? 'border border-foreground bg-foreground text-background'
          : 'border border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}

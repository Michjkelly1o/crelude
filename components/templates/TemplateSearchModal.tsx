'use client';

/**
 * Search + category-browse modal for the Templates gallery.
 *
 * Layout (mobile-first, full-width up to ~640px):
 *   ┌────────────────────────────────────────────┐
 *   │ [🔍]  Search input                  [Esc]  │   ← search bar
 *   ├────────────────────────────────────────────┤
 *   │  [All] [SaaS] [AI] [Subscription] [Auth] →│   ← scrollable category tabs
 *   ├────────────────────────────────────────────┤
 *   │  ▢ Template title                          │
 *   │      category · category                   │   ← cmdk list (scrollable)
 *   │  ▢ Template title                          │
 *   │      ...                                   │
 *   └────────────────────────────────────────────┘
 *
 * Filtering: BOTH the active category tab AND the search query are applied
 * (intersect). When the query is empty the tab alone filters; when a query
 * is typed everything matching it is shown (within the active category).
 *
 * Selecting a template closes the modal and routes to its detail page.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';
import { TEMPLATES } from '@/lib/templates/data';
import { FeaturedIcon } from '@/components/ui/featured-icon';
import { getTemplateIcon } from '@/components/templates/template-icons';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';

/** Same acronym table as TemplateCard — keep the two in sync. */
const CATEGORY_LABEL_OVERRIDES: Record<string, string> = {
  saas: 'SaaS',
  ai: 'AI',
  b2b: 'B2B',
  b2c: 'B2C',
  api: 'API',
  crm: 'CRM',
  cms: 'CMS',
  mvp: 'MVP',
  ui: 'UI',
  ux: 'UX',
};
function formatCategory(tag: string): string {
  const lower = tag.toLowerCase();
  return CATEGORY_LABEL_OVERRIDES[lower] ?? lower.charAt(0).toUpperCase() + lower.slice(1);
}

interface TemplateSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function TemplateSearchModal({ open, onClose }: TemplateSearchModalProps) {
  const router = useRouter();
  const cardRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | string>('all');

  // Focus stays inside the dialog, restored on close.
  useFocusTrap(cardRef, open);

  // Top-8 categories by template frequency — keeps the tab strip
  // capped at 9 badges total ("All" + 8) so it never scrolls
  // horizontally on desktop and stays readable on mobile. Less-common
  // categories don't need their own tab: the search input still
  // matches against EVERY tag (CommandItem's `value` includes the full
  // tag list), so a user looking for "automation" can still find it
  // by typing.
  //
  // Ties on count fall back to alphabetical order so the visible 8
  // are deterministic across renders / re-orderings of TEMPLATES.
  const allCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of TEMPLATES) {
      for (const tag of t.meta.category_tags) {
        const key = tag.toLowerCase();
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort(([a, ca], [b, cb]) => cb - ca || a.localeCompare(b))
      .slice(0, 8)
      .map(([key]) => key);
  }, []);

  // Reset transient state every time the modal closes so a fresh open starts
  // clean (no stale query, "All" tab pre-selected).
  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveCategory('all');
    }
  }, [open]);

  // Escape closes — backdrop click is wired on the overlay element below.
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  // Tab filter first (cheap), then defer text matching to cmdk's built-in
  // scorer (it ranks by closeness, not just substring). cmdk uses the `value`
  // prop on each CommandItem as the match target, so we expose title + tags.
  const tabFiltered = useMemo(() => {
    if (activeCategory === 'all') return TEMPLATES;
    return TEMPLATES.filter((t) =>
      t.meta.category_tags.some((c) => c.toLowerCase() === activeCategory)
    );
  }, [activeCategory]);

  if (!open) return null;

  const handleSelect = (templateId: string) => {
    onClose();
    router.push(`/templates/${templateId}`);
  };

  const modal = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      aria-modal="true"
      role="dialog"
      aria-label="Search templates"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
        onClick={onClose}
      />

      {/* Card — locked to a stable height so the modal NEVER jumps
          size as the user filters. Search bar + tab strip sit at the
          top; only the CommandList scrolls internally. Cap at 85vh so
          short viewports (~600px landscape phones) don't get clipped. */}
      <div
        ref={cardRef}
        className={cn(
          'relative z-10 mx-3 flex h-[480px] max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl',
          'border border-border-subtle bg-card',
          'shadow-[0px_20px_24px_-4px_rgba(10,13,18,0.1),0px_8px_8px_-4px_rgba(10,13,18,0.04)]'
        )}
      >
        <Command shouldFilter className="flex flex-1 min-h-0 flex-col">
          {/* Search input row */}
          <div className="flex items-center gap-3 border-b border-border-subtle px-4">
            <Search className="size-4 shrink-0 text-muted-foreground" strokeWidth={2} />
            <CommandInput
              autoFocus
              placeholder="Search templates..."
              value={query}
              onValueChange={setQuery}
              className="flex-1 py-4"
            />
            <button
              type="button"
              aria-label="Close search"
              onClick={onClose}
              className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-4" strokeWidth={2} />
            </button>
          </div>

          {/* Category tabs — horizontal scroll on overflow. Outline-style
              pills; the active one fills with the foreground tone. */}
          <div className="border-b border-border-subtle">
            <div
              className={cn(
                'flex items-center gap-1.5 overflow-x-auto px-3 py-2.5',
                // Hide the scrollbar — taps + trackpad scroll still work.
                '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
              )}
            >
              <CategoryTab
                active={activeCategory === 'all'}
                onClick={() => setActiveCategory('all')}
              >
                All
              </CategoryTab>
              {allCategories.map((cat) => (
                <CategoryTab
                  key={cat}
                  active={activeCategory === cat}
                  onClick={() => setActiveCategory(cat)}
                >
                  {formatCategory(cat)}
                </CategoryTab>
              ))}
            </div>
          </div>

          {/* Scrollable result list — fills the remaining card height
              with `flex-1 min-h-0` instead of `max-h-[Nvh]`. The card
              owns the total height; this list just consumes whatever's
              left after the search row + tab strip. */}
          <CommandList className="flex-1 min-h-0 overflow-y-auto p-2">
            <CommandEmpty>No templates match your search.</CommandEmpty>
            {tabFiltered.map((t) => {
              // `value` is the cmdk match target. Including the tags + title
              // lets the user search by either ("ai" → finds AI Content
              // Assistant; "invoice" → finds Automated Invoice Reminders).
              const matchValue = `${t.meta.title} ${t.meta.category_tags.join(' ')}`;
              return (
                <CommandItem
                  key={t.template_id}
                  value={matchValue}
                  onSelect={() => handleSelect(t.template_id)}
                >
                  {/* Leading visual: the template's OWN glyph (same map as
                      TemplateCard) so search rows are visually distinct and
                      match the gallery, instead of a generic shared icon. */}
                  <FeaturedIcon
                    icon={getTemplateIcon(t.meta.icon)}
                    type="sm"
                  />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {t.meta.title}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {t.meta.category_tags.map(formatCategory).join(' · ')}
                    </p>
                  </div>
                </CommandItem>
              );
            })}
          </CommandList>
        </Command>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : null;
}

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
        // Outline tab: border + transparent bg by default; foreground fill
        // when active. Matches the brand's overall pill aesthetic.
        active
          ? 'border border-foreground bg-foreground text-background'
          : 'border border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground'
      )}
    >
      {children}
    </button>
  );
}

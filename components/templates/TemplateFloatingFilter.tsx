'use client';

/**
 * Floating filter pill at the bottom of the Templates gallery.
 * Minimal by design: just [Explore | Saved] tabs + a search icon.
 * Category filters + full search live in the search modal (v2).
 *
 * Glassmorphism — `bg-card/85 + backdrop-blur-xl + border-border-subtle` —
 * adapts to dark/light via the existing tokens.
 */

import { Search } from 'lucide-react';
import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';
import { cn } from '@/lib/utils';

export type TemplateView = 'explore' | 'saved';

interface TemplateFloatingFilterProps {
  view: TemplateView;
  onViewChange: (v: TemplateView) => void;
  /** Hooked up to the future search modal (v2). */
  onSearchClick?: () => void;
}

export function TemplateFloatingFilter({
  view,
  onViewChange,
  onSearchClick,
}: TemplateFloatingFilterProps) {
  return (
    <div
      className={cn(
        'pointer-events-none fixed inset-x-3 bottom-3 z-30 flex justify-center',
        'sm:inset-x-0 sm:bottom-6',
      )}
    >
      <div
        className={cn(
          'pointer-events-auto flex items-center gap-1 rounded-full p-1',
          'border border-border-subtle bg-card/85 shadow-[0px_18px_50px_-20px_rgba(0,0,0,0.25)] backdrop-blur-xl',
        )}
      >
        {/* Explore / Saved tabs — Base UI Tabs primitive with a sliding
            rounded-full pill indicator. Same sliding-active-state
            motion as the financial-forecast tabs and the text-blueprint
            / workflow tabs in ResultTabs. The previous hand-rolled
            buttons just toggled `bg-card` on/off, so the active pill
            popped instead of slid. Base UI auto-tracks the active tab
            position via `--active-tab-{width,left,height,bottom}` CSS
            vars and we transition `width` + `translate` on the indicator. */}
        <TabsPrimitive.Root
          value={view}
          onValueChange={(v) => onViewChange(v as TemplateView)}
        >
          <TabsPrimitive.List className="relative z-0 flex items-center gap-1 rounded-full bg-muted/60 p-1">
            <TabsPrimitive.Tab
              value="explore"
              className={cn(
                'relative z-10 flex h-7 cursor-pointer items-center gap-1 rounded-full px-3 text-sm font-medium outline-none transition-colors',
                'text-muted-foreground hover:text-foreground data-active:text-foreground',
                'focus-visible:ring-2 focus-visible:ring-ring',
              )}
            >
              Explore
            </TabsPrimitive.Tab>
            <TabsPrimitive.Tab
              value="saved"
              className={cn(
                'relative z-10 flex h-7 cursor-pointer items-center gap-1 rounded-full px-3 text-sm font-medium outline-none transition-colors',
                'text-muted-foreground hover:text-foreground data-active:text-foreground',
                'focus-visible:ring-2 focus-visible:ring-ring',
              )}
            >
              Saved
            </TabsPrimitive.Tab>
            <TabsPrimitive.Indicator
              className={cn(
                'absolute bottom-0 left-0 -z-1',
                'h-(--active-tab-height) w-(--active-tab-width)',
                'translate-x-(--active-tab-left) -translate-y-(--active-tab-bottom)',
                'transition-[width,translate] duration-200 ease-in-out',
                'rounded-full bg-card shadow-[0px_1px_4px_rgba(0,0,0,0.05)]',
              )}
            />
          </TabsPrimitive.List>
        </TabsPrimitive.Root>

        {/* Search — opens the (future) search + filter modal. */}
        <button
          type="button"
          aria-label="Search templates"
          onClick={onSearchClick}
          className="flex size-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted/60"
        >
          <Search className="size-4" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}

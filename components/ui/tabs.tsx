'use client';

/**
 * Tabs — Base UI compound primitive + sliding indicator.
 *
 * Pattern follows transitions.dev / Linear / Vercel: a single "pill"
 * background slides between tabs via Base UI's TabsPrimitive.Indicator
 * (which auto-reads the active tab's measured position via CSS vars —
 * --active-tab-width, --active-tab-left, etc.). No imperative refs +
 * offsetLeft math; Base UI handles the positioning internally so the
 * pill stays in sync across resize, font-load, container reflow.
 *
 * Visual styling matches the previous ChildTab-based design (Figma node
 * 1618-2198): bg-muted container, rounded-[12px], p-[2px], with an
 * active indicator that's bg-card + border + soft shadow. Tabs only
 * transition text color — the indicator handles the background.
 *
 * API — compound components (NOT the old `tabs={[...]}` array prop):
 *
 *   <Tabs value={activeValue} onValueChange={setValue}>
 *     <TabsList>
 *       <TabsTab value="a">Label A</TabsTab>
 *       <TabsTab value="b" disabled title="Why this is disabled">Label B</TabsTab>
 *     </TabsList>
 *     {/ * Optional panels — omit when using Tabs as a picker only * /}
 *     <TabsPanel value="a">…</TabsPanel>
 *     <TabsPanel value="b">…</TabsPanel>
 *   </Tabs>
 *
 * Variants:
 *   - `default` (TabsList): pill indicator behind the active tab. Used everywhere today.
 *   - `underline` (TabsList): a thin underline indicator. Available for future
 *     section-level tab UIs (not yet used in the app).
 *
 * Reduced motion:
 *   The CSS `transition-[width,translate]` respects the global
 *   `prefers-reduced-motion: reduce` rule in app/globals.css, which
 *   zeros every transition duration with !important.
 */

import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';
import type React from 'react';
import { cn } from '@/lib/utils';

export type TabsVariant = 'default' | 'underline';

// ─────────────────────────────────────────────────────────────────────────────
// Root
// ─────────────────────────────────────────────────────────────────────────────

export function Tabs({
  className,
  ...props
}: TabsPrimitive.Root.Props): React.ReactElement {
  return (
    <TabsPrimitive.Root
      className={cn('flex flex-col gap-2 data-[orientation=vertical]:flex-row', className)}
      data-slot="tabs"
      {...props}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// List + sliding indicator
// ─────────────────────────────────────────────────────────────────────────────

export function TabsList({
  variant = 'default',
  className,
  children,
  ...props
}: TabsPrimitive.List.Props & {
  variant?: TabsVariant;
}): React.ReactElement {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        // Base layout — preserve the existing inline-flex tab strip shape.
        'relative z-0 inline-flex w-fit items-center justify-center gap-1',
        'data-[orientation=vertical]:flex-col',
        // Default variant — the existing app visual (bg-muted container,
        // rounded-[12px], 2px inner padding for the indicator to sit
        // inside, matching Figma node 1618-2198).
        variant === 'default' &&
          'rounded-[12px] bg-muted dark:bg-surface-container p-[2px] text-muted-foreground',
        // Underline variant — reserved for future use; section-level
        // tabs that don't want a pill background.
        variant === 'underline' &&
          'data-[orientation=vertical]:px-1 data-[orientation=horizontal]:py-1',
        className,
      )}
      {...props}
    >
      {children}
      <TabsPrimitive.Indicator
        data-slot="tab-indicator"
        className={cn(
          // Base UI sets --active-tab-{width,left,height,bottom} CSS
          // variables on this element automatically based on the active
          // tab's measured position. We translate/size from those vars
          // and transition on `width` + `translate` for the sliding
          // effect. 200ms ease-in-out reads "snappy but settled."
          'absolute bottom-0 left-0',
          'h-(--active-tab-height) w-(--active-tab-width)',
          'translate-x-(--active-tab-left) -translate-y-(--active-tab-bottom)',
          'transition-[width,translate] duration-200 ease-in-out',
          // Default-variant indicator — the existing "active card"
          // visual: white card bg, border, soft shadow. Sits BEHIND the
          // tab labels via `-z-1` so labels render on top.
          variant === 'default' &&
            cn(
              '-z-1 rounded-[10px] border border-border bg-card',
              'shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]',
              'dark:shadow-none dark:bg-muted/50',
            ),
          // Underline-variant indicator — a 2px primary-color bar.
          variant === 'underline' &&
            cn(
              'z-10 bg-primary',
              'data-[orientation=horizontal]:h-0.5 data-[orientation=vertical]:w-0.5',
              'data-[orientation=vertical]:-translate-x-px data-[orientation=horizontal]:translate-y-px',
            ),
        )}
      />
    </TabsPrimitive.List>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab button
// ─────────────────────────────────────────────────────────────────────────────

export function TabsTab({
  className,
  ...props
}: TabsPrimitive.Tab.Props): React.ReactElement {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-tab"
      className={cn(
        // Layout — match the prior ChildTab geometry: gap-1.5 between
        // icon + label, padding 3 / 2, rounded-[10px] to match the
        // indicator behind it, height auto from padding (text-sm leading-5).
        'relative z-10 flex shrink-0 grow cursor-pointer items-center justify-center gap-1.5',
        'overflow-hidden whitespace-nowrap rounded-[10px] border border-transparent',
        'px-3 py-2 text-sm font-medium leading-5',
        // Focus + interactive states.
        'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0',
        // Color-only transitions — the indicator handles the background.
        'transition-colors text-muted-foreground',
        'hover:text-foreground data-active:text-foreground',
        // Disabled state — Base UI sets `data-disabled` automatically
        // when the `disabled` prop is on this tab.
        'data-disabled:cursor-not-allowed data-disabled:opacity-50 data-disabled:pointer-events-none',
        // Vertical orientation tweaks.
        'data-[orientation=vertical]:w-full data-[orientation=vertical]:justify-start',
        // Icon sizing inside tab buttons.
        "[&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Panel (optional — when using Tabs to render content, not just as a picker)
// ─────────────────────────────────────────────────────────────────────────────

export function TabsPanel({
  className,
  ...props
}: TabsPrimitive.Panel.Props): React.ReactElement {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn('flex-1 outline-none', className)}
      {...props}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Re-exports / aliases for downstream compatibility
// ─────────────────────────────────────────────────────────────────────────────

export { TabsPrimitive, TabsTab as TabsTrigger, TabsPanel as TabsContent };

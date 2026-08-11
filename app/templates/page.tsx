'use client';

/**
 * Templates Collection — infinite-canvas discovery.
 *
 * Uses `TemplatesCanvas` for a true 2D pannable surface (drag in any direction,
 * cards extend infinitely via hash-based duplication of the finite pool).
 * The floating glass pill at the bottom holds Explore / Saved + a search icon
 * (search modal is a v2 task).
 */

import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { MobileSidebar } from '@/components/layout/MobileSidebar';
import { Menu } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants, buttonInnerVariants } from '@/components/ui/button';
import { TemplatesCanvas } from '@/components/templates/TemplatesCanvas';
import {
  TemplateFloatingFilter,
  type TemplateView,
} from '@/components/templates/TemplateFloatingFilter';
import { TemplateSearchModal } from '@/components/templates/TemplateSearchModal';
import { SignInPromptModal } from '@/components/ui/sign-in-prompt-modal';
import { useBlueprints } from '@/lib/hooks/useBlueprints';
import { useSavedTemplates } from '@/lib/hooks/useSavedTemplates';
import { TEMPLATES } from '@/lib/templates/data';
import type { Blueprint } from '@/lib/types';
import { HOME_DEEP_LINK_HINT_KEY } from '@/lib/deep-link';

export default function TemplatesPage() {
  const router = useRouter();
  const { user, isLoaded: isUserLoaded } = useUser();
  const { blueprints, star, rename, remove } = useBlueprints();
  const { savedIds, isSaved, toggle } = useSavedTemplates();
  /**
   * Sign-in prompt modal for the Save Template bookmark button
   * (audit 2026-07-01, ChatGPT-style browse). Anonymous users can
   * browse the collection but the bookmark write hits `/api/saved-
   * templates` which requires auth. Instead of firing the fetch and
   * showing a 401 error toast, we intercept the toggle at the parent
   * level (below) and open the sign-in prompt.
   */
  const [signInPromptOpen, setSignInPromptOpen] = useState(false);
  const guardedToggleSave = useCallback(
    (id: string) => {
      if (isUserLoaded && !user) {
        setSignInPromptOpen(true);
        return;
      }
      toggle(id);
    },
    [isUserLoaded, user, toggle],
  );

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [view, setView] = useState<TemplateView>('explore');
  const [searchOpen, setSearchOpen] = useState(false);
  /** True while the user is actively pressing/dragging on the canvas. Drives
   *  visual state only — the actual pointer-events lock happens via the ref
   *  below so it engages SYNCHRONOUSLY (no React render race window). */
  const [isCanvasDragging, setIsCanvasDragging] = useState(false);

  /** Direct DOM ref to the sidebar wrapper. We toggle `pointerEvents` here
   *  imperatively the instant a press starts on the canvas — there's no way
   *  the browser can fire a `mouseenter` on the sidebar after the press. */
  const sidebarWrapperRef = useRef<HTMLDivElement>(null);

  const handleCanvasInteraction = useCallback((dragging: boolean) => {
    if (sidebarWrapperRef.current) {
      sidebarWrapperRef.current.style.pointerEvents = dragging ? 'none' : '';
    }
    setIsCanvasDragging(dragging);
  }, []);

  const goHome = () => router.push('/');
  const goTemplates = () => router.push('/templates');
  /**
   * Sidebar blueprint click → deep-link to home. We stash the FULL blueprint
   * in sessionStorage so the home page can render the result tabs on its
   * very first paint (no fetch wait, no loading skeleton). The `?b=<id>`
   * URL param remains the source of truth — the hint is a one-shot, read-
   * once handoff that the home page consumes and discards.
   */
  const openBlueprint = (b: Blueprint) => {
    try {
      sessionStorage.setItem(HOME_DEEP_LINK_HINT_KEY, JSON.stringify(b));
    } catch {
      /* sessionStorage unavailable (private mode, quota) — fall back to URL-only */
    }
    router.push(`/?b=${encodeURIComponent(b.id)}`);
  };

  // Source pool — Explore = all templates, Saved = only the bookmarked ones.
  const pool =
    view === 'saved' ? TEMPLATES.filter((t) => savedIds.has(t.template_id)) : TEMPLATES;

  return (
    // Canvas runs full viewport via `absolute inset-0`; sidebar floats on top
    // as an overlay so it doesn't take flex space and a width animation can't
    // shift the canvas. This is what kills the "sidebar jiggle" on drag.
    // `id="main-content"` is the skip-link target — see app/layout.tsx.
    <main id="main-content" tabIndex={-1} className="relative h-svh w-full overflow-hidden">
      {/* The infinite canvas — fills the entire viewport, underneath everything. */}
      <div className="absolute inset-0">
        {pool.length === 0 ? (
          <EmptyState view={view} />
        ) : (
          <TemplatesCanvas
            pool={pool}
            isSaved={isSaved}
            onToggleSave={guardedToggleSave}
            onDragStateChange={handleCanvasInteraction}
          />
        )}
      </div>

      {/* Sidebar overlay (desktop only) — floats above the canvas. The wrapper's
          `pointerEvents` is toggled imperatively via `sidebarWrapperRef` in
          `handleCanvasInteraction` so the browser can never fire a `mouseenter`
          on the sidebar mid-drag. React state alone would have a ~1-frame race
          window that lets the width animation kick off. */}
      <div
        ref={sidebarWrapperRef}
        className="hidden lg:block absolute top-3 left-3 bottom-3 z-20"
      >
        <AppSidebar
          blueprints={blueprints}
          pendingGeneration={null}
          currentBlueprintId={undefined}
          isHome={false}
          activeRoute="templates"
          onSelect={openBlueprint}
          onStar={star}
          onRename={rename}
          onDelete={remove}
          onNewBlueprint={goHome}
          onOpenTemplates={goTemplates}
          disableHoverExpand={isCanvasDragging}
        />
      </div>

      <MobileSidebar
        open={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
        blueprints={blueprints}
        pendingGeneration={null}
        currentBlueprintId={undefined}
        activeRoute="templates"
        onSelect={openBlueprint}
        onStar={star}
        onRename={rename}
        onDelete={remove}
        onNewBlueprint={goHome}
        onOpenTemplates={goTemplates}
      />

      {/* Mobile-only hamburger — floats above the canvas. */}
      <div className="absolute top-3 left-3 z-30 lg:hidden">
        <button
          type="button"
          aria-label="Open menu"
          onClick={() => setMobileSidebarOpen(true)}
          className={cn(buttonVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' }))}
        >
          <span
            className={cn(
              buttonInnerVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' })
            )}
          >
            <Menu className="size-4" />
          </span>
        </button>
      </div>

      {/* Floating glass pill — tabs + search icon. */}
      <TemplateFloatingFilter
        view={view}
        onViewChange={setView}
        onSearchClick={() => setSearchOpen(true)}
      />

      <TemplateSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Anonymous sign-in prompt for bookmark writes. See
          `guardedToggleSave` above for the intercept point. */}
      <SignInPromptModal
        open={signInPromptOpen}
        onClose={() => setSignInPromptOpen(false)}
        action="save this template"
      />
    </main>
  );
}

function EmptyState({ view }: { view: TemplateView }) {
  const isSaved = view === 'saved';
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="flex flex-col items-center gap-6">
        {/* Saved view gets a visual placeholder card matching the real
            TemplateCard's geometry (240×300, 4:5 aspect). All accent
            colors are stripped to muted/border tokens so the user reads
            it as "this is the SHAPE of what would live here" instead
            of as a real card they can interact with. The Explore view
            keeps the plain message — no placeholder needed when the
            issue is "no templates exist" rather than "you haven't
            saved any yet". */}
        {isSaved && <PlaceholderTemplateCard />}
        <div className="max-w-[280px] text-center">
          <p className="text-base font-semibold text-foreground">
            {isSaved ? 'No saved templates yet' : 'No templates found'}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {isSaved
              ? 'Tap the bookmark icon on any template to save it here.'
              : 'Check back soon — new templates are added regularly.'}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Subtle, non-interactive placeholder card shown in the Saved-view empty
 * state. Mirrors the real TemplateCard's outer shell (rounded-[24px]
 * with p-1 inner padding, 240×300), the dark corner zone, the
 * icon-badge in the top-left, and the category + title block in the
 * bottom-left — but EVERY color is collapsed to border/muted/transparent
 * tokens so it reads as a ghost. No motion, no hover, no link.
 *
 * The bookmark badge stays visible (outline-only) since the empty-state
 * copy explicitly tells the user to "tap the bookmark icon" — having a
 * literal bookmark visible in the placeholder reinforces the affordance
 * they're about to look for in the real cards.
 */
function PlaceholderTemplateCard() {
  // Every color is driven from `foreground` at very low alpha (≤ 10%).
  // The `foreground` token flips with the theme (stone-800 in light,
  // stone-50 in dark), so the same opacity values produce a subtle
  // DARK tint over light backgrounds and a subtle LIGHT tint over dark
  // backgrounds — no `dark:` overrides needed, and nothing competes
  // visually with the real cards either side of it.
  return (
    <div
      aria-hidden
      className="relative h-[250px] w-[200px] rounded-[24px] bg-foreground/[0.03] p-1"
    >
      {/* Inner card — same rounded-[20px] + overflow-hidden as the real
          card. Flat foreground tint instead of the radial gradient so
          the placeholder reads as a ghost, not a competing surface. */}
      <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[20px] bg-foreground/[0.02]">
        {/* Dark corner zone — kept as a faint shape so the placeholder
            silhouette matches the real card. Uses a simplified version
            of the real card's clip-path geometry. */}
        <div
          className="absolute inset-0 bg-foreground/[0.04]"
          style={{
            clipPath:
              "path('M 0 0 L 200 0 L 200 69 C 200 61.4 192.2 55.2 182.8 55.2 L 108.8 55.2 C 103.4 55.2 98 53.2 94.8 49.6 L 77.6 30.4 C 74.4 26.8 69.2 24.6 63.6 24.6 L 17.2 24.6 C 7.8 24.6 0 30.8 0 38.4 L 0 0 Z')",
          }}
        />

        <div className="flex-1" />

        {/* Category + title skeleton bars — bottom-left, matching the
            real card's text block. Three bars: short category, longer
            title row 1, shorter title row 2. */}
        <div className="relative z-10 flex flex-col gap-1.5 p-4">
          <div className="h-2 w-12 rounded-full bg-foreground/[0.06]" />
          <div className="mt-1 h-3 w-32 rounded-full bg-foreground/[0.06]" />
          <div className="h-3 w-24 rounded-full bg-foreground/[0.06]" />
          {/* Stack-logo row — three circles where tool logos would sit. */}
          <div className="mt-3 flex gap-1.5">
            <div className="size-5 rounded-full border border-foreground/[0.08] bg-foreground/[0.02]" />
            <div className="size-5 rounded-full border border-foreground/[0.08] bg-foreground/[0.02]" />
            <div className="size-5 rounded-full border border-foreground/[0.08] bg-foreground/[0.02]" />
          </div>
        </div>
      </div>
    </div>
  );
}

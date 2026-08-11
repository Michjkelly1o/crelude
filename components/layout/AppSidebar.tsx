'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Layers } from 'lucide-react';
import { DeleteBlueprintModal } from '@/components/ui/delete-blueprint-modal';
import { RenameBlueprintModal } from '@/components/ui/rename-blueprint-modal';
import { cn } from '@/lib/utils';
import type { Blueprint } from '@/lib/types';
import { Logo } from '@/components/layout/Logo';
import { SidebarProfile } from '@/components/layout/SidebarProfile';
import { SidebarCollapsibleIcon } from './sidebar/SidebarCollapsibleIcon';
import { SidebarMenuItem } from './sidebar/SidebarMenuItem';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useSidebarState } from '@/lib/sidebar-state-context';

const sidebarVariants = {
  open: { width: '280px' },
  closed: { width: '56px' },
};

interface AppSidebarProps {
  blueprints: Blueprint[];
  loading?: boolean;
  pendingGeneration?: { clientId: string; preview: string } | null;
  selectedPending?: boolean;
  onSelectPending?: () => void;
  currentBlueprintId?: string;
  onSelect: (blueprint: Blueprint) => void;
  onStar: (id: string, isStarred: boolean) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onNewBlueprint?: () => void;
  /** When false, user left the home shell (result, loading, etc.) — drives collapsed “+” tile styling. */
  isHome?: boolean;
  /** Which top-level route is active. Drives which sidebar item is highlighted. Defaults to home. */
  activeRoute?: 'home' | 'templates';
  /** Fired when the Templates menu item is tapped. Pages wire this to `router.push('/templates')`. */
  onOpenTemplates?: () => void;
  /**
   * When true, the sidebar ignores mouseenter/leave so a hover doesn't flip
   * the collapse animation. Used by the templates infinite canvas — dragging
   * across the sidebar edge would otherwise jiggle it.
   */
  disableHoverExpand?: boolean;
}

export function AppSidebar({
  blueprints,
  pendingGeneration = null,
  currentBlueprintId,
  onSelect,
  onStar,
  onRename,
  onDelete,
  onNewBlueprint,
  isHome = true,
  activeRoute = 'home',
  onOpenTemplates,
  disableHoverExpand = false,
}: AppSidebarProps) {
  // Lifted to a context at the root layout so the sidebar's collapse/hover
  // state survives client-side navigations. Without this, every route change
  // remounts the sidebar at `collapsed + not-hovered` and the user sees a
  // "starts to open then snaps back" glitch when they click an icon — the
  // browser doesn't re-fire `mouseenter` on the freshly-mounted element even
  // though the cursor is still over it.
  const { isCollapsed, setIsCollapsed, isHovered, setIsHovered } = useSidebarState();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  function commitEdit(id: string) {
    if (editTitle.trim()) onRename(id, editTitle.trim());
    setEditingId(null);
  }

  // Drives the WIDTH animation — flips the instant hover/collapse state changes.
  const isVisuallyCollapsed = isCollapsed && !isHovered;

  // Drives the CONTENT LAYOUT (centered icon-only rail vs. left-aligned expanded
  // layout). It deliberately lags `isVisuallyCollapsed`: expanded layout applies
  // the moment we start expanding, but the centered rail only takes over AFTER
  // the collapse animation finishes. So content stays left-aligned while the
  // width is shrinking and never snaps to the middle of a still-wide sidebar.
  // Initial value tracks the persisted hover/collapse so a freshly-mounted
  // sidebar that the context says is expanded skips the rail layout entirely.
  const [railLayout, setRailLayout] = useState(() => isCollapsed && !isHovered);

  /*
   * Phase 6.8 — was `useEffect(() => { if (!isVisuallyCollapsed) setRailLayout(false); }, [isVisuallyCollapsed])`.
   * The effect runs AFTER commit, costing a render-then-commit-then-re-render
   * cycle every time the sidebar expanded. Tracking the previous value in
   * state + adjusting during render delivers the same one-way "rail off the
   * moment expansion starts" semantic with no extra commit.
   *
   * The OPPOSITE direction (rail on after collapse fully settles) still lives
   * in `onAnimationComplete` below — that's a real DOM signal, not a derived
   * value, so it belongs as a callback.
   */
  const [prevVisuallyCollapsed, setPrevVisuallyCollapsed] = useState(isVisuallyCollapsed);
  if (isVisuallyCollapsed !== prevVisuallyCollapsed) {
    setPrevVisuallyCollapsed(isVisuallyCollapsed);
    if (!isVisuallyCollapsed) setRailLayout(false);
  }

  /** Collapsed rail: keep "New Blueprint" + tile framed when we're away from
   *  home AND not on the templates page (which gets its own active framing). */
  const collapseNewBlueprintFramed = railLayout && !isHome && activeRoute !== 'templates';

  return (
    <>
      <motion.aside
        onMouseEnter={() => { if (!disableHoverExpand) setIsHovered(true); }}
        onMouseLeave={() => { if (!disableHoverExpand) setIsHovered(false); }}
        className={cn(
          // Hidden on mobile — replaced by MobileSidebar drawer on small screens
          'hidden lg:flex h-full shrink-0 flex-col overflow-hidden transition-all duration-150 border border-border-subtle bg-card rounded-3xl shadow-sm'
        )}
        transition={{ duration: 0.10, ease: 'easeInOut' }}
        // `initial` set to the SAME variant as `animate` skips the mount-time
        // tween — so route changes don't animate the width from a default
        // back to the persisted state ("sidebar stretching" symptom).
        initial={isVisuallyCollapsed ? 'closed' : 'open'}
        animate={isVisuallyCollapsed ? 'closed' : 'open'}
        variants={sidebarVariants}
        onAnimationComplete={() => {
          // Collapse has fully settled → switch to the centered rail layout.
          if (isVisuallyCollapsed) setRailLayout(true);
        }}
      >
        {/* Fixed Header */}
        <div
          className={cn(
            'flex flex-col gap-5 pt-4 px-4 pb-4 z-10 bg-card shrink-0 w-full transition-all',
            // Rail (settled-collapsed): center logo + action; otherwise stretch full width.
            railLayout ? 'items-center' : 'items-stretch'
          )}
        >
          {/* Header */}
          <div className={cn(
            "flex items-center shrink-0 w-full",
            railLayout ? "justify-center" : "justify-between"
          )}>
            <Logo
              iconOnly={railLayout}
              className={railLayout ? 'shrink-0 justify-center' : undefined}
            />
            {!railLayout && (
              <SidebarCollapsibleIcon
                isCollapsed={isCollapsed}
                onClick={() => setIsCollapsed(!isCollapsed)}
              />
            )}
          </div>

          {/* Action stack — New Blueprint + Templates share a tight gap (matches
              the Recents list density), so they read as a related cluster. */}
          <div
            className={cn(
              'flex w-full flex-col gap-0.5 shrink-0',
              railLayout ? 'items-center' : 'items-stretch'
            )}
          >
            <SidebarMenuItem
              type="main-list"
              active={activeRoute === 'home' && !currentBlueprintId && !pendingGeneration ? 'active' : 'inactive'}
              label="New Blueprint"
              isCollapsed={railLayout}
              collapseNewBlueprintFramed={collapseNewBlueprintFramed}
              onClick={onNewBlueprint}
              className="shrink-0"
            />

            <SidebarMenuItem
              type="main-list"
              // Whichever route the user is on gets the active framed tile —
              // mirrors how New Blueprint becomes active on the home route.
              active={activeRoute === 'templates' ? 'active' : 'inactive'}
              label="Templates"
              icon={<Layers className="size-4 text-foreground" />}
              isCollapsed={railLayout}
              onClick={onOpenTemplates}
              className="shrink-0"
            />
          </div>
        </div>

        {/* Scrollable Content */}
        <div className={cn(
          "flex-1 min-h-0 flex flex-col pr-0.5 w-full items-stretch"
        )}>
          {!railLayout && (
            <ScrollArea className="flex-1 min-h-0 w-full">
              <div className="flex flex-col pb-4 pt-4 w-full px-4">
                {/*
                  Audit § 2.2 — hide the "Recents" header entirely when
                  there's nothing under it. New users (no blueprints yet,
                  no in-flight generation) used to see the header above
                  blank space, which read as a broken / loading state.
                  The empty surface is now genuinely empty.
                */}
                {(pendingGeneration || blueprints.length > 0) && (
                  <div className="flex items-center pl-[10px] shrink-0 w-full mb-2">
                    <p className="text-sm font-medium text-muted-foreground tracking-normal leading-4">
                      Recents
                    </p>
                  </div>
                )}

                <div className="flex flex-col gap-0.5 w-full">
                  {pendingGeneration && (
                    <SidebarMenuItem
                      type="secondary-list"
                      active="active"
                      label={<span>Generating...</span>}
                      isCollapsed={false}
                    />
                  )}

                  {blueprints.map((blueprint) => {
                    const isSelected = blueprint.id === currentBlueprintId;
                    const labelContent: React.ReactNode = blueprint.title;

                    return (
                      <SidebarMenuItem
                        key={blueprint.id}
                        type="secondary-list"
                        active={isSelected ? 'active' : 'inactive'}
                        label={labelContent}
                        isPinned={blueprint.is_starred}
                        isCollapsed={false}
                        onClick={() => {
                          onSelect(blueprint);
                        }}
                        onPin={() => onStar(blueprint.id, !blueprint.is_starred)}
                        onRename={() => {
                          setEditingId(blueprint.id);
                          setEditTitle(blueprint.title);
                        }}
                        onDelete={() => setDeleteId(blueprint.id)}
                      />
                    );
                  })}
                </div>
              </div>
            </ScrollArea>
          )}
        </div>

        {/* Fixed Footer */}
        <div className="shrink-0 mt-auto z-10 bg-card">
          <SidebarProfile isCollapsed={railLayout} />
        </div>
      </motion.aside>

      <DeleteBlueprintModal
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) onDelete(deleteId);
        }}
      />

      <RenameBlueprintModal
        open={!!editingId}
        currentTitle={editTitle}
        onClose={() => setEditingId(null)}
        onConfirm={(newTitle) => {
          if (editingId) onRename(editingId, newTitle);
        }}
      />
    </>
  );
}


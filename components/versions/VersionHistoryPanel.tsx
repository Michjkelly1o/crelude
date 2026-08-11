'use client';

/**
 * VersionHistoryPanel — Google-Sheets-style version archive.
 *
 * Layout:
 *   - Desktop: fixed-width (320px) panel anchored to the right edge of the
 *     viewport. Doesn't sit inside the floating sidebar — it's a SECOND side
 *     panel. The result canvas to its left shrinks (consumer handles that).
 *   - Mobile: right-edge sheet with blur backdrop. Mutually exclusive with
 *     the main MobileSidebar — clicking the version button on mobile must
 *     close the sidebar first (consumer's job).
 *
 * Behavior:
 *   - Click a version → preview-render that version's content on the canvas.
 *     Desktop only — mobile hides the canvas behind the sheet so previewing
 *     would be invisible. On mobile, taps run "Use this version" directly
 *     (we surface that via the panel's `mobileTapPromotes` mode).
 *   - Hover → reveal a kebab `…` button that opens a small popover with
 *     "Use this version" + "Name this version".
 *   - Renaming uses a tiny dedicated modal (reusing ModalShell primitive).
 *
 * Data: lazy-loaded via `useBlueprintVersions(blueprintId, { enabled: open })`.
 * Fetches once when the panel opens; further opens are silent re-fetches.
 */

import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, MoreVertical, Pencil, X } from 'lucide-react';

import { cn } from '@/lib/utils';
import {
  BACKDROP_VARIANTS,
  DRAWER_RIGHT_VARIANTS,
  DRAWER_SPRING,
  instantTransition,
} from '@/lib/motion/presets';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
} from '@/components/ui/dropdown-menu';
import { ListMenu } from '@/components/ui/list-menu';
import { RenameVersionModal } from '@/components/versions/RenameVersionModal';
import type { BlueprintVersion } from '@/lib/types';
import { useBlueprintVersions } from '@/lib/hooks/useBlueprintVersions';

export interface VersionHistoryPanelProps {
  open: boolean;
  onClose: () => void;
  blueprintId: string;
  /**
   * The parent blueprint's `mutation_version` at panel-open time.
   * Threaded through to the promote endpoint as `expected_mutation_version`
   * so two-tab promotes can't silently overwrite each other (audit § 1.1).
   * Optional — legacy rows without the column simply skip the gate.
   */
  blueprintMutationVersion?: number | null;
  /**
   * Which version is currently being previewed on the canvas. `null` means
   * the live current version (i.e. `currentIndex` from the server). Caller
   * owns this state so it can wire the preview into ResultTabs.
   */
  previewVersionId: string | null;
  /** Click a row → preview that version on the canvas. Desktop-only effect. */
  onPreviewVersion: (versionId: string | null) => void;
  /** Called after a successful promote — consumer refreshes its blueprint state. */
  onAfterPromote: () => void;
  /** Mobile = render as a full-bleed sheet with blur backdrop. */
  isMobile: boolean;
}

/**
 * Group label for a version's `created_at`:
 *   - "Today" if same calendar day as now
 *   - "Yesterday" if 1 day ago
 *   - Weekday name ("Saturday") if within 6 days
 *   - "MMM D" ("Jun 2") otherwise — concise; year added only on cross-year
 */
function groupLabel(iso: string, now: Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';

  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (sameDay(d, now)) return 'Today';
  if (sameDay(d, yesterday)) return 'Yesterday';

  const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays >= 0 && diffDays < 7) {
    return d.toLocaleDateString(undefined, { weekday: 'long' });
  }

  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

/** Default per-row label when the user hasn't set a custom name. */
function defaultVersionName(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function VersionHistoryPanel({
  open,
  onClose,
  blueprintId,
  blueprintMutationVersion,
  previewVersionId,
  onPreviewVersion,
  onAfterPromote,
  isMobile,
}: VersionHistoryPanelProps) {
  const { versions, currentIndex, isLoading, error, rename, promote } =
    useBlueprintVersions(blueprintId, { enabled: open });

  const [renameTarget, setRenameTarget] = useState<BlueprintVersion | null>(null);

  // Group versions by date label — newest first. Sort BEFORE grouping so the
  // resulting groups remain in chronological order within the page.
  const grouped = useMemo(() => {
    if (!versions) return [] as Array<{ label: string; items: BlueprintVersion[] }>;
    const sorted = [...versions].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
    const now = new Date();
    const map = new Map<string, BlueprintVersion[]>();
    for (const v of sorted) {
      const k = groupLabel(v.created_at, now);
      const arr = map.get(k) ?? [];
      arr.push(v);
      map.set(k, arr);
    }
    return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
  }, [versions]);

  // Reduced-motion gate — collapses the drawer spring + backdrop fade
  // to instant for users with `prefers-reduced-motion: reduce`.
  const reduced = useReducedMotion();

  const handlePromote = async (versionId: string) => {
    // Audit § 1.1 — pass the parent's `mutation_version` so the server
    // can gate the UPDATE and surface a 409 PROMOTE_RACE_LOST when
    // another tab beat us to the same row. The hook converts that 409
    // into a "refresh and try again" toast instead of a silent overwrite.
    await promote(versionId, blueprintMutationVersion ?? null);
    onPreviewVersion(null);
    onAfterPromote();
  };

  // ── Desktop & mobile share most of the body, only the chrome differs ──────
  const body = (
    <div className="flex h-full flex-col bg-card">
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
        <h2 className="text-base font-semibold text-foreground">Version history</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-8 items-center justify-center rounded-[8px] text-emphasis-muted transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Scrollable list */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {isLoading && !versions && <PanelSkeleton />}
        {error && (
          <div className="px-3 py-6 text-center text-sm text-destructive">{error}</div>
        )}
        {versions && versions.length === 0 && (
          <div className="px-3 py-6 text-center text-xs text-emphasis-muted">
            No versions yet. Regenerate this blueprint to start a history.
          </div>
        )}
        {versions &&
          grouped.map((g) => (
            // `space-y-1.5` adds vertical breathing room between rows
            // inside a date group. Each `<VersionRow>` is `px-3 py-2`,
            // so without explicit spacing the rows sit flush — read
            // as a single block instead of distinct entries.
            <div key={g.label} className="mb-3 space-y-1.5">
              <div className="px-3 pb-1 pt-2 text-xs font-medium text-emphasis-muted">
                {g.label}
              </div>
              {g.items.map((v) => {
                const indexInArray = versions.findIndex((x) => x.id === v.id);
                const isCurrent = indexInArray === currentIndex;
                const isPreviewing = previewVersionId === v.id;
                const isActiveOnCanvas =
                  isPreviewing || (previewVersionId === null && isCurrent);

                return (
                  <VersionRow
                    key={v.id}
                    version={v}
                    isCurrent={isCurrent}
                    isActiveOnCanvas={isActiveOnCanvas}
                    isMobile={isMobile}
                    // 1-indexed: Version 1 is the OLDEST entry (array
                    // position 0), Version N is the newest. Stays
                    // stable across reorderings because we recompute
                    // from `indexInArray` every render.
                    versionNumber={indexInArray + 1}
                    onClick={() => {
                      if (isMobile) {
                        // Mobile: tapping a row applies it directly — the
                        // canvas isn't visible behind the sheet so live
                        // preview wouldn't be observable.
                        if (!isCurrent) void handlePromote(v.id);
                      } else if (isCurrent) {
                        // Desktop, current version row — never SET
                        // previewVersionId to the current version's id.
                        // The canvas already shows this exact snapshot
                        // (displayBlueprint === blueprint when nothing
                        // is previewed), so flipping `isPreviewingPast`
                        // on would only mis-gate downstream features
                        // (AI Prompts, Edit & Regenerate) that
                        // (correctly) suppress themselves while
                        // previewing past versions. Effect: clicking the
                        // current row clears any active preview of
                        // ANOTHER version (intuitive "back to current"
                        // affordance) and is a no-op when nothing is
                        // being previewed.
                        onPreviewVersion(null);
                      } else {
                        // Desktop, non-current row — click toggles the
                        // canvas preview for that version. Clicking the
                        // same row again clears it (back to current).
                        onPreviewVersion(isPreviewing ? null : v.id);
                      }
                    }}
                    onUseThisVersion={() => void handlePromote(v.id)}
                    onRename={() => setRenameTarget(v)}
                  />
                );
              })}
            </div>
          ))}
      </div>
    </div>
  );

  return (
    <>
      <AnimatePresence>
        {open && (
          isMobile ? (
            // Mobile sheet: full-bleed-from-right + blur backdrop. Backdrop click
            // closes; sheet itself stops propagation so inner clicks don't.
            <div className="fixed inset-0 z-50 lg:hidden">
              {/* Backdrop uses DRAWER_SPRING (same as the sheet) so the
                  fade-out finishes in sync with the slide-out — without
                  this, the backdrop disappears at ~200ms while the
                  spring is still settling for another ~200ms, breaking
                  the modal context mid-animation (reads as a glitch). */}
              <motion.div
                className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
                onClick={onClose}
                aria-hidden
                variants={BACKDROP_VARIANTS}
                initial="hidden"
                animate="visible"
                exit="exit"
                transition={instantTransition(DRAWER_SPRING, reduced)}
              />
              <motion.div
                className="absolute inset-y-0 right-0 w-[min(360px,90vw)] shadow-[0_20px_24px_-4px_rgba(10,13,18,0.1)]"
                variants={DRAWER_RIGHT_VARIANTS}
                initial="hidden"
                animate="visible"
                exit="exit"
                transition={instantTransition(DRAWER_SPRING, reduced)}
              >
                {body}
              </motion.div>
            </div>
          ) : (
            // Desktop side panel — slides in from the right edge.
            //
            // `fixed` (not `absolute`) is load-bearing: the panel is
            // positioned relative to the VIEWPORT directly, so it
            // doesn't get pushed around by ancestor changes. Previously
            // `absolute` walked up to the nearest positioned ancestor
            // — when ResultTabs's outer wrapper became `relative` AND
            // had `lg:mr-[344px]` applied (the canvas-shrink for the
            // open panel), the panel's `right-3` anchor moved 344px
            // INWARD, overlapping the header buttons (Export / AI
            // Prompts / Edit & Regenerate). Mobile already uses `fixed`
            // for the same reason — desktop now matches.
            //
            // The consumer (ResultTabs) shrinks the canvas area via
            // `lg:mr-[344px]` so the floating header + content stay
            // 320+12+12=344px clear of the panel; that math is unchanged.
            // `inset-y-3 right-3` positions; `x: 100%` translates
            // off-screen to the right when hidden.
            <motion.div
              className="hidden lg:flex fixed top-3 right-3 bottom-3 w-[320px] flex-col overflow-hidden rounded-[16px] border border-border bg-card shadow-[0px_20px_24px_-4px_rgba(10,13,18,0.1),0px_8px_8px_-4px_rgba(10,13,18,0.04)] z-30"
              variants={DRAWER_RIGHT_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={instantTransition(DRAWER_SPRING, reduced)}
            >
              {body}
            </motion.div>
          )
        )}
      </AnimatePresence>

      <RenameVersionModal
        open={renameTarget !== null}
        onClose={() => setRenameTarget(null)}
        currentName={
          renameTarget ? renameTarget.name ?? defaultVersionName(renameTarget.created_at) : ''
        }
        hasCustomName={Boolean(renameTarget?.name)}
        onConfirm={(name) => {
          if (renameTarget) void rename(renameTarget.id, name);
          setRenameTarget(null);
        }}
      />
    </>
  );
}

interface VersionRowProps {
  version: BlueprintVersion;
  isCurrent: boolean;
  isActiveOnCanvas: boolean;
  isMobile: boolean;
  /**
   * 1-indexed version number derived from the row's position in the
   * versions array (oldest = Version 1). Shown on every row so users
   * can tell V1 from V2 from V3 at a glance — previously only the
   * current row had any meta label ("Current version"), which left
   * past versions looking like undifferentiated timestamps.
   */
  versionNumber: number;
  onClick: () => void;
  onUseThisVersion: () => void;
  onRename: () => void;
}

function VersionRow({
  version,
  isCurrent,
  isActiveOnCanvas,
  isMobile,
  versionNumber,
  onClick,
  onUseThisVersion,
  onRename,
}: VersionRowProps) {
  const displayName = version.name ?? defaultVersionName(version.created_at);

  return (
    <div
      className={cn(
        'group relative flex items-start gap-2 rounded-[10px] px-3 py-2 transition-colors',
        'cursor-pointer hover:bg-secondary',
        isActiveOnCanvas && 'bg-secondary',
      )}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
    >
      {/* Chevron removed — it didn't communicate any meaningful state.
          The active row already signals itself via `bg-secondary`, so
          the icon was visual noise. */}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-foreground">
          {displayName}
        </div>
        {/* "Version N" subtitle on EVERY row — current rows append the
            "Current" tag with a middle-dot separator. Past rows just
            show their number ("Version 2") so users can compare against
            the current at a glance. */}
        <div className="mt-0.5 text-xs text-emphasis-muted">
          Version {versionNumber}
          {isCurrent && ' · Current'}
        </div>
      </div>

      {/* Kebab menu — IDENTICAL chrome to the sidebar's `<MoreDropdown isMini />`
          (see components/layout/sidebar/MoreDropdown.tsx). Same outer size,
          same inner hover/open card-with-border treatment, same content
          styling, same `ListMenu` items. The only difference is the action
          list (Use this version / Rename instead of Pin / Rename / Delete).
          Width is `w-max` + `whitespace-nowrap` so labels stay on one line. */}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={(props) => (
            <button
              type="button"
              {...props}
              onClick={(e) => {
                e.stopPropagation();
                props.onClick?.(e);
              }}
              aria-label="Version actions"
              className={cn(
                // Outer trigger — matches MoreDropdown's `isMini` variant exactly.
                // `self-center` overrides the row's `items-start` so the kebab
                // sits vertically centered with the row content (whether the
                // row has one line or two).
                'flex items-center justify-center shrink-0 self-center rounded-[10px] transition-colors group/morebtn outline-none size-9',
                // Desktop: kebab hidden until row hover; visible while menu
                // is open so clicks don't cause it to disappear mid-action.
                // Mobile: always visible (no hover input).
                !isMobile && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100',
              )}
            >
              <div
                className={cn(
                  'flex items-center justify-center rounded-[10px] transition-colors size-[32px]',
                  'bg-transparent',
                  'group-hover/morebtn:bg-card group-hover/morebtn:border-border group-hover/morebtn:border',
                  'dark:group-hover/morebtn:bg-card dark:group-hover/morebtn:border-border dark:group-hover/morebtn:border',
                  'group-data-[state=open]/morebtn:bg-card group-data-[state=open]/morebtn:border-border',
                )}
              >
                <MoreVertical className="size-4 text-foreground dark:group-hover/morebtn:text-foreground" />
              </div>
            </button>
          )}
        />
        <DropdownMenuContent
          align="end"
          sideOffset={4}
          className="w-max min-w-[180px] whitespace-nowrap p-2 flex flex-col gap-0 rounded-xl border border-border shadow-[0px_4px_10px_0px_rgba(0,0,0,0.04)]"
        >
          {/* Always shown for every row — including the current one — so the
              option list is consistent across the panel. Clicking it on the
              current version is a client-side no-op (no server call, no
              toast); on any other version it promotes that version. */}
          <ListMenu
            onClick={(e) => {
              e.stopPropagation();
              if (!isCurrent) onUseThisVersion();
            }}
            leftIcon={<Check className="size-4" />}
            label="Use this version"
            variant="sm"
            className={cn(isCurrent && 'opacity-50 cursor-default hover:!bg-transparent focus:!bg-transparent')}
          />
          <ListMenu
            onClick={(e) => {
              e.stopPropagation();
              onRename();
            }}
            leftIcon={<Pencil className="size-4" />}
            label="Rename"
            variant="sm"
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function PanelSkeleton() {
  return (
    <div className="space-y-3 px-3 py-2">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="space-y-2">
          <div className="h-3 w-2/5 animate-pulse rounded bg-muted" />
          <div className="h-3 w-4/5 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}

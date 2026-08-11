'use client';

/**
 * ArchDecisionsPanel — the "Why this, not that?" side panel (desktop) /
 * bottom sheet (mobile).
 *
 * Why inline chrome (no shared shell):
 *   The existing `ModalShell` is a confirm-dialog primitive (icon → title
 *   → Cancel/Confirm) — wrong shape for a side panel. The existing larger
 *   modals (`DatabaseSchemaModal`, `N8nScaffoldModal`) each inline their
 *   own centered chrome rather than share a shell, and the side panel is
 *   a fundamentally different layout shape than either (right-anchored
 *   desktop / bottom-anchored mobile, not centered). The audit during
 *   P2.1 concluded that adding a generic `SidePanelShell` for one caller
 *   would be premature abstraction; per the feature spec § 10.4 we reuse
 *   only the FOCUS-TRAP HOOK (`useFocusTrap`) and the visual primitives
 *   (`ToolLogo`, button hierarchy), and inline the rest.
 *
 * Controlled component. Parent (WorkflowDiagram) owns:
 *   - L1 cache (`useState` per mount)
 *   - AbortController for in-flight fetches
 *   - Auto-switch behavior when the user clicks a different tool while
 *     the panel is open
 *
 * Per the [UI Copy Principles](../../docs/UI-Copy-Principles.md), every
 * user-visible string here is project-focused and does NOT name internal
 * system terms (catalog, candidate pool, recommendation engine, the
 * model, etc.). Per spec § 17 decision #4 the filter SOURCE
 * (`cluster` vs `filter`) is never rendered to the user — the panel
 * ignores it entirely.
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';

import { cn } from '@/lib/utils';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ToolLogo } from '@/components/ui/tool-logo';
import { ToolCard } from '@/components/ui/tool-card';
import { AuthRequiredState } from '@/components/ui/auth-required-state';
import {
  BACKDROP_VARIANTS,
  DRAWER_RIGHT_VARIANTS,
  DRAWER_SPRING,
  SHEET_UP_VARIANTS,
  SUBTLE_FADE,
  instantTransition,
} from '@/lib/motion/presets';

// ─────────────────────────────────────────────────────────────────────────────
// Public types — parent assembles state and passes it down
// ─────────────────────────────────────────────────────────────────────────────

export type ArchDecisionsAlternative = {
  tool_id: string;
  display_name: string;
  tradeoff: string;
  /** Official documentation URL from the catalog. Null when absent. */
  docs_url: string | null;
  /**
   * Display category + tier badge denormalized server-side at write
   * time from the SAME catalog the Recommended Stack uses, so both
   * surfaces show identical labels for the same tool. Both fields
   * are intentionally `string | null | undefined`:
   *   - string    → live label (e.g. "Database & Backend" / "Free tier available")
   *   - null      → write-time catalog lookup missed (rare race / drift)
   *   - undefined → cached entry was written BEFORE these fields existed
   *
   * The card treats null and undefined the same — "Alternative" as
   * the category fallback, badge omitted entirely if no tier.
   */
  category_label?: string | null;
  tier_badge?: string | null;
};

export type ArchDecisionsPanelState =
  | { status: 'loading' }
  | { status: 'success'; alternatives: ArchDecisionsAlternative[] }
  /** The deterministic filter (or LLM step) produced zero candidates. */
  | { status: 'empty' }
  /**
   * Per-Version Caches (Phase 3) — the past version being previewed
   * never had Alternatives generated for this tool when it was the
   * current version. Distinct from `empty` (where the filter ran but
   * produced nothing) — here the LLM never ran at all. Rendered with
   * a "Back to current version" CTA, not a retry button.
   */
  | { status: 'no-cache-for-version'; onBackToCurrent: () => void }
  /** Viewer isn't signed in (route 401'd) — renders a sign-in prompt. */
  | { status: 'auth-required' }
  | { status: 'error'; onRetry: () => void };

export type ArchDecisionsClickedTool = {
  id: string;
  displayName: string;
  websiteUrl?: string;
  logoUrl?: string;
};

export interface ArchDecisionsPanelProps {
  open: boolean;
  onClose: () => void;
  /**
   * The tool the user clicked. The panel renders nothing when null
   * (defensive — the parent should not render this component without a
   * resolved tool, but the guard keeps the type honest).
   */
  clickedTool: ArchDecisionsClickedTool | null;
  /** Loading / success / empty / error — controlled by the parent. */
  state: ArchDecisionsPanelState;
}

// ─────────────────────────────────────────────────────────────────────────────
// Card — one alternative tool
// ─────────────────────────────────────────────────────────────────────────────

function AlternativeCard({
  alt,
}: {
  alt: ArchDecisionsAlternative;
}) {
  // Use the shared `<ToolCard>` so the alternative-tool item visually
  // matches the "Recommended Stack" card on the Text Blueprint tab.
  //
  // `category_label` + `tier_badge` are denormalized server-side from
  // the SAME catalog source the Recommended Stack uses — see the
  // /api/architecture-decisions route's response builder. We just
  // pass them through here; no client-side derivation, no buckets.
  //
  // Fallbacks:
  //   - `category_label` missing (old cached entry, or write-time
  //     catalog miss) → "Alternative" so the bottom strip isn't empty.
  //   - `tier_badge` missing → undefined so the badge is simply
  //     omitted (better than showing a guessed label).
  return (
    <ToolCard
      name={alt.display_name}
      description={alt.tradeoff}
      category={alt.category_label ?? 'Alternative'}
      tier={alt.tier_badge ?? undefined}
      websiteUrl={alt.docs_url ?? undefined}
      href={alt.docs_url ?? undefined}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// State bodies — loading / success / empty / error
// ─────────────────────────────────────────────────────────────────────────────

function LoadingBody() {
  // Three skeleton cards — most pools resolve to 3 picks. The user reads
  // "your alternatives are coming" without us claiming a specific count.
  return (
    <div className="flex flex-col gap-3" role="status" aria-label="Loading alternatives">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="flex w-full flex-col gap-3 rounded-[20px] border border-border bg-card p-4"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-8 rounded-[8px]" />
            <Skeleton className="h-4 w-32" />
          </div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ))}
    </div>
  );
}

function SuccessBody({
  alternatives,
}: {
  alternatives: ArchDecisionsAlternative[];
}) {
  // Spec § 17 decision #6: when only 1 card renders, NO extra copy is
  // added. The single card stands on its own. The header subtitle is
  // the only context the user needs.
  return (
    <div className="flex flex-col gap-3">
      {alternatives.map((alt) => (
        <AlternativeCard key={alt.tool_id} alt={alt} />
      ))}
    </div>
  );
}

function EmptyBody() {
  // Per spec § 2 edge-case journey + UI Copy Principles: project-focused
  // framing, no mention of "catalog" or "candidate pool".
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
      <p className="text-sm font-medium leading-5 text-foreground">
        This tool is the strongest match for what you&rsquo;re building.
      </p>
      <p className="text-sm leading-5 text-muted-foreground">
        No close alternatives stood out for this step.
      </p>
    </div>
  );
}

function ErrorBody({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
      <p className="text-sm leading-5 text-muted-foreground">
        Couldn&rsquo;t load alternatives. Try again in a moment.
      </p>
      <Button hierarchy="Secondary gray" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/**
 * Per-Version Caches (Phase 3) — friendly empty state for past
 * versions that never had Alternatives generated for this tool when
 * the version was current. Distinct from `EmptyBody` (which means
 * "the filter ran but found nothing"): here the LLM never ran at all.
 * CTA snaps the canvas back to current so the user can see live
 * Alternatives or promote this version.
 */
function NoCacheForVersionBody({ onBackToCurrent }: { onBackToCurrent: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
      <p className="text-sm font-medium leading-5 text-foreground">
        Alternatives weren&rsquo;t generated for this version
      </p>
      <p className="text-sm leading-5 text-muted-foreground">
        Alternatives are cached per version. Switch back to the current
        version to view its alternatives, or promote this version to
        make it current.
      </p>
      <Button hierarchy="Secondary gray" size="sm" onClick={onBackToCurrent}>
        Back to current version
      </Button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────

export function ArchDecisionsPanel({
  open,
  onClose,
  clickedTool,
  state,
}: ArchDecisionsPanelProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  // Detect desktop breakpoint so we can pick the correct slide variant.
  // Mobile (<lg) = SHEET_UP_VARIANTS (slides from bottom). Desktop (lg+)
  // = DRAWER_RIGHT_VARIANTS (slides from right). framer-motion needs to
  // know which axis to translate FROM at mount time, so this can't be
  // pure CSS like the previous Tailwind responsive class approach.
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    setIsDesktop(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Focus trap + auto-restore (round-2 audit § 2.17). Reuses the same
  // hook every other modal in the app uses — keyboard focus stays
  // inside the panel and snaps back to the prior trigger on close.
  useFocusTrap(cardRef, open);

  // Close on Escape.
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  // Reduced-motion gate — collapses the body cross-fade to instant for
  // users with `prefers-reduced-motion: reduce`.
  const reduced = useReducedMotion();

  // Pick the slide variant based on viewport: bottom-sheet on mobile,
  // right-edge drawer on desktop. Both use DRAWER_SPRING for the
  // physics so the two layouts feel like sibling drawers, not
  // different animations.
  const panelVariants = isDesktop ? DRAWER_RIGHT_VARIANTS : SHEET_UP_VARIANTS;

  const body = renderBody(state);

  const panel = (
    <AnimatePresence>
      {open && clickedTool && (
        <div
          className="fixed inset-0 z-50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="arch-decisions-title"
        >
          {/* Backdrop — fades in alongside the slide. Clicking closes.
              Uses DRAWER_SPRING (same as the card) instead of SUBTLE_FADE
              so the backdrop opacity transition finishes at the SAME
              time as the card's slide. Without this, the backdrop fades
              out in 200ms while the spring is still settling for ~300ms
              more — the modal dimming vanishes mid-animation and the
              panel reads as "glitching" / pausing / restarting. */}
          <motion.button
            type="button"
            aria-label="Close panel"
            onClick={onClose}
            className="absolute inset-0 cursor-default bg-black/40 backdrop-blur-[2px]"
            variants={BACKDROP_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={instantTransition(DRAWER_SPRING, reduced)}
          />

          {/* Panel card — floats with 12px gap on every edge (mobile +
              desktop), matching VersionHistoryPanel's desktop posture.
              The backdrop behind makes the whole thing read as a modal.
              Slides in on the axis dictated by viewport; `DRAWER_SPRING`
              gives natural drawer-pulled-out physics. */}
          <motion.div
            ref={cardRef}
            className={cn(
              // Position + sizing — floats with `*-3` inset on every
              // edge. Mobile: bottom-anchored, 80vh tall. Desktop: right-
              // anchored, fills the inset height (no h: required because
              // top-3 + bottom-3 implicitly defines the height).
              'absolute right-3 bottom-3 left-3 flex h-[80vh] flex-col',
              'lg:top-3 lg:left-auto lg:h-auto lg:w-[400px]',
              // Visual chrome — rounded on ALL sides (matches
              // VersionHistoryPanel) since the card no longer touches
              // any viewport edge. Border + soft drop shadow.
              'overflow-hidden bg-card rounded-[16px] border border-border',
              'shadow-[0px_20px_24px_-4px_rgba(10,13,18,0.1),0px_8px_8px_-4px_rgba(10,13,18,0.04)]',
            )}
            variants={panelVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={instantTransition(DRAWER_SPRING, reduced)}
          >
        {/* Sticky header — spec § 10.9 decision #5: header stays visible
            while card list scrolls; user always sees which tool they
            clicked. */}
        <div className="sticky top-0 z-10 flex items-start gap-3 border-b border-border bg-card px-5 py-4">
          <ToolLogo
            displayName={clickedTool.displayName}
            websiteUrl={clickedTool.websiteUrl}
            logoUrl={clickedTool.logoUrl}
            className="size-9 rounded-[10px]"
          />
          <div className="min-w-0 flex-1">
            <h2
              id="arch-decisions-title"
              className="truncate text-base font-semibold leading-6 text-foreground"
            >
              {clickedTool.displayName}
            </h2>
            <p className="truncate text-xs leading-4 text-muted-foreground">
              Considered alternatives for your workflow
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mt-1 -mr-1 flex size-8 shrink-0 items-center justify-center rounded-[8px] text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        {/* Body — scrolls vertically when content exceeds viewport.
            Spec § 10.9: panel content area is independently scrollable
            (the sticky header above stays anchored). */}
        {/* Body — one of four state renderings (loading / success /
            empty / error). Wrapped in AnimatePresence so the auto-
            switch flow (user clicks a different tool while the panel
            is open) reads as a graceful content swap instead of a
            visual snap. Key by status so each state is treated as a
            distinct child. Padding lives on the motion.div (NOT the
            scroll container) so bottom padding stays visible when
            content scrolls — Chrome quirk workaround. */}
        <div className="flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            {/* NOTE: initial / animate / exit use DIRECT OBJECT VALUES
                instead of `variants={BODY_SWAP_VARIANTS}` + name refs
                ("hidden" / "visible" / "exit"). Direct objects bypass
                framer-motion's automatic variant propagation — without
                this, when the OUTER panel card animates to its "exit"
                variant (DRAWER_RIGHT_VARIANTS), framer-motion would
                cascade the same variant name DOWN to this inner motion
                element. Since BODY_SWAP_VARIANTS also defines `exit`,
                the body would fade out in 200ms while the card is still
                spring-sliding for another 200ms — producing the
                "content vanishes, empty card pauses, then slides out"
                jank. Direct values are explicit and never inherit. */}
            <motion.div
              className="p-4"
              key={state.status}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={instantTransition(SUBTLE_FADE, reduced)}
            >
              {body}
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined'
    ? createPortal(panel, document.body)
    : null;
}

function renderBody(state: ArchDecisionsPanelState) {
  switch (state.status) {
    case 'loading':
      return <LoadingBody />;
    case 'success':
      return <SuccessBody alternatives={state.alternatives} />;
    case 'empty':
      return <EmptyBody />;
    case 'no-cache-for-version':
      return <NoCacheForVersionBody onBackToCurrent={state.onBackToCurrent} />;
    case 'auth-required':
      return <AuthRequiredState action="see alternative tools" />;
    case 'error':
      return <ErrorBody onRetry={state.onRetry} />;
  }
}

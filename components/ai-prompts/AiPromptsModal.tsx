'use client';

/**
 * AiPromptsModal — modal that shows the rendered AI Prompts build plan.
 *
 * Reuses the centered-card pattern from `DatabaseSchemaModal` +
 * `N8nScaffoldModal`:
 *   - `fixed inset-0 z-50` portal
 *   - `bg-black/40 backdrop-blur-[2px]` backdrop
 *   - `rounded-[24px] bg-card` card, max-w-[840px]
 *   - `useFocusTrap` for keyboard focus management
 *   - Escape / backdrop / X button to close
 *
 * Copy + Download both live on the embedded `<CodeViewer>` — it has
 * those actions built-in (P2.3 + P2.4). We pass `filename` so the
 * download saves as `<blueprint-slug>-ai-prompts.md`.
 *
 * The disclaimer (spec § 10.9) appears in TWO spots — the banner here
 * AND embedded in the rendered markdown file. Both read the same
 * constant from `lib/ai-prompt-pack/copy.ts` so they never drift.
 *
 * Reduced-motion (P2.9) — every transition class uses
 * `motion-reduce:transition-none`; the `Loader2` spinner uses
 * `motion-reduce:animate-none` so screen-blink users see a static icon.
 */

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, Info, Loader2, Sparkles, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';

import { cn } from '@/lib/utils';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';
import { Button } from '@/components/ui/button';
import { CodeViewer } from '@/components/ui/code-viewer';
import { FeaturedIcon } from '@/components/ui/featured-icon';
import { AuthRequiredState } from '@/components/ui/auth-required-state';
import {
  BACKDROP_VARIANTS,
  BODY_SWAP_VARIANTS,
  MODAL_CARD_VARIANTS,
  SUBTLE_FADE,
  SURFACE_SPRING,
  instantTransition,
} from '@/lib/motion/presets';
import {
  AI_PROMPTS_DISCLAIMER,
  AI_PROMPTS_MODAL_SUBTITLE,
} from '@/lib/ai-prompt-pack/copy';
import { deriveBlueprintSlug } from '@/lib/ai-prompt-pack/markdown';

export type AiPromptsModalState =
  | { status: 'loading' }
  | {
    status: 'success';
    markdown: string;
    matchedLockId: string | null;
  }
  /**
   * Per-Version Caches (Phase 3) — user is previewing a past version
   * that never had AI Prompts generated when it was current. Rendered
   * as a friendly empty state with a "Back to current version" CTA
   * rather than the error UI — this is an EXPECTED outcome, not a
   * failure.
   */
  | { status: 'no-cache-for-version'; onBackToCurrent: () => void }
  /** Viewer isn't signed in (route 401'd) — renders a sign-in prompt. */
  | { status: 'auth-required' }
  | { status: 'error'; message: string; onRetry: () => void };

export interface AiPromptsModalProps {
  open: boolean;
  onClose: () => void;
  /**
   * The blueprint's title — used for the modal heading + filename
   * derivation. Null when the parent hasn't resolved one yet.
   */
  blueprintTitle: string | null;
  state: AiPromptsModalState;
}

export function AiPromptsModal({
  open,
  onClose,
  blueprintTitle,
  state,
}: AiPromptsModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  // Focus trap + auto-restore (round-2 audit § 2.17). Same hook every
  // modal in the app uses.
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

  // Reduced-motion gate — shared with the global MotionConfig but
  // explicit here so the spring transition collapses to a zero-duration
  // tween instead of running its physics with no perceptible effect.
  const reduced = useReducedMotion();

  const displayTitle = blueprintTitle ?? 'Untitled blueprint';
  const slug = deriveBlueprintSlug(blueprintTitle);
  const filename = `${slug}-ai-prompts.md`;

  const modal = (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-prompts-modal-title"
        >
          {/* Backdrop — click to close. Fades in/out via SUBTLE_FADE. */}
          <motion.button
            type="button"
            aria-label="Close AI Prompts"
            onClick={onClose}
            className="absolute inset-0 cursor-default bg-black/40 backdrop-blur-[2px]"
            variants={BACKDROP_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={instantTransition(SUBTLE_FADE, reduced)}
          />

          {/* Modal card — scale-in 0.96 → 1.0 with the surface spring.
              `h-[600px]` is a FIXED height so the card never resizes
              between state swaps — loading skeleton, success
              CodeViewer, error, and "no cache for version" empty state
              all live inside a constant-size container. Without this
              the modal jumped on every state transition, which read as
              broken UX. `max-h-[calc(100vh-32px)]` still caps it on
              short viewports (laptops with browser chrome cutting into
              the viewport, mobile landscape, etc.). Standardized across
              all three feature modals (DatabaseSchemaModal +
              N8nScaffoldModal use the same height). */}
          <motion.div
            ref={cardRef}
            className={cn(
              'relative z-10 flex w-full max-w-[840px] flex-col overflow-hidden rounded-[24px] bg-card',
              'shadow-[0px_20px_24px_-4px_rgba(10,13,18,0.1),0px_8px_8px_-4px_rgba(10,13,18,0.04)]',
              'h-[600px] max-h-[calc(100vh-32px)]',
            )}
            variants={MODAL_CARD_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={instantTransition(SURFACE_SPRING, reduced)}
          >
            {/* Header — uses the shared `FeaturedIcon` (md, 48px) so the
            affordance matches the text-blueprint section's icon at
            ResultTabs.tsx and stays consistent with every other modal
            in the app (DatabaseSchemaModal, N8nScaffoldModal). */}
            <div className="flex items-start gap-3 border-b border-border px-5 py-4">
              <FeaturedIcon icon={Sparkles} type="sm" />
              <div className="min-w-0 flex-1">
                <h2
                  id="ai-prompts-modal-title"
                  className="truncate text-base font-semibold leading-6 text-foreground"
                >
                  AI Prompts — {displayTitle}
                </h2>
                <p className="truncate text-xs leading-4 text-muted-foreground">
                  {AI_PROMPTS_MODAL_SUBTITLE}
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

            {/* Disclaimer banner — spec § 10.9, source-of-truth constant
            shared with the rendered markdown's `> Disclaimer:` line.
            Uses the shared `<Alert>` component so the visual treatment
            matches every other in-canvas notice (Financial Forecast
            disclaimer, Executive Blueprint advisory, etc.).
            //
            // No `border-b` here — the `<Alert>` already has its own
            // card shell which provides enough visual separation from
            // the body content below. Tightened to `pt-3 pb-2` so the
            // disclaimer sits close to the body's `p-4` motion.div
            // without a yawning gap; total visible separation between
            // the Alert card and the first body item is 8px + 16px =
            // 24px. */}
            <div className="px-4 pt-4">
              <Alert type="Idle">
                <span className="font-semibold text-alert">Disclaimer:</span>{' '}
                {AI_PROMPTS_DISCLAIMER}
              </Alert>
            </div>

            {/* Body — one of three state renderings. Wrapped in
                AnimatePresence so transitions between loading / success /
                error cross-fade instead of snapping. `key={state.status}`
                tells AnimatePresence to treat each state as a distinct
                child so the exit animation gets to play before the next
                state's enter animation runs.
                //
                // Layout contract: wrapper is `flex flex-col min-h-0` so
                // the motion.div can use `flex-1` to consume remaining
                // space, and the success-state CodeViewer flex-fills
                // further so its scroll area expands to the modal
                // bottom. The body wrapper no longer has
                // `overflow-y-auto` — CodeViewer's internal scroll area
                // handles overflow; loading / error / no-cache states
                // are short enough to fit. */}
            <div className="flex flex-1 min-h-0 flex-col">
              <AnimatePresence mode="wait">
                <motion.div
                  className="flex flex-1 min-h-0 flex-col p-4"
                  key={state.status}
                  variants={BODY_SWAP_VARIANTS}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  transition={instantTransition(SUBTLE_FADE, reduced)}
                >
                  {renderBody(state, filename)}
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : null;
}

function renderBody(state: AiPromptsModalState, filename: string) {
  switch (state.status) {
    case 'loading':
      return <LoadingBody />;
    case 'success':
      // CodeViewer flex-fills the modal body rather than using a fixed
      // viewport height — previously `viewerHeight="h-[60vh]"` left a
      // gap below the markdown on short viewports because the parent
      // body was a 600px modal. `flex-1 min-h-0` inside a flex column
      // (parent motion.div) consumes whatever space remains under the
      // header + disclaimer.
      return (
        <CodeViewer
          code={state.markdown}
          language="markdown"
          filename={filename}
          className="flex flex-1 min-h-0 flex-col"
          viewerHeight="flex-1 min-h-0"
        />
      );
    case 'no-cache-for-version':
      return <NoCacheForVersionBody onBackToCurrent={state.onBackToCurrent} />;
    case 'auth-required':
      return <AuthRequiredState action="generate AI prompts" />;
    case 'error':
      return <ErrorBody message={state.message} onRetry={state.onRetry} />;
  }
}

function LoadingBody() {
  // `h-full` (not `h-[60vh]`) so the loading state fills the modal body
  // regardless of viewport height. Matches the DB Schema + n8n modal
  // patterns. Border + bg-surface-container kept so the empty state
  // still reads as "something is here, just waiting" rather than the
  // raw card background.
  return (
    <div
      role="status"
      aria-label="Loading AI prompts"
      className="flex h-full flex-col items-center justify-center gap-3 rounded-[12px] border border-border bg-surface-container"
    >
      <Loader2 className="size-6 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden />
      <p className="text-sm text-muted-foreground">Building your AI prompts…</p>
    </div>
  );
}

function ErrorBody({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 rounded-[12px] border border-border bg-surface-container px-6 text-center">
      <AlertCircle className="size-6 text-destructive" aria-hidden />
      <p className="text-sm text-muted-foreground">{message}</p>
      <Button hierarchy="Secondary gray" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/**
 * Per-Version Caches (Phase 3) — friendly empty state for past
 * versions that never had AI Prompts generated when they were the
 * current version. Distinct from `ErrorBody` because this is an
 * EXPECTED outcome, not a failure: the user hasn't broken anything,
 * they just need to either promote this version to current OR go
 * back to current and read those prompts. The CTA snaps the canvas
 * back to current so they can decide which.
 */
function NoCacheForVersionBody({ onBackToCurrent }: { onBackToCurrent: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 rounded-[12px] border border-border bg-surface-container px-6 text-center">
      <Info className="size-6 text-muted-foreground" aria-hidden />
      <div className="flex max-w-[360px] flex-col gap-1">
        <p className="text-sm font-medium text-foreground">
          AI Prompts weren&apos;t generated for this version
        </p>
        <p className="text-sm text-muted-foreground">
          AI Prompts are cached per version. Switch back to the current
          version to view its prompts, or promote this version to make
          it current and generate fresh prompts.
        </p>
      </div>
      <Button hierarchy="Secondary gray" size="sm" onClick={onBackToCurrent}>
        Back to current version
      </Button>
    </div>
  );
}

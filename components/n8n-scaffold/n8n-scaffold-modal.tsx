'use client';

/**
 * N8nScaffoldModal — the modal that opens when the user clicks a primary node
 * with n8n in its dependencies.
 *
 * Why a SIBLING shell to `DatabaseSchemaModal` (instead of one shared component):
 *   Both modals share the same primitives (CodeViewer, fixed body height,
 *   focus trap, escape, backdrop) but the content is different enough that
 *   bending one to fit the other would regress both. The DB modal has a
 *   capability picker; this one has a drill-down anchor list. Keep them as
 *   independent siblings — change one without fearing the other.
 *
 * Layout (spec § 2 + § 7.5):
 *   ┌─────────────────────────────────────────────┐
 *   │ ⚡ n8n Scaffold: <primary label>      [×]   │  ← header
 *   ├─────────────────────────────────────────────┤
 *   │ ⓘ Base Scaffold Generated: ...              │  ← persistent banner
 *   ├─────────────────────────────────────────────┤
 *   │ [Parent] [Sub A] [Sub B] [+ Sub C]          │  ← scrollable tab strip
 *   ├─────────────────────────────────────────────┤
 *   │ workflow.json           [Copy] [Download]   │  ← CodeViewer header
 *   │   1  {                                       │
 *   │   2    "nodes": [...]                        │  ← fixed height, internal scroll
 *   │ ...                                          │
 *   ├─────────────────────────────────────────────┤
 *   │ Instructional markdown rendered here         │
 *   ├─────────────────────────────────────────────┤
 *   │ Sub-workflows (parent tab only):             │
 *   │   • Verify Stripe Signature   [Generate]    │  ← anchor list
 *   │   • Save Event to DB          [Open tab]    │
 *   └─────────────────────────────────────────────┘
 *
 * State model — `parent` and each entry in `subWorkflows` independently:
 *   { status: 'loading' } | { status: 'error', message, onRetry? } |
 *   { status: 'success', scaffold }
 *
 * The CALLER owns the data flow (one fetch per tab). The modal renders what
 * it's given and emits intents (`onGenerateSubWorkflow`, `onRetry*`,
 * `onSelectTab`). All side effects live upstream.
 */

import { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Info,
  Loader2,
  Sparkles,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import dynamic from 'next/dynamic';

import { cn } from '@/lib/utils';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FeaturedIcon } from '@/components/ui/featured-icon';
import {
  BACKDROP_VARIANTS,
  BODY_SWAP_VARIANTS,
  MODAL_CARD_VARIANTS,
  SUBTLE_FADE,
  SURFACE_SPRING,
  instantTransition,
} from '@/lib/motion/presets';

// Lazy-load CodeViewer — see database-schema-modal for the same rationale.
const CodeViewer = dynamic(
  () => import('@/components/ui/code-viewer').then((m) => m.CodeViewer),
  {
    ssr: false,
    loading: () => (
      <div className="h-full min-h-[200px] w-full animate-pulse rounded-[10px] bg-muted/60" />
    ),
  },
);
import type { N8nScaffoldEntry } from '@/lib/n8n-scaffold/schemas';
import {
  executeWorkflowAnchorsFromParent,
  type ExecuteWorkflowAnchor,
} from '@/lib/n8n-scaffold/client-types';

// ─────────────────────────────────────────────────────────────────────────────
// Props
// ─────────────────────────────────────────────────────────────────────────────

export type N8nTabStatus =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; scaffold: N8nScaffoldEntry }
  /**
   * Per-Version Caches (Phase 4) — past version had no n8n scaffold
   * generated for this primary node / sub-workflow. Rendered as a
   * friendly empty state with a "Back to current version" CTA.
   */
  | { status: 'no-cache-for-version'; onBackToCurrent?: () => void };

export interface N8nSubWorkflowState {
  /** Display name from the parent's Execute Workflow node — used as tab label. */
  name: string;
  /** Optional notes from the parent's Execute Workflow node. */
  notes?: string;
  state: N8nTabStatus;
}

export interface N8nScaffoldModalProps {
  open: boolean;
  onClose: () => void;
  /** Header subtitle — typically the primary node's `data.label`. */
  primaryNodeLabel: string;
  /** Parent coordinator state. */
  parent: N8nTabStatus;
  /** Retry handler when `parent.status === 'error'`. */
  onRetryParent: () => void;
  /**
   * Drill-down sub-workflows keyed by Execute Workflow node id. Only entries
   * the user has explicitly triggered (or that were already cached) appear
   * here. Empty record = no drill-down tabs yet.
   */
  subWorkflows: Record<string, N8nSubWorkflowState>;
  /** Triggered when user clicks "Generate" on a sub-workflow anchor. */
  onGenerateSubWorkflow: (executeWorkflowNodeId: string) => void;
  /** Triggered when user clicks "Retry" on a failed sub-workflow tab. */
  onRetrySubWorkflow: (executeWorkflowNodeId: string) => void;
  /** Currently-active tab key — 'parent' or an Execute Workflow node id. */
  activeKey: string;
  onSelectTab: (key: string) => void;
  /** Used to derive download filenames; defaults to "n8n_workflow". */
  filenamePrefix?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const PARENT_TAB_KEY = 'parent';
/** Max characters in a tab label before we truncate with ellipsis. */
const TAB_LABEL_MAX = 28;

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export function N8nScaffoldModal({
  open,
  onClose,
  primaryNodeLabel,
  parent,
  onRetryParent,
  subWorkflows,
  onGenerateSubWorkflow,
  onRetrySubWorkflow,
  activeKey,
  onSelectTab,
  filenamePrefix,
}: N8nScaffoldModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  useFocusTrap(cardRef, open);

  // Escape closes — same UX as the DB schema modal.
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  // Derive the Execute Workflow anchors from the parent's parsed JSON.
  // Only available when parent is successful — otherwise the drill-down
  // section in the parent body shows a placeholder.
  const anchors: ExecuteWorkflowAnchor[] = useMemo(() => {
    if (parent.status !== 'success') return [];
    return executeWorkflowAnchorsFromParent(parent.scaffold.n8n_json);
  }, [parent]);

  // Tab strip data: Parent + every sub-workflow the user has triggered.
  // Tab order matches the order anchors appear in the parent's nodes array,
  // which itself mirrors the AI's intended execution order. Stable + sensible.
  const tabs = useMemo(() => {
    const out: Array<{ key: string; label: string; status: N8nTabStatus }> = [
      { key: PARENT_TAB_KEY, label: 'Parent', status: parent },
    ];
    for (const anchor of anchors) {
      const sub = subWorkflows[anchor.id];
      if (!sub) continue; // not triggered yet — only shows in the anchor list
      out.push({
        key: anchor.id,
        label: truncateLabel(sub.name, TAB_LABEL_MAX),
        status: sub.state,
      });
    }
    return out;
  }, [parent, anchors, subWorkflows]);

  // Reduced-motion gate — collapses the spring + fade to instant for users
  // with `prefers-reduced-motion: reduce`.
  const reduced = useReducedMotion();

  const safePrefix = sanitizeFilenamePrefix(filenamePrefix ?? primaryNodeLabel);

  const modal = (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          aria-modal="true"
          role="dialog"
          // Reference BOTH the title ("n8n Scaffold") and the subtitle
          // (the primary node label) — screen readers announce the
          // combined string so the user knows WHICH primary node's
          // modal is open. Previously only the static title was named,
          // making two modals for two different primary nodes
          // indistinguishable to assistive tech.
          aria-labelledby="n8n-scaffold-modal-title n8n-scaffold-modal-subtitle"
        >
          {/* Backdrop — fades in/out via SUBTLE_FADE. */}
          <motion.div
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={onClose}
            variants={BACKDROP_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={instantTransition(SUBTLE_FADE, reduced)}
          />

          {/* Modal card — scale-in 0.96 → 1.0 with the surface spring. */}
          <motion.div
            ref={cardRef}
            className={cn(
              'relative z-10 flex w-full max-w-[860px] flex-col overflow-hidden rounded-[24px] bg-card',
              'shadow-[0px_20px_24px_-4px_rgba(10,13,18,0.1),0px_8px_8px_-4px_rgba(10,13,18,0.04)]',
              // Sizing — three constraints stacked:
              //   - `h-[600px]` is the comfortable desktop modal height,
              //     standardized with AiPromptsModal and DatabaseSchemaModal
              //     so all three feature modals feel like the same surface
              //   - `max-h-[calc(100vh-32px)]` clamps on short viewports (mobile)
              //   - the body inside is `flex-1 min-h-0` so it absorbs the result
              // This combo gives a STABLE frame across tab switches (header /
              // banner / tabs are all fixed; only the body flexes) AND ensures
              // the modal never spills off-screen on mobile.
              'h-[600px] max-h-[calc(100vh-32px)]',
            )}
            variants={MODAL_CARD_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={instantTransition(SURFACE_SPRING, reduced)}
          >
            {/* ── Header ──────────────────────────────────────────────────────
            Shared `FeaturedIcon` (md, 48px) — matches the text-blueprint
            section header at ResultTabs.tsx and the other feature modals
            (AiPromptsModal, DatabaseSchemaModal). */}
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <FeaturedIcon icon={Zap} type="sm" />
                <div className="min-w-0">
                  <h2
                    id="n8n-scaffold-modal-title"
                    className="truncate text-base font-semibold text-foreground"
                  >
                    n8n Scaffold
                  </h2>
                  <p
                    id="n8n-scaffold-modal-subtitle"
                    className="truncate text-xs text-emphasis-muted"
                  >
                    {primaryNodeLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex size-8 shrink-0 items-center justify-center rounded-[8px] text-emphasis-muted transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* ── Tab strip (horizontally scrollable) ───────────────────────── */}
            {tabs.length > 1 && (
              <div className="border-b border-border px-3 py-2">
                <div
                  role="tablist"
                  aria-label="n8n workflow tabs"
                  className="flex items-center gap-1 overflow-x-auto scrollbar-thin"
                >
                  {tabs.map((t) => (
                    <TabButton
                      key={t.key}
                      label={t.label}
                      active={t.key === activeKey}
                      status={t.status}
                      onClick={() => onSelectTab(t.key)}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* ── Body — flex-1 absorbs the modal's remaining height so the
              frame stays steady when tabs change, AND lets the modal shrink
              on mobile viewports. `min-h-0` is required for `flex-1` to
              actually be allowed to shrink below content size.

              Wrapped in AnimatePresence so the body transitions smoothly
              on TWO triggers: (a) the user switches tabs, (b) the active
              tab's underlying state changes (loading → success → error).
              Compound key captures both. */}
            {/* Padding lives on the motion.div (NOT the scroll container) so
            bottom padding stays visible when content scrolls — Chrome
            quirk workaround.

            `min-h-full` (NOT `h-full`): when content is short
            (LoadingBody / ErrorBody) the motion.div fills the parent so
            those bodies can vertical-center via their own `h-full`. When
            content is tall (SuccessBody with SubWorkflowAnchorList) the
            motion.div GROWS with content + padding instead of being
            clamped to parent height — so the bottom padding sits BELOW
            the last item rather than getting pushed out of the visible
            scroll area. */}
            <div className="flex-1 min-h-0 overflow-y-auto">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${activeKey}::${activeKey === PARENT_TAB_KEY
                      ? parent.status
                      : subWorkflows[activeKey]?.state.status ?? 'missing'
                    }`}
                  variants={BODY_SWAP_VARIANTS}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  transition={instantTransition(SUBTLE_FADE, reduced)}
                  className="flex min-h-full flex-col p-5"
                >
                  <TabBody
                    activeKey={activeKey}
                    parent={parent}
                    anchors={anchors}
                    subWorkflows={subWorkflows}
                    onRetryParent={onRetryParent}
                    onRetrySubWorkflow={onRetrySubWorkflow}
                    onGenerateSubWorkflow={onGenerateSubWorkflow}
                    onSelectTab={onSelectTab}
                    filenamePrefix={safePrefix}
                  />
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

// ─────────────────────────────────────────────────────────────────────────────
// Tab button — visual status dot mirrors the per-tab fetch state
// ─────────────────────────────────────────────────────────────────────────────

function TabButton({
  label,
  active,
  status,
  onClick,
}: {
  label: string;
  active: boolean;
  status: N8nTabStatus;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? 'bg-secondary text-foreground'
          : 'text-emphasis-muted hover:bg-secondary/60 hover:text-foreground',
      )}
    >
      <TabStatusDot status={status} />
      <span>{label}</span>
    </button>
  );
}

function TabStatusDot({ status }: { status: N8nTabStatus }) {
  if (status.status === 'loading') {
    return <Loader2 className="size-3.5 animate-spin text-emphasis-muted" aria-hidden />;
  }
  if (status.status === 'error') {
    return <AlertCircle className="size-3.5 text-destructive" aria-hidden />;
  }
  // `no-cache-for-version` is NOT a success — the tab has no scaffold to
  // show, only a "Back to current version" CTA. Showing a Check next to
  // its label (the pre-fix behavior) misled users into thinking the tab
  // held data. The muted Info icon flags "this tab is empty by design"
  // without using the destructive red AlertCircle reserved for fetch
  // failures.
  if (status.status === 'no-cache-for-version') {
    return <Info className="size-3.5 text-emphasis-muted" aria-hidden />;
  }
  return <Check className="size-3.5 text-emphasis-muted" aria-hidden />;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab body — handles loading / error / success for both parent + sub-workflow
// ─────────────────────────────────────────────────────────────────────────────

interface TabBodyProps {
  activeKey: string;
  parent: N8nTabStatus;
  anchors: ExecuteWorkflowAnchor[];
  subWorkflows: Record<string, N8nSubWorkflowState>;
  onRetryParent: () => void;
  onRetrySubWorkflow: (id: string) => void;
  onGenerateSubWorkflow: (id: string) => void;
  onSelectTab: (key: string) => void;
  filenamePrefix: string;
}

function TabBody({
  activeKey,
  parent,
  anchors,
  subWorkflows,
  onRetryParent,
  onRetrySubWorkflow,
  onGenerateSubWorkflow,
  onSelectTab,
  filenamePrefix,
}: TabBodyProps) {
  // ── Parent tab ────────────────────────────────────────────────────────
  if (activeKey === PARENT_TAB_KEY) {
    if (parent.status === 'loading') return <LoadingBody />;
    if (parent.status === 'error') {
      return <ErrorBody message={parent.message} onRetry={onRetryParent} />;
    }
    if (parent.status === 'no-cache-for-version') {
      return <NoCacheForVersionBody onBackToCurrent={parent.onBackToCurrent} />;
    }
    return (
      <SuccessBody
        scaffold={parent.scaffold}
        filename={`${filenamePrefix}__parent.json`}
        renderAfter={
          anchors.length > 0 ? (
            <SubWorkflowAnchorList
              anchors={anchors}
              subWorkflows={subWorkflows}
              onGenerateSubWorkflow={onGenerateSubWorkflow}
              onRetrySubWorkflow={onRetrySubWorkflow}
              onSelectTab={onSelectTab}
            />
          ) : null
        }
      />
    );
  }

  // ── Sub-workflow tab ──────────────────────────────────────────────────
  const sub = subWorkflows[activeKey];
  if (!sub) {
    // Edge case: the active tab key isn't in the map (shouldn't happen
    // because the parent component only sets active to a key that exists,
    // but guard anyway).
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-emphasis-muted">
        Sub-workflow not found. Switch back to the Parent tab.
      </div>
    );
  }

  if (sub.state.status === 'loading') return <LoadingBody />;
  if (sub.state.status === 'error') {
    return (
      <ErrorBody
        message={sub.state.message}
        onRetry={() => onRetrySubWorkflow(activeKey)}
      />
    );
  }
  if (sub.state.status === 'no-cache-for-version') {
    return <NoCacheForVersionBody onBackToCurrent={sub.state.onBackToCurrent} />;
  }
  return (
    <SuccessBody
      scaffold={sub.state.scaffold}
      filename={`${filenamePrefix}__${slugify(sub.name)}.json`}
    />
  );
}

/**
 * Per-Version Caches (Phase 4) — friendly empty state for past
 * versions that never had an n8n scaffold generated for this primary
 * node / sub-workflow when the version was current. The CTA snaps the
 * canvas back to current via the parent's callback (close panel +
 * clear previewVersionId).
 */
function NoCacheForVersionBody({ onBackToCurrent }: { onBackToCurrent?: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <p className="text-sm font-medium leading-5 text-foreground">
        n8n scaffold wasn&rsquo;t generated for this version
      </p>
      <p className="max-w-[360px] text-sm leading-5 text-emphasis-muted">
        n8n scaffolds are cached per version. Switch back to the current
        version to view its scaffold, or promote this version to make
        it current.
      </p>
      {onBackToCurrent && (
        <Button hierarchy="Secondary gray" size="sm" onClick={onBackToCurrent}>
          Back to current version
        </Button>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tab body states
// ─────────────────────────────────────────────────────────────────────────────

function LoadingBody() {
  // Centered spinner + copy only — skeleton bars dropped to match the
  // DB Schema + AI Prompts modals. Pretending content is "almost
  // there" reads as broken when the real wait is 30-90s on reasoning
  // models; the spinner alone is honest.
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <Loader2 className="size-8 animate-spin text-emphasis-muted" />
      <div>
        <p className="text-sm font-medium text-foreground">Architecting your n8n workflow…</p>
        <p className="mt-1 text-xs text-emphasis-muted">
          Translating this step into a deployable scaffold.
        </p>
      </div>
    </div>
  );
}

function ErrorBody({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <div className="flex size-10 items-center justify-center rounded-full bg-destructive/10">
        <AlertCircle className="size-5 text-destructive" />
      </div>
      <div>
        <p className="text-sm font-medium text-foreground">Couldn&apos;t generate the scaffold</p>
        <p className="mt-1 max-w-sm text-xs text-emphasis-muted">{message}</p>
      </div>
      <Button hierarchy="Primary" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function SuccessBody({
  scaffold,
  filename,
  renderAfter,
}: {
  scaffold: N8nScaffoldEntry;
  filename: string;
  renderAfter?: React.ReactNode;
}) {
  // Pretty-print the n8n workflow for the code viewer. The cache stores the
  // PARSED object (validated + normalized), so we re-stringify with indent.
  const code = useMemo(
    () => JSON.stringify(scaffold.n8n_json, null, 2),
    [scaffold.n8n_json],
  );

  return (
    <div className="flex flex-col gap-4">
      {/* "Base Scaffold Generated" notice — sits directly above the JSON
          snippet so the user reads the guidance ("Import this JSON…")
          right where the payload it references appears. Uses the shared
          <Alert> component so the treatment matches AI Prompts modal +
          Financial Forecast disclaimer + Executive Blueprint advisory. */}
      <Alert type="Idle">
        <span className="font-semibold text-alert">Base Scaffold Generated.</span>{' '}
        Import into n8n, connect accounts, map fields.
      </Alert>
      <CodeViewer code={code} language="json" filename={filename} />
      {scaffold.instructional_markdown.trim().length > 0 && (
        <InstructionalMarkdown markdown={scaffold.instructional_markdown} />
      )}
      {renderAfter}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-workflow anchor list (parent tab only)
// ─────────────────────────────────────────────────────────────────────────────

function SubWorkflowAnchorList({
  anchors,
  subWorkflows,
  onGenerateSubWorkflow,
  onRetrySubWorkflow,
  onSelectTab,
}: {
  anchors: ExecuteWorkflowAnchor[];
  subWorkflows: Record<string, N8nSubWorkflowState>;
  onGenerateSubWorkflow: (id: string) => void;
  onRetrySubWorkflow: (id: string) => void;
  onSelectTab: (key: string) => void;
}) {
  return (
    <section className="rounded-[16px] border border-border bg-surface-container p-4">
      <div className="flex items-center gap-2 pb-2">
        <Sparkles className="size-4 text-emphasis-muted" />
        <h3 className="text-sm font-semibold text-foreground">Sub-workflows</h3>
      </div>
      <p className="pb-3 text-xs text-emphasis-muted">
        This parent uses Execute Workflow nodes as placeholders. Generate each
        sub-workflow on demand — only what you need.
      </p>
      <ul className="flex flex-col gap-2">
        {anchors.map((a) => (
          <AnchorRow
            key={a.id}
            anchor={a}
            state={subWorkflows[a.id]?.state}
            onGenerate={() => onGenerateSubWorkflow(a.id)}
            onRetry={() => onRetrySubWorkflow(a.id)}
            onOpenTab={() => onSelectTab(a.id)}
          />
        ))}
      </ul>
    </section>
  );
}

function AnchorRow({
  anchor,
  state,
  onGenerate,
  onRetry,
  onOpenTab,
}: {
  anchor: ExecuteWorkflowAnchor;
  state: N8nTabStatus | undefined;
  onGenerate: () => void;
  onRetry: () => void;
  onOpenTab: () => void;
}) {
  return (
    <li className="flex items-center gap-3 rounded-[12px] border border-border bg-card p-3">
      {/* Sub-workflow leading icon — use the shared FeaturedIcon primitive
          (xs size) so the tile matches the rest of the design system
          (radial background + inner drop-shadow card). Replaces a
          bespoke muted-square div. */}
      <FeaturedIcon icon={Workflow} type="xs" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{anchor.name}</p>
        {anchor.notes && (
          <p className="truncate text-xs text-emphasis-muted">{anchor.notes}</p>
        )}
      </div>
      <div className="shrink-0">
        {!state && (
          <Button hierarchy="Secondary gray" size="sm" onClick={onGenerate}>
            Generate
          </Button>
        )}
        {state?.status === 'loading' && (
          <div className="flex items-center gap-1.5 px-2 py-1 text-xs text-emphasis-muted">
            <Loader2 className="size-3.5 animate-spin" />
            <span>Generating…</span>
          </div>
        )}
        {state?.status === 'error' && (
          <Button hierarchy="Secondary gray" size="sm" onClick={onRetry}>
            Retry
          </Button>
        )}
        {state?.status === 'success' && (
          <Button hierarchy="Secondary gray" size="sm" onClick={onOpenTab}>
            <ExternalLink className="size-3.5" />
            Open tab
          </Button>
        )}
      </div>
    </li>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Markdown — `react-markdown` + `remark-gfm`, styled to match the modal body
// ─────────────────────────────────────────────────────────────────────────────

function InstructionalMarkdown({ markdown }: { markdown: string }) {
  return (
    <div
      className={cn(
        'rounded-[12px] border border-border bg-surface-container px-4 py-3 text-sm text-foreground',
        // Tailwind typography-ish styling without the plugin. Keeps the
        // markdown legible without dragging in an extra dep.
        '[&_p]:my-2 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0',
        '[&_h1]:text-base [&_h1]:font-semibold [&_h1]:mt-4 [&_h1]:mb-2',
        '[&_h2]:text-sm [&_h2]:font-semibold [&_h2]:mt-3 [&_h2]:mb-2',
        '[&_h3]:text-sm [&_h3]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1',
        '[&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5',
        '[&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5',
        '[&_li]:my-0.5',
        '[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-xs [&_code]:font-mono',
        '[&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-2',
        '[&_strong]:font-semibold [&_strong]:text-foreground',
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // Open every link in a new tab. The LLM-emitted instructions
          // often include links to docs (n8n, Stripe, OpenAI) and to
          // tool dashboards. Without this override, clicking one of
          // those links navigates THIS tab away — closing the modal,
          // losing the generated workflow JSON, and dropping the user
          // out of their work context. `rel="noopener noreferrer"`
          // closes the reverse-tab-nab + referrer-leak vector.
          a: ({ href, children, ...rest }) => (
            <a
              {...rest}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {children}
            </a>
          ),
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function truncateLabel(label: string, max: number): string {
  if (label.length <= max) return label;
  return `${label.slice(0, max - 1)}…`;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || 'sub_workflow';
}

function sanitizeFilenamePrefix(prefix: string): string {
  return slugify(prefix) || 'n8n_workflow';
}

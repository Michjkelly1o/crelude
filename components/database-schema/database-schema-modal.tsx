'use client';

/**
 * DatabaseSchemaModal — the modal that opens when the user clicks the
 * "Project Database Schema" canvas node.
 *
 * Why a SIBLING shell (instead of widening `ModalShell`):
 *   `ModalShell` is purpose-built for the confirm/cancel pattern — featured
 *   icon, title + description, 400px max width, primary/destructive variants.
 *   This modal has none of those: it's a wide content viewer with dynamic
 *   tabs and a single close affordance. Bending ModalShell to fit would risk
 *   regressing the four shipped variants (delete, rename, sign-out, profile).
 *   We share the *primitives* — `useFocusTrap`, portal, escape-key, backdrop —
 *   but keep the visual chrome separate. (Spec § 8.4 explicitly green-lights
 *   this branch.)
 *
 * State machine (per spec § 8.4):
 *   idle    — invisible (open=false)
 *   loading — skeleton + "Architecting Database…"
 *   error   — friendly message + Retry button (re-fires the same fetch)
 *   success — tabs derived from `schema.capability`
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, ChevronDown, Database, Loader2, X } from 'lucide-react';

import dynamic from 'next/dynamic';

import { cn } from '@/lib/utils';
import {
  BACKDROP_VARIANTS,
  BODY_SWAP_VARIANTS,
  MODAL_CARD_VARIANTS,
  SUBTLE_FADE,
  SURFACE_SPRING,
  instantTransition,
} from '@/lib/motion/presets';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';
import { Tabs, TabsList, TabsTab } from '@/components/ui/tabs';
import { FeaturedIcon } from '@/components/ui/featured-icon';
import type { CodeViewerLanguage } from '@/components/ui/code-viewer';
import { Button } from '@/components/ui/button';
import { AuthRequiredState } from '@/components/ui/auth-required-state';

// Lazy-load CodeViewer — react-syntax-highlighter + its language tokenizers
// add ~80KB to the first-load JS, but they're only needed once this modal
// opens. `ssr: false` skips SSR since the modal is purely interactive.
const CodeViewer = dynamic(
  () => import('@/components/ui/code-viewer').then((m) => m.CodeViewer),
  {
    ssr: false,
    loading: () => (
      <div className="h-full min-h-[200px] w-full animate-pulse rounded-[10px] bg-muted/60" />
    ),
  },
);
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import type { DatabaseSchemaResponse } from '@/lib/database-schema/schemas';

export type DatabaseSchemaModalStatus =
  | 'loading'
  | 'error'
  /** Viewer isn't signed in (route 401'd) — renders a sign-in prompt. */
  | 'auth-required'
  | 'success'
  /**
   * Per-Version Caches (Phase 4) — past version had no DB schema
   * generated. Rendered as a friendly empty state with a "Back to
   * current version" CTA.
   */
  | 'no-cache-for-version';

/**
 * Each entry represents one schema-capable tool in the canonical stack. The
 * modal renders a picker dropdown only when this list has length >= 2 — single-
 * DB blueprints hide the picker entirely and look identical to before.
 */
export interface DatabaseSchemaModalToolOption {
  toolId: string;
  toolDisplayName: string;
}

export interface DatabaseSchemaModalProps {
  open: boolean;
  onClose: () => void;
  status: DatabaseSchemaModalStatus;
  /** Required when status === 'success'. */
  schema?: DatabaseSchemaResponse | null;
  /** Required when status === 'error'. */
  errorMessage?: string | null;
  /** Wires the Retry button when status === 'error'. */
  onRetry?: () => void;
  /**
   * Per-Version Caches (Phase 4) — wires the "Back to current version"
   * CTA when status === 'no-cache-for-version' (past version had no
   * DB schema generated when it was current).
   */
  onBackToCurrent?: () => void;
  /** Blueprint title for the download filename prefix; defaults to "schema". */
  filenamePrefix?: string;
  /**
   * Optional multi-DB picker config. Pass when the blueprint's stack has 2+
   * schema-capable tools. Single-DB blueprints can omit this entirely OR pass
   * a single-element array — both paths hide the picker.
   */
  tools?: DatabaseSchemaModalToolOption[];
  /** Required when `tools` has 2+ entries. */
  selectedToolId?: string;
  /** Required when `tools` has 2+ entries. Called when the user picks a different DB. */
  onSelectTool?: (toolId: string) => void;
}

interface TabSpec {
  value: string;
  label: string;
  code: string;
  language: CodeViewerLanguage;
  /** Extension used in the download filename. */
  ext: string;
}

/**
 * Derives the two-tab layout for a given response. Order matters: the first
 * tab is the "primary" representation (raw SQL / native rules / proprietary
 * DSL), the second is the supplementary one (Prisma / JSON example).
 */
function tabsForSchema(schema: DatabaseSchemaResponse): TabSpec[] {
  switch (schema.capability) {
    case 'schema-sql':
      return [
        { value: 'sql', label: 'SQL', code: schema.sql, language: 'sql', ext: 'sql' },
        { value: 'prisma', label: 'Prisma', code: schema.prisma, language: 'prisma', ext: 'prisma' },
      ];
    case 'schema-nosql':
      return [
        { value: 'rules', label: 'Rules', code: schema.rules, language: 'typescript', ext: 'ts' },
        { value: 'json', label: 'JSON Structure', code: schema.json_structure, language: 'json', ext: 'json' },
      ];
    case 'schema-custom':
      return [
        { value: 'proprietary', label: 'Schema', code: schema.proprietary, language: 'sql', ext: 'txt' },
        { value: 'json', label: 'JSON Structure', code: schema.json_structure, language: 'json', ext: 'json' },
      ];
  }
}

export function DatabaseSchemaModal({
  open,
  onClose,
  status,
  schema,
  errorMessage,
  onRetry,
  onBackToCurrent,
  filenamePrefix = 'schema',
  tools,
  selectedToolId,
  onSelectTool,
}: DatabaseSchemaModalProps) {
  const showPicker = (tools?.length ?? 0) > 1;
  const activeTool = tools?.find((t) => t.toolId === selectedToolId) ?? tools?.[0];
  const cardRef = useRef<HTMLDivElement>(null);
  useFocusTrap(cardRef, open);

  // Escape closes (modal-shell parity).
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  const tabs: TabSpec[] = useMemo(() => {
    if (status !== 'success' || !schema) return [];
    return tabsForSchema(schema);
  }, [status, schema]);

  // Derive the active tab instead of syncing via effect: if the user-selected
  // value isn't present in the current `tabs` (because `schema.capability`
  // changed under us), fall back to the first tab. No setState-in-effect.
  const [selectedTab, setSelectedTab] = useState<string | null>(null);

  // Reduced-motion gate — collapses the spring + fade transitions to a
  // zero-duration tween for users with `prefers-reduced-motion: reduce`.
  const reduced = useReducedMotion();

  const activeTabSpec = tabs.find((t) => t.value === selectedTab) ?? tabs[0];
  const activeValue = activeTabSpec?.value ?? '';

  const modal = (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          aria-modal="true"
          role="dialog"
          aria-labelledby="database-schema-modal-title"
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

          {/* Modal card — scale-in 0.96 → 1.0 with the surface spring.
              `h-[600px]` is a FIXED height so loading / success / error
              / "no cache for version" states all live inside a
              constant-size container. Without this the modal jumped
              between each state transition (loading skeleton is short,
              success CodeViewer is tall) — same UX fix as AiPromptsModal
              and N8nScaffoldModal. `max-h-[calc(100vh-32px)]` still
              caps it on short viewports. Standardized across all three
              feature modals. */}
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
            {/* Header */}
            {/* Header — shared `FeaturedIcon` (md, 48px) so this modal's
            affordance matches the text-blueprint section icon at
            ResultTabs.tsx and the other feature modals (AiPromptsModal,
            N8nScaffoldModal). */}
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <FeaturedIcon icon={Database} type="sm" />
                <div className="min-w-0">
                  <h2
                    id="database-schema-modal-title"
                    className="truncate text-base font-semibold text-foreground"
                  >
                    Project Database Schema
                  </h2>
                  <p className="truncate text-xs text-emphasis-muted">
                    Generated from your workflow. Copy or download to use in your app.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {/* Multi-DB picker — visible only when 2+ schema-capable tools.
                Sits beside the close button so it's discoverable but doesn't
                steal vertical space (the body height is fixed anyway). */}
                {showPicker && activeTool && onSelectTool && tools && (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={(props) => (
                        <button
                          type="button"
                          {...props}
                          className="flex items-center gap-1.5 rounded-[8px] border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={`Schema for ${activeTool.toolDisplayName}. Click to switch.`}
                        >
                          <span className="text-emphasis-muted">Schema for:</span>
                          <span>{activeTool.toolDisplayName}</span>
                          <ChevronDown className="size-3.5 text-emphasis-muted" />
                        </button>
                      )}
                    />
                    <DropdownMenuContent align="end" sideOffset={4}>
                      {tools.map((t) => (
                        <DropdownMenuItem
                          key={t.toolId}
                          onClick={() => onSelectTool(t.toolId)}
                          // Highlight the currently active tool so the user can
                          // tell at a glance which one they're viewing.
                          className={cn(
                            'min-w-[180px]',
                            t.toolId === activeTool.toolId && 'font-semibold',
                          )}
                        >
                          {t.toolDisplayName}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="flex size-8 shrink-0 items-center justify-center rounded-[8px] text-emphasis-muted transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            {/* Body — loading / error / success. Wrapped in AnimatePresence
            so the state-machine transition reads as a graceful cross-fade
            instead of a snap.
            //
            // Layout contract: every state's root container fills the
            // body height. The wrapper is `flex flex-col` + `min-h-0`
            // so the motion.div can use `flex-1` to consume remaining
            // space; inside SUCCESS, the CodeViewer flex-fills further
            // so the SQL/Prisma scroll area expands to the modal
            // bottom (no awkward black gap below the code). Loading /
            // error / no-cache states center their content using
            // `h-full flex items-center justify-center`.
            //
            // Body wrapper no longer has `overflow-auto` — CodeViewer
            // manages its own scroll, and the error / loading states
            // are short enough that they don't overflow 600px. */}
            <div className="flex flex-1 min-h-0 flex-col">
              <AnimatePresence mode="wait">
                <motion.div
                  className="flex flex-1 min-h-0 flex-col p-5"
                  key={status}
                  variants={BODY_SWAP_VARIANTS}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  transition={instantTransition(SUBTLE_FADE, reduced)}
                >
                  {status === 'loading' && <LoadingState />}
                  {status === 'auth-required' && (
                    <AuthRequiredState action="generate the database schema" />
                  )}
                  {status === 'error' && (
                    <ErrorState message={errorMessage ?? 'Failed to generate schema.'} onRetry={onRetry} />
                  )}
                  {status === 'no-cache-for-version' && (
                    <NoCacheForVersionState onBackToCurrent={onBackToCurrent} />
                  )}
                  {status === 'success' && activeTabSpec && (
                    <div className="flex flex-1 min-h-0 flex-col gap-4">
                      <Tabs value={activeValue} onValueChange={(v) => setSelectedTab(v as string)}>
                        <TabsList className="w-full">
                          {tabs.map((t) => (
                            <TabsTab key={t.value} value={t.value}>
                              {t.label}
                            </TabsTab>
                          ))}
                        </TabsList>
                      </Tabs>
                      <CodeViewer
                        code={activeTabSpec.code}
                        language={activeTabSpec.language}
                        filename={`${filenamePrefix}.${activeTabSpec.ext}`}
                        className="flex flex-1 min-h-0 flex-col"
                        viewerHeight="flex-1 min-h-0"
                      />
                    </div>
                  )}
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

function LoadingState() {
  // Centered spinner + copy only. Skeleton bars were removed for
  // consistency with the n8n + AI Prompts modals: a fake "almost
  // ready" affordance reads as broken when the real wait is ~30-90s
  // on reasoning models — the spinner alone is honest. `h-full`
  // pairs with the body wrapper's flex-column so the loading state
  // fills the entire modal body instead of clustering at the top.
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
      <Loader2 className="size-8 animate-spin text-emphasis-muted" />
      <div>
        <p className="text-sm font-medium text-foreground">Architecting Database…</p>
        <p className="mt-1 text-xs text-emphasis-muted">
          Translating your workflow into a production-ready schema.
        </p>
      </div>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
      <div className="flex size-10 items-center justify-center rounded-full bg-destructive/10">
        <AlertCircle className="size-5 text-destructive" />
      </div>
      <div>
        <p className="text-sm font-medium text-foreground">Couldn&apos;t generate the schema</p>
        <p className="mt-1 max-w-sm text-xs text-emphasis-muted">{message}</p>
      </div>
      {onRetry && (
        <Button hierarchy="Primary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/**
 * Per-Version Caches (Phase 4) — friendly empty state for past
 * versions that never had Database Schema generated when they were
 * the current version. Distinct from the error state (this is an
 * EXPECTED outcome, not a failure). CTA snaps the canvas back to
 * current so the user can either view current's schema or promote
 * this version to make it current and generate fresh schema.
 */
function NoCacheForVersionState({ onBackToCurrent }: { onBackToCurrent?: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
      <div>
        <p className="text-sm font-medium text-foreground">
          Database schema wasn&apos;t generated for this version
        </p>
        <p className="mt-1 max-w-sm text-xs text-emphasis-muted">
          Database schemas are cached per version. Switch back to the
          current version to view its schema, or promote this version
          to make it current.
        </p>
      </div>
      {onBackToCurrent && (
        <Button hierarchy="Secondary gray" size="sm" onClick={onBackToCurrent}>
          Back to current version
        </Button>
      )}
    </div>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Tabs, TabsList, TabsTab } from '@/components/ui/tabs';
import { FileText, GitBranch, Menu } from 'lucide-react';
import dynamic from 'next/dynamic';
import { TextBlueprint } from '@/components/TextBlueprint';
import { MobileWorkflowSummary } from '@/components/MobileWorkflowSummary';
import { ExportActions } from '@/components/ExportActions';
import { AiPromptsModal, type AiPromptsModalState } from '@/components/ai-prompts/AiPromptsModal';
import { useAiPromptsCache } from '@/components/ai-prompts/use-ai-prompts-cache';
import { FeaturedIcon } from '@/components/ui/featured-icon';
import { DeleteBlueprintModal } from '@/components/ui/delete-blueprint-modal';
import { RenameBlueprintModal } from '@/components/ui/rename-blueprint-modal';
import { ShareBlueprintModal } from '@/components/ui/share-blueprint-modal';
import { VersionHistoryPanel } from '@/components/versions/VersionHistoryPanel';
import { useVersionPreview } from '@/lib/hooks/useVersionPreview';
import { cn, formatRelativeTime } from '@/lib/utils';
import { buttonVariants, buttonInnerVariants } from '@/components/ui/button';
import { DynamicIslandTOC } from '@/components/ui/dynamic-island-toc';
import type { Blueprint } from '@/lib/types';
import { resolveAllSchemaCapabilities } from '@/lib/catalog/database-schema-capabilities';
import type { DatabaseSchemaResponse } from '@/lib/database-schema/schemas';
import type { N8nPrimaryEntry } from '@/lib/n8n-scaffold/schemas';
import type { AiPromptPackCache } from '@/lib/ai-prompt-pack/schemas';
import type { CachedAlternative } from '@/lib/architecture-decisions/schemas';

/**
 * `useSyncExternalStore` adapters for the lg-breakpoint media query.
 * Pulled out of the component so the subscribe + snapshot functions have
 * stable identities — the hook would otherwise re-subscribe every render.
 */
const MOBILE_MQ = '(max-width: 1023px)';
function subscribeMobileMq(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia(MOBILE_MQ);
  mq.addEventListener('change', onStoreChange);
  return () => mq.removeEventListener('change', onStoreChange);
}
function getMobileMqSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(MOBILE_MQ).matches;
}

// Dynamically import WorkflowDiagram to avoid SSR issues with React Flow
const WorkflowDiagram = dynamic(
  () => import('@/components/WorkflowDiagram').then((m) => m.WorkflowDiagram),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center h-64 text-sm text-muted-foreground">
        Loading diagram…
      </div>
    ),
  }
);

interface ResultTabsProps {
  blueprint: Blueprint;
  onEditRegenerate: () => void;
  onStar: (id: string, isStarred: boolean) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  /** Mobile-only: called when hamburger menu is tapped */
  onOpenMobileMenu?: () => void;
  /** Hide TOC island when mobile sidebar drawer is open */
  isMobileMenuOpen?: boolean;
  /**
   * Read-only template viewer mode. Suppresses Edit & Regenerate, Pin, Rename,
   * Delete; when `saveTemplate` is also set, a Save / Saved button takes the
   * Edit & Regenerate slot.
   */
  readOnly?: boolean;
  saveTemplate?: {
    isSaved: boolean;
    onToggle: () => void;
  };
  /**
   * Read-only "Duplicate this blueprint" action (audit 2026-07-01).
   * Passed through to ExportActions where it renders a primary button
   * in the same header slot Save Template would occupy. Mutually
   * exclusive with saveTemplate in practice — used by the public
   * /shared/[slug] view.
   */
  duplicateAction?: {
    onDuplicate: () => void;
    isDuplicating?: boolean;
  };
  /**
   * Hand-authored database schemas for templates, keyed by `toolId`. When
   * provided, the canvas's "Project Database Schema" node opens these schemas
   * directly — no Supabase row or OpenAI call required. Multi-DB templates can
   * provide several entries; single-DB templates provide one. Ignored for
   * non-template blueprints (those go through `/api/database-schema`).
   */
  inlineDatabaseSchemas?: Record<string, DatabaseSchemaResponse>;
  /**
   * Hand-authored n8n scaffolds for templates, keyed by primary node id.
   * When provided AND non-empty, the canvas's n8n trigger on primary nodes
   * opens the modal synchronously with the inline data — no Supabase row,
   * no OpenAI call. Mirrors `inlineDatabaseSchemas` for templates.
   */
  inlineN8nScaffolds?: Record<string, N8nPrimaryEntry>;
  /**
   * Hand-authored AI Prompts pack for templates — same on-disk shape
   * the L2 cache stores for generated blueprints. When provided, the
   * AI Prompts button is shown for the template and the modal opens
   * instantly using the pre-frozen pack (no /api/ai-prompts call).
   * Templates without this field keep the AI Prompts button hidden,
   * matching the pre-Phase-3 behavior.
   */
  inlineAiPromptPack?: AiPromptPackCache;
  /**
   * Hand-authored Alternative-tools (ADR) entries for templates,
   * keyed by `tool_id` (the incumbent in `canonical_stack`). Same
   * `CachedAlternative` shape the live L2 cache stores. When provided
   * AND non-empty, the "Why this, not that?" side panel is enabled
   * for the template and clicks resolve instantly from the inline
   * data (no /api/architecture-decisions call). Templates without
   * this field keep the panel suppressed, matching prior behavior.
   */
  inlineArchDecisions?: Record<string, CachedAlternative[]>;
  /**
   * Called after a version is promoted (Use this version). The parent should
   * refetch the blueprint so the top-level snapshot updates. Templates omit
   * this — they have no version archive.
   */
  onVersionPromoted?: () => void;
  /**
   * Called after the owner toggles public-share on/off via the
   * ShareBlueprintModal (audit hardening H-1). Parent should refresh
   * `useBlueprints` so the module-level cache reflects the new
   * `is_public` + `share_slug` values — otherwise the /shared-
   * blueprints dashboard won't show a newly-shared blueprint (or will
   * keep showing a just-revoked one) until a full page reload.
   *
   * Optional so templates + shared-view can omit — they don't render
   * the share modal in the first place (`!readOnly` gate).
   */
  onSharedStateChanged?: () => void;
}

export function ResultTabs({
  blueprint,
  onEditRegenerate,
  onStar,
  onRename,
  onDelete,
  onOpenMobileMenu,
  isMobileMenuOpen = false,
  readOnly = false,
  saveTemplate,
  duplicateAction,
  inlineDatabaseSchemas,
  inlineN8nScaffolds,
  inlineAiPromptPack,
  inlineArchDecisions,
  onVersionPromoted,
  onSharedStateChanged,
}: ResultTabsProps) {
  // Driven by the display blueprint so a preview version with an empty
  // graph correctly hides the workflow tab. The parent's `blueprint` may
  // still have a graph — we render what's CURRENTLY on screen.

  // Resolve the database-schema feature props for WorkflowDiagram. Two paths:
  //
  //   1. INLINE (templates) — caller passes `inlineDatabaseSchemas` (keyed by
  //      tool id). Schemas are hand-authored in code; we resolve all schema-
  //      capable tools from canonical_stack and open the modal synchronously
  //      with the inline values. No Supabase, no OpenAI.
  //
  //   2. API (generated blueprints) — capabilities come from canonical_stack +
  //      requires_database flag; clicking the node POSTs to
  //      `/api/database-schema` (read-through L2 cache, multi-DB aware).
  //
  // Both paths pass the FULL list of schema-capable tools to WorkflowDiagram
  // so the modal renders a picker when there are 2+. Single-DB stacks pass a
  // one-element list and the picker stays hidden.
  const isTemplateBlueprint = blueprint.id.startsWith('template:');

  /** Base UI unmounts inactive tab panels by default — diagram DOM must be mounted before PNG capture. */
  const [activeTab, setActiveTab] = useState<'blueprint' | 'workflow'>('blueprint');
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  /**
   * Share modal state (audit 2026-07-01). Not shown in readOnly mode
   * (templates + /shared/[slug]) — only the owner of a live blueprint
   * gets the Share affordance. Local copies of is_public + share_slug
   * mirror the server's authoritative response so toggling in-modal
   * updates the parent props without a refetch — the modal calls
   * `onStateChange` and we sync local state here.
   */
  const [shareOpen, setShareOpen] = useState(false);
  const [localIsPublic, setLocalIsPublic] = useState<boolean>(!!blueprint.is_public);
  const [localShareSlug, setLocalShareSlug] = useState<string | null>(blueprint.share_slug ?? null);
  // Render-body reset pattern: when blueprint changes underneath us,
  // snap the local override back to server truth. Cheaper than a
  // useEffect (no extra render) and avoids the React compiler's
  // set-state-in-effect warning.
  const [lastBlueprintId, setLastBlueprintId] = useState(blueprint.id);
  if (lastBlueprintId !== blueprint.id) {
    setLastBlueprintId(blueprint.id);
    setLocalIsPublic(!!blueprint.is_public);
    setLocalShareSlug(blueprint.share_slug ?? null);
  }
  /** Ref on the overflow-y-auto container — used by DynamicIslandTOC scroll spy */
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // ── Version history state ────────────────────────────────────────────────
  // Templates have no archive; suppress entirely in read-only mode.
  const versioningEnabled = !readOnly && !isTemplateBlueprint;

  /*
   * Phase 6.10 — all the version-archive state (panel open/close, current
   * preview id, lazy archive fetch, snapshot resolution, displayBlueprint
   * merge, isPreviewingPast flag) now lives inside `useVersionPreview`.
   * The result is six fewer top-level useState/useMemo calls in this
   * component plus a testable hook surface in lib/hooks.
   */
  const {
    panelOpen: versionPanelOpen,
    setPanelOpen: setVersionPanelOpen,
    previewVersionId,
    setPreviewVersionId,
    displayBlueprint,
    isPreviewingPast,
  } = useVersionPreview(blueprint, { enabled: versioningEnabled });

  // Stable callback shared by every feature's `onBackToCurrent` prop
  // (databaseSchemaProps, n8nScaffoldProps, archDecisionsProps). When
  // these were inline arrow functions, each render produced a fresh
  // reference that cascaded into WorkflowDiagram's memoized rfNodes,
  // forcing its data-sync effect to merge on every parent re-render —
  // even though `setPreviewVersionId` itself is stable across renders
  // (React's setState identity guarantee).
  //
  // WorkflowDiagram compensates internally via its `graphKey` gate, but
  // the reference-instability still wasted CPU and made the
  // "data churn vs graph change" invariant fragile. One useCallback
  // eliminates the churn at the root.
  const handleBackToCurrent = useCallback(
    () => setPreviewVersionId(null),
    [setPreviewVersionId],
  );

  // Detect mobile/tablet for the panel's render mode AND the mutex with the
  // main MobileSidebar. lg breakpoint matches the rest of the layout.
  // `useSyncExternalStore` is the React-blessed pattern for subscribing to
  // a browser API — avoids the setState-in-effect smell. The server snapshot
  // returns `false` (assume desktop) so SSR doesn't flicker.
  const isMobile = useSyncExternalStore(
    subscribeMobileMq,
    getMobileMqSnapshot,
    () => false,
  );

  // Re-derive the schema feature props from the DISPLAY blueprint so a
  // previewed version's canvas wires up to its OWN canonical_stack.
  const allCapabilities = useMemo(
    () =>
      displayBlueprint.canonical_stack && displayBlueprint.canonical_stack.length > 0
        ? resolveAllSchemaCapabilities(displayBlueprint.canonical_stack)
        : [],
    [displayBlueprint.canonical_stack],
  );

  // Per-Version Caches (Phase 4) — DB schema is now enabled on past
  // versions too. The route reads from `version_caches` when
  // versionId is set to a past version's id. When the past version
  // has no cached schema, the modal renders a friendly empty state
  // with a "Back to current" CTA.
  //
  // (`isPreviewingPast` is destructured from useVersionPreview above.)
  //
  // Memoized so the prop reference is stable across renders that
  // don't change the underlying inputs. Without this, WorkflowDiagram
  // would see a fresh object every render and trip its data-sync
  // effect — the issue audit item #4 flagged after I shipped the
  // graphKey gate as defense-in-depth.
  const databaseSchemaProps = useMemo<
    | {
        source: 'api';
        blueprintId: string;
        capabilities: typeof allCapabilities;
        versionId?: string | null;
        onBackToCurrent?: () => void;
      }
    | {
        source: 'inline';
        schemas: Record<string, DatabaseSchemaResponse>;
        capabilities: typeof allCapabilities;
      }
    | undefined
  >(() => {
    if (
      allCapabilities.length > 0 &&
      inlineDatabaseSchemas &&
      Object.keys(inlineDatabaseSchemas).length > 0
    ) {
      // Templates — preview state never applies.
      return {
        source: 'inline',
        schemas: inlineDatabaseSchemas,
        capabilities: allCapabilities,
      };
    }
    if (
      allCapabilities.length > 0 &&
      !isTemplateBlueprint &&
      displayBlueprint.requires_database
    ) {
      return {
        source: 'api',
        blueprintId: blueprint.id,
        capabilities: allCapabilities,
        versionId: previewVersionId,
        onBackToCurrent: handleBackToCurrent,
      };
    }
    return undefined;
  }, [
    allCapabilities,
    inlineDatabaseSchemas,
    isTemplateBlueprint,
    displayBlueprint.requires_database,
    blueprint.id,
    previewVersionId,
    handleBackToCurrent,
  ]);

  // ── n8n scaffold enablement ────────────────────────────────────────────
  //
  // Three paths, in priority order:
  //
  //   1. INLINE (templates) — caller supplies `inlineN8nScaffolds`. The map
  //      is hand-authored in the template's body; WorkflowDiagram hydrates
  //      L1 synchronously and never calls the API.
  //
  //   2. API (generated blueprints) — not a template, not previewing a
  //      past version. Modal fires `/api/n8n-scaffold` (L2 cache + LLM).
  //
  //   3. UNDEFINED — template without authored scaffolds, OR previewing a
  //      past version. n8n trigger is fully suppressed.
  //
  // Templates with NO inline scaffolds fall through to undefined rather
  // than to the API path, because templates don't have a Supabase row the
  // route can read/write.
  // Per-Version Caches (Phase 4) — n8n is now enabled on past versions
  // too. Same pattern as DB schema: route reads `version_caches`
  // when versionId is set; modal shows friendly empty state for
  // VERSION_HAS_NO_CACHE.
  //
  // Memoized for prop reference stability — same reason as
  // `databaseSchemaProps` above.
  const n8nScaffoldProps = useMemo<
    | {
        source: 'api';
        blueprintId: string;
        versionId?: string | null;
        onBackToCurrent?: () => void;
      }
    | { source: 'inline'; scaffolds: Record<string, N8nPrimaryEntry> }
    | undefined
  >(() => {
    if (inlineN8nScaffolds && Object.keys(inlineN8nScaffolds).length > 0) {
      return { source: 'inline', scaffolds: inlineN8nScaffolds };
    }
    if (!isTemplateBlueprint) {
      return {
        source: 'api',
        blueprintId: blueprint.id,
        versionId: previewVersionId,
        onBackToCurrent: handleBackToCurrent,
      };
    }
    return undefined;
  }, [
    inlineN8nScaffolds,
    isTemplateBlueprint,
    blueprint.id,
    previewVersionId,
    handleBackToCurrent,
  ]);

  // ── Architecture Decision Records enablement ───────────────────────────
  //
  // v1 supports API source only (templates pre-author canonical stacks but
  // not ADRs — see Feature-Specification-Architecture-Decision-Records.md
  // § 1 non-goals + § 4 reactive-polish posture). The route reads/writes
  // the blueprint's L2 JSONB cache, so a template (no Supabase row) or
  // previewing-past read-only view both fall through to `undefined`.
  // Per-Version Caches (Phase 3) — ADR is now enabled for past versions
  // too. The route reads from `version_caches` when `versionId` is set
  // to a past version's id; passing `previewVersionId` here threads
  // that through the click → fetch → panel chain. Current version
  // (previewVersionId === null) sends no version_id and reads from the
  // live blueprint cache, same as before.
  //
  // `onBackToCurrent` is the panel's escape hatch when the past version
  // has no cache for the clicked tool — clearing previewVersionId
  // snaps the canvas back to current; WorkflowDiagram closes the panel
  // before invoking this callback.
  //
  // Memoized for prop reference stability — same reason as
  // `databaseSchemaProps` and `n8nScaffoldProps` above.
  const archDecisionsProps = useMemo<
    | {
        source: 'api';
        blueprintId: string;
        versionId: string | null;
        onBackToCurrent: () => void;
      }
    | {
        source: 'inline';
        entriesByTool: Record<string, CachedAlternative[]>;
      }
    | undefined
  >(() => {
    if (isTemplateBlueprint) {
      // Templates: surface ADRs only when inline data is shipped.
      // Pre-Phase-3 templates without `architecture_decisions` keep
      // the panel suppressed — same UX as before, no on-click LLM call.
      if (
        inlineArchDecisions &&
        Object.keys(inlineArchDecisions).length > 0
      ) {
        return { source: 'inline', entriesByTool: inlineArchDecisions };
      }
      return undefined;
    }
    return {
      source: 'api',
      blueprintId: blueprint.id,
      versionId: previewVersionId,
      onBackToCurrent: handleBackToCurrent,
    };
  }, [
    isTemplateBlueprint,
    inlineArchDecisions,
    blueprint.id,
    previewVersionId,
    handleBackToCurrent,
  ]);

  // ── AI Prompts enablement + state ──────────────────────────────────────
  //
  // Per-Version Caches (Phase 3) — `isPreviewingPast` is NO LONGER part
  // of `aiPromptsEnabled`. The button shows on past versions too. When
  // the past version has a cached pack, the modal renders it; when it
  // doesn't, the modal renders a friendly empty state with a CTA to
  // go back to current. Templates still get the button hidden because
  // they have no version archive to read from at all.
  //
  // The stack-empty gate stays — same as before, the button is rendered
  // but `aiPromptsDisabled` on ExportActions makes it inert with copy.
  //
  // L1 cache + AbortController live in `useAiPromptsCache`; modal-open
  // state stays here because the ExportActions click handler reads it.
  //
  // Template enablement (Phase 3): templates can ship a pre-frozen
  // pack via `inlineAiPromptPack`. When present, the button is shown
  // and the cache is hydrated below so the modal renders instantly
  // with zero API calls. Templates WITHOUT the inline field keep the
  // button hidden, identical to pre-Phase-3 behavior.
  const aiPromptsEnabled = !isTemplateBlueprint || Boolean(inlineAiPromptPack);
  const aiPromptsCache = useAiPromptsCache();
  const [aiPromptsModalOpen, setAiPromptsModalOpen] = useState(false);
  const aiPromptsBlueprintId = blueprint.id;
  const aiPromptsStackEmpty =
    !displayBlueprint.canonical_stack ||
    displayBlueprint.canonical_stack.length === 0;

  // Inline-source hydration (Phase 3) — fires once per (blueprint, pack)
  // so the L1 entry exists BEFORE the user clicks the button. The hook's
  // hydrate method is a no-op when an entry already exists, so re-renders
  // are cheap. Generated blueprints (no `inlineAiPromptPack`) skip the
  // effect entirely.
  useEffect(() => {
    if (!inlineAiPromptPack) return;
    aiPromptsCache.hydrate(aiPromptsBlueprintId, inlineAiPromptPack);
  }, [inlineAiPromptPack, aiPromptsBlueprintId, aiPromptsCache]);

  // Per-Version Caches (Phase 3) — thread `previewVersionId` into
  // both fetch and getEntry so the L1 cache + network call key
  // against (blueprint, version). `?? undefined` collapses null
  // (= current version) to "no version_id sent" — the route treats
  // missing version_id and the current-version's id identically, so
  // we avoid a redundant DB lookup on current-version reads.
  const aiPromptsVersionId = previewVersionId ?? undefined;

  const handleOpenAiPrompts = useCallback(() => {
    if (!aiPromptsEnabled) return;
    setAiPromptsModalOpen(true);
    // Fire-and-forget: hook short-circuits L1 hits + aborts in-flight
    // fetches against other (blueprint, version) keys. Stack-empty case
    // is gated by the disabled button in ExportActions; the 422 fallback
    // in the route is the defensive backstop.
    if (!aiPromptsStackEmpty) {
      void aiPromptsCache.fetchPrompts(aiPromptsBlueprintId, aiPromptsVersionId);
    }
  }, [
    aiPromptsEnabled,
    aiPromptsStackEmpty,
    aiPromptsBlueprintId,
    aiPromptsVersionId,
    aiPromptsCache,
  ]);

  const closeAiPromptsModal = useCallback(() => {
    setAiPromptsModalOpen(false);
  }, []);

  // Derive the modal's state from the L1 cache entry. Retry handler
  // re-invokes the same fetcher; the hook treats errors as retryable.
  const aiPromptsModalState = useMemo<AiPromptsModalState>(() => {
    const entry = aiPromptsCache.getEntry(aiPromptsBlueprintId, aiPromptsVersionId);
    if (!entry) return { status: 'loading' };
    switch (entry.status) {
      case 'loading':
        return { status: 'loading' };
      case 'success':
        return {
          status: 'success',
          markdown: entry.markdown,
          matchedLockId: entry.matchedLockId,
        };
      case 'no-cache-for-version':
        // Phase 3 — previewing a past version that never had AI
        // Prompts generated. The CTA snaps the canvas back to current
        // by clearing previewVersionId; the modal closes naturally on
        // the next click of the AI Prompts button since the live cache
        // path will fire.
        return {
          status: 'no-cache-for-version',
          onBackToCurrent: () => {
            setPreviewVersionId(null);
            setAiPromptsModalOpen(false);
          },
        };
      case 'auth-required':
        return { status: 'auth-required' };
      case 'error':
        return {
          status: 'error',
          message: entry.message,
          onRetry: () => {
            void aiPromptsCache.fetchPrompts(aiPromptsBlueprintId, aiPromptsVersionId);
          },
        };
    }
  }, [aiPromptsBlueprintId, aiPromptsVersionId, aiPromptsCache, setPreviewVersionId]);

  // Derived from the DISPLAY blueprint so a previewed version with no
  // workflow correctly disables the Workflow tab (and vice-versa).
  const hasWorkflow = (displayBlueprint.workflow_json?.nodes?.length ?? 0) > 0;

  // If the user is on the Workflow tab and the displayed blueprint
  // suddenly has no workflow (sidebar navigation to a blueprint that
  // failed Step C, or a version preview without a graph), snap back
  // to the Blueprint tab. Without this, `isWorkflowCanvasView` falls
  // through to `false` and the content area silently renders the
  // non-canvas branch — but the Tabs picker still reads
  // `value="workflow"`, leaving the UI in an inconsistent "tab says
  // X, content shows Y" state.
  //
  // React's "adjust state during render" pattern: setState in the
  // same render commit short-circuits and re-renders with the new
  // value. The condition guard makes the loop self-terminating —
  // once activeTab is 'blueprint', the branch never re-fires.
  if (!hasWorkflow && activeTab === 'workflow') {
    setActiveTab('blueprint');
  }

  const prepareDiagramCapture = useCallback(async () => {
    if (!hasWorkflow) return;
    setActiveTab('workflow');
  }, [hasWorkflow]);

  /** Diagram fills the panel; chrome floats so the dot grid shows through (not a solid bar). */
  const isWorkflowCanvasView = activeTab === 'workflow' && hasWorkflow;

  const tabPicker = (
    <Tabs
      value={activeTab}
      onValueChange={(v) => {
        if (v === 'workflow' && !hasWorkflow) return;
        setActiveTab(v as 'blueprint' | 'workflow');
      }}
    >
      <TabsList className="w-full">
        <TabsTab value="blueprint">
          <FileText />
          Text blueprint
        </TabsTab>
        {/* Audit § 3.10 — workflow tab shows as "unavailable" when no
            workflow exists. `title` is the native hover/AT hint that
            explains WHY tapping does nothing. */}
        <TabsTab
          value="workflow"
          disabled={!hasWorkflow}
          title={!hasWorkflow ? 'No workflow diagram generated for this blueprint.' : undefined}
        >
          <GitBranch />
          Workflow
        </TabsTab>
      </TabsList>
    </Tabs>
  );

  const exportBar = (
    <ExportActions
      blueprint={blueprint}
      onEditRegenerate={onEditRegenerate}
      hasWorkflowDiagram={hasWorkflow}
      prepareDiagramCapture={prepareDiagramCapture}
      activeTab={activeTab}
      // Pin / Rename / Delete only apply to user blueprints — in template mode
      // ExportActions ignores these because `readOnly` is true.
      isPinned={blueprint.is_starred}
      onPin={readOnly ? undefined : () => onStar(blueprint.id, !blueprint.is_starred)}
      onRename={readOnly ? undefined : () => setRenameOpen(true)}
      onDelete={readOnly ? undefined : () => setDeleteOpen(true)}
      readOnly={readOnly}
      saveTemplate={saveTemplate}
      duplicateAction={duplicateAction}
      onOpenShare={!readOnly ? () => setShareOpen(true) : undefined}
      onOpenVersionHistory={
        versioningEnabled ? () => setVersionPanelOpen(true) : undefined
      }
      onOpenAiPrompts={aiPromptsEnabled ? handleOpenAiPrompts : undefined}
      aiPromptsDisabled={aiPromptsStackEmpty}
    />
  );

  return (
    <div
      className={cn(
        // `relative` is the load-bearing addition vs the old layout: the
        // header below uses `absolute` positioning in workflow-canvas
        // mode so it can float over the canvas. Without a positioned
        // ancestor, that `absolute` would escape to the viewport.
        'relative flex h-full flex-col overflow-hidden',
        // Desktop: shrink the content area by the panel width (320px + 12px gap
        // on each side) so the canvas doesn't get covered. Mobile renders the
        // panel as a full-bleed sheet so no shrink is needed.
        versionPanelOpen && 'lg:mr-[344px]',
      )}
    >
      {/*
        Stable header — rendered in ONE position regardless of which tab
        is active. The Tabs primitive's sliding indicator depends on
        TabsList staying mounted across activeTab changes; the previous
        code rendered the tabPicker inside `isWorkflowCanvasView ? ... :
        ...` branches, so flipping tabs UNMOUNTED the active TabsList
        and MOUNTED a fresh one. A freshly-mounted indicator initializes
        at the active tab's position with no animation, which read as
        the indicator "jumping" instead of sliding. Lifting the header
        out of the conditional keeps the TabsList alive across the
        switch so the CSS-var-driven indicator interpolates between tab
        positions like the financial-forecast tabs do.

        Visual behavior is preserved via conditional classes:
          - Workflow canvas view: header floats over the canvas
            (`absolute top-0 left-0 right-0`, transparent background,
             pointer-events-none so canvas pan/click passes through
             empty header space; children opt back in)
          - Blueprint view: header is inline + solid (`shrink-0
            bg-background`), content scrolls below
      */}
      <div
        className={cn(
          // Single responsive flex layout — flex-col on mobile (rows
          // stack), flex-row on lg (tabs + export side by side).
          'flex w-full min-w-0 flex-col gap-0 px-5 pt-4 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-3 lg:pl-[88px] lg:pr-6 lg:py-4 z-10',
          isWorkflowCanvasView
            ? 'absolute top-0 left-0 right-0 bg-transparent pointer-events-none'
            : 'relative shrink-0 bg-background',
        )}
      >
        {/* Mobile: hamburger + export+⋯ row */}
        <div
          className={cn(
            'flex items-center justify-between w-full pb-3 lg:hidden',
            isWorkflowCanvasView && 'pointer-events-auto',
          )}
        >
          <button
            type="button"
            aria-label="Open menu"
            onClick={onOpenMobileMenu}
            className={cn(buttonVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' }))}
          >
            <span className={cn(buttonInnerVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' }))}>
              <Menu className="size-4" />
            </span>
          </button>
          {exportBar}
        </div>
        {/* Tabs — single instance so the sliding indicator's mount
            survives both tab clicks AND viewport changes. Mobile: full
            width row. Desktop: shrink to content + sit beside export. */}
        <div
          className={cn(
            'w-full pb-3 lg:w-auto lg:min-w-0 lg:pb-0',
            isWorkflowCanvasView && 'pointer-events-auto',
          )}
        >
          {tabPicker}
        </div>
        {/* Desktop: export bar beside tabs */}
        <div
          className={cn(
            'shrink-0 hidden lg:block',
            isWorkflowCanvasView && 'pointer-events-auto',
          )}
        >
          {exportBar}
        </div>
      </div>

      {/* Content area — swaps based on activeTab. The outer
          `relative ... overflow-hidden` gives both the absolute canvas
          (workflow) and the absolute scroll container (blueprint) a
          positioning context, and clips the canvas drag overflow. */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        {isWorkflowCanvasView ? (
          // Mobile fallback: the React Flow canvas is a 200KB+ client
          // bundle + a UX (pinch-to-zoom, node-drag) that doesn't translate
          // to a 375px viewport. On `< lg`, render a text-only summary of
          // the workflow graph. `<WorkflowDiagram />` stays out of the
          // React tree entirely on mobile so its dynamic import + ELK +
          // framer-motion bundle is never downloaded by phone users.
          isMobile ? (
            <div className="absolute inset-0 z-0 overflow-y-auto bg-background">
              <MobileWorkflowSummary
                workflowGraph={displayBlueprint.workflow_json}
              />
            </div>
          ) : (
            <div className="absolute inset-0 z-0">
              <WorkflowDiagram
                // `displayBlueprint.workflow_json` flips when previewing a
                // version. WorkflowDiagram's `graphKey` derives from node ids
                // — switching versions naturally re-runs ELK and shows the
                // existing fade-in/skeleton state.
                graph={displayBlueprint.workflow_json}
                databaseSchema={databaseSchemaProps}
                n8nScaffold={n8nScaffoldProps}
                archDecisions={archDecisionsProps}
              />
            </div>
          )
        ) : (
          <div ref={scrollContainerRef} className="absolute inset-0 overflow-y-auto bg-background">
            {activeTab === 'blueprint' && (
              <div className="fade-in mx-auto w-full max-w-[800px] px-5 lg:px-6 py-6">
                <header className="flex min-w-0 gap-4">
                  <FeaturedIcon icon={FileText} type="md" className="hidden lg:flex shrink-0" />
                  <div className="min-w-0 flex-1">
                    <h1 className="truncate text-2xl font-semibold leading-8 tracking-normal text-foreground">
                      {blueprint.title}
                    </h1>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-medium leading-5 text-muted-foreground">
                      <span>Generated {formatRelativeTime(blueprint.created_at)}</span>
                      <span className="text-muted-foreground" aria-hidden>-</span>
                      <span>
                        {blueprint.comfort_level === 'visual' ? 'Visual / No-Code' : 'Scripter / Low-Code'}
                      </span>
                      <span className="text-muted-foreground" aria-hidden>-</span>
                      <span>{blueprint.primary_goal === 'saas' ? 'Scalable SaaS' : 'Personal Tool'}</span>
                    </p>
                  </div>
                </header>
                <div className="my-6 h-px w-full bg-border" aria-hidden />
                {/* Render from `displayBlueprint` so previewing a past
                    version updates the text/metrics/advisory in place. */}
                <TextBlueprint
                  markdown={displayBlueprint.text_result}
                  heroMetrics={displayBlueprint.hero_metrics ?? null}
                  architectAdvisory={displayBlueprint.architect_advisory ?? null}
                  // Pulled from `displayBlueprint` so a previewed version's
                  // recommendation reflects THAT version's stack, not the
                  // current one. Same rule as the rest of the section.
                  canonicalStack={displayBlueprint.canonical_stack}
                  comfortLevel={displayBlueprint.comfort_level as Blueprint['comfort_level']}
                  primaryGoal={displayBlueprint.primary_goal as Blueprint['primary_goal']}
                />
              </div>
            )}

            {activeTab === 'workflow' && (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No workflow diagram was generated.
              </div>
            )}

            {/* Dynamic Island TOC — mobile only, blueprint tab only, hidden when sidebar open */}
            {activeTab === 'blueprint' && !isMobileMenuOpen && (
              <DynamicIslandTOC
                scrollRef={scrollContainerRef}
                className="lg:hidden"
              />
            )}
          </div>
        )}
      </div>

      <DeleteBlueprintModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => onDelete(blueprint.id)}
      />

      <RenameBlueprintModal
        open={renameOpen}
        currentTitle={blueprint.title}
        onClose={() => setRenameOpen(false)}
        onConfirm={(newTitle) => onRename(blueprint.id, newTitle)}
      />

      {/* Owner-only share modal. Mounting is gated on !readOnly because
          the modal writes to /api/blueprints/[id]/share which is an
          owner-only route; in readOnly views the Share button is
          suppressed AND we skip rendering the modal to avoid loading
          its code path at all. */}
      {!readOnly && (
        <ShareBlueprintModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          blueprintId={blueprint.id}
          initialIsPublic={localIsPublic}
          initialShareSlug={localShareSlug}
          onStateChange={(next) => {
            setLocalIsPublic(next.is_public);
            setLocalShareSlug(next.share_slug);
            // Audit hardening H-1: propagate the toggle to the parent
            // so the module-level `useBlueprints` cache refreshes.
            // Without this, the /shared-blueprints dashboard shows
            // stale data (missing a newly-shared blueprint, or still
            // listing a just-revoked one) until a full page reload.
            onSharedStateChanged?.();
          }}
        />
      )}

      {versioningEnabled && (
        <VersionHistoryPanel
          open={versionPanelOpen}
          onClose={() => {
            setVersionPanelOpen(false);
            // Clearing the preview when the panel closes keeps the canvas
            // in sync with the actual current version — nothing's worse
            // than a stale preview lingering after the panel disappears.
            setPreviewVersionId(null);
          }}
          blueprintId={blueprint.id}
          // Audit § 1.1 — thread the parent blueprint's mutation_version
          // through so the promote endpoint can guard against two-tab
          // races. `?? null` keeps the type narrow on legacy rows.
          blueprintMutationVersion={blueprint.mutation_version ?? null}
          previewVersionId={previewVersionId}
          onPreviewVersion={setPreviewVersionId}
          onAfterPromote={() => {
            // The promote endpoint already mirrored the chosen version into
            // top-level columns. We refresh the parent's blueprint state so
            // sidebar + result view pick up the new "current" — clearing
            // the preview at the same time means the canvas snaps from
            // "previewing version X" → "live current (which is now X)".
            setPreviewVersionId(null);
            onVersionPromoted?.();
          }}
          isMobile={isMobile}
        />
      )}

      {/* AI Prompts modal — rendered when the feature is enabled for this
          surface. Same mount pattern as DatabaseSchemaModal: always
          mounted when the feature is on, internally early-returns null
          when `open=false`. */}
      {aiPromptsEnabled && (
        <AiPromptsModal
          open={aiPromptsModalOpen}
          onClose={closeAiPromptsModal}
          blueprintTitle={displayBlueprint.title ?? blueprint.title ?? null}
          state={aiPromptsModalState}
        />
      )}

    </div>
  );
}

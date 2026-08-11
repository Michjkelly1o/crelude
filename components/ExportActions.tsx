'use client';

import { useState } from 'react';
import { Download, RefreshCw, FileText, EllipsisVertical, Pin, Pencil, Trash2, Bookmark, BookmarkCheck, History, Sparkles, Copy, Share2 } from 'lucide-react';
import { Button, buttonContentVariants, buttonInnerVariants, buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ListMenu } from '@/components/ui/list-menu';
import { cn } from '@/lib/utils';
import { actionToast } from '@/components/ui/alert-banner';
// Phase 8.7 — react-pdf is ~150KB gzipped. Importing it at module scope
// shipped that into every page that loaded ExportActions (every blueprint
// result view). The dynamic import inside `handleExportPDF` keeps the
// dep out of the initial chunk; first-time PDF clicks pay the ~150KB +
// the renderer's warm-up cost, subsequent clicks reuse the cached chunk.
// BlueprintPDF is dragged along the same dynamic edge — without the
// pdf() runtime there is nothing for it to render.
import { captureWorkflowPng } from '@/lib/workflow-export';
import type { Blueprint } from '@/lib/types';

interface ExportActionsProps {
  blueprint: Blueprint;
  onEditRegenerate: () => void;
  /** When false, diagram PNG is disabled (no workflow data). */
  hasWorkflowDiagram?: boolean;
  /** Switch parent tabs to mount the workflow panel before capture (Base UI unmounts inactive panels). */
  prepareDiagramCapture?: () => void | Promise<void>;
  /** Diagram PNG is only shown on the workflow tab. */
  activeTab: 'blueprint' | 'workflow';
  /** Figma header “More” — maps to sidebar star / pin. */
  isPinned?: boolean;
  onPin?: () => void;
  onRename?: () => void;
  onDelete?: () => void;
  /**
   * Read-only mode (template viewer). Hides Edit & Regenerate and the Pin /
   * Rename / Delete actions. When `saveTemplate` is also supplied, a Save /
   * Saved button takes the Edit-&-Regenerate slot.
   */
  readOnly?: boolean;
  saveTemplate?: {
    isSaved: boolean;
    onToggle: () => void;
  };
  /**
   * Read-only shared-blueprint "Duplicate" button (audit 2026-07-01).
   * When set, a "Duplicate" button appears in the same slot as
   * saveTemplate would — used by the public `/shared/[slug]` view so
   * signed-in viewers can copy the blueprint to their own account, and
   * anonymous viewers get bounced to a sign-in prompt.
   *
   * Mutually exclusive with `saveTemplate` in practice: templates use
   * `saveTemplate` (bookmark), shared blueprints use `duplicateAction`
   * (fork). Only one is rendered per view.
   */
  duplicateAction?: {
    onDuplicate: () => void;
    isDuplicating?: boolean;
  };
  /**
   * Owner-only Share button (audit 2026-07-01). When set, a "Share"
   * button appears in the header that opens the Share modal (state is
   * owned by the parent — this callback just requests the modal open).
   * Suppressed in readOnly mode (templates + shared blueprints view).
   */
  onOpenShare?: () => void;
  /**
   * Opens the Version History side panel. Desktop renders this as an
   * icon-only button beside Edit & Regenerate; mobile + tablet move it into
   * the ⋯ More dropdown (per the design brief). Omitted in read-only
   * template mode — templates have no version archive.
   */
  onOpenVersionHistory?: () => void;
  /**
   * Opens the "AI Prompts" modal — emits the build plan markdown for an
   * AI coding tool. Desktop renders a visible header button; mobile +
   * tablet show it under the ⋯ More dropdown (spec § 10.1). Omitted
   * when the blueprint has no canonical_stack (the route would 422
   * anyway) or when the parent wants to suppress the feature (read-
   * only past-version preview).
   *
   * The button is disabled (with a tooltip-style aria-label) when
   * `aiPromptsDisabled` is true — e.g., the user's blueprint has
   * `canonical_stack: []`.
   *
   * See [docs/Feature-Specification-AI-Prompts.md](../docs/Feature-Specification-AI-Prompts.md).
   */
  onOpenAiPrompts?: () => void;
  /** When true, the AI Prompts button is rendered but disabled (empty-stack guard). */
  aiPromptsDisabled?: boolean;
}

/** Wait until #workflow-diagram-container exists, is laid out, AND ELK has positioned nodes. */
async function waitForWorkflowContainer(maxFrames = 240): Promise<HTMLElement | null> {
  for (let i = 0; i < maxFrames; i++) {
    const el = document.getElementById('workflow-diagram-container');
    const r = el?.getBoundingClientRect();
    const ready = el?.getAttribute('data-workflow-ready') === 'true';
    if (el && r && r.width >= 4 && r.height >= 4 && ready) {
      return el;
    }
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }
  return document.getElementById('workflow-diagram-container');
}

export function ExportActions({
  blueprint,
  onEditRegenerate,
  hasWorkflowDiagram = true,
  prepareDiagramCapture,
  activeTab,
  isPinned = false,
  onPin,
  onRename,
  onDelete,
  readOnly = false,
  saveTemplate,
  duplicateAction,
  onOpenShare,
  onOpenVersionHistory,
  onOpenAiPrompts,
  aiPromptsDisabled = false,
}: ExportActionsProps) {
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);

  async function handleExportPDF() {
    setExportingPdf(true);
    try {
      // Phase 8.7 — lazy-load both the renderer AND the document component
      // on first click. Promise.all kicks off both fetches in parallel so
      // the cold-start latency is `max(pdf, BlueprintPDF)` not the sum.
      const [{ pdf }, { BlueprintPDF }] = await Promise.all([
        import('@react-pdf/renderer'),
        import('@/components/BlueprintPDF'),
      ]);

      // 1. Tell React-PDF to generate the blob using your shiny new component
      const blob = await pdf(<BlueprintPDF blueprint={blueprint} />).toBlob();

      // 2. Create a temporary URL for the browser to download
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      // 3. Format filename and trigger download
      const filename = blueprint.title
        .replace(/[^a-z0-9]/gi, '_')
        .toLowerCase()
        .slice(0, 40);

      link.href = url;
      link.download = `${filename}_blueprint.pdf`;
      link.click();

      // 4. Cleanup
      URL.revokeObjectURL(url);
      actionToast.success('PDF exported', {
        description: 'The blueprint has been successfully saved as a PDF document.',
      });
    } catch (err) {
      console.error('PDF export failed:', err);
      actionToast.error('PDF export failed. Try copying the text instead.');
    } finally {
      setExportingPdf(false);
    }
  }

  // ── Download diagram PNG (React Flow canonical export: viewport + computed bounds) ─
  async function handleDownloadPNG() {
    setExportingPng(true);
    try {
      if (!hasWorkflowDiagram) {
        actionToast.error('No workflow diagram was generated for this blueprint.');
        return;
      }

      await prepareDiagramCapture?.();

      // Make sure the diagram container is mounted + finished its ELK pass
      // before asking the bridge to capture it.
      const el = await waitForWorkflowContainer();
      if (!el) {
        actionToast.error('Diagram is still loading. Wait a moment and try again.');
        return;
      }

      const { dataUrl, logoTotal, logoFailures } = await captureWorkflowPng();
      if (!dataUrl || !dataUrl.startsWith('data:image/')) {
        throw new Error('Capture returned no data URL.');
      }

      const link = document.createElement('a');
      link.download = `${blueprint.title.slice(0, 40).replace(/[^a-z0-9]/gi, '_')}_workflow.png`;
      link.href = dataUrl;
      link.click();

      // Phase 7.5 — degrade-loud toast when one or more logos couldn't be
      // inlined. The PNG still downloads (those tiles render blank, same
      // as before), but the user now knows WHY before they re-export.
      if (logoFailures > 0) {
        actionToast.success('Diagram exported (with placeholders)', {
          description:
            logoFailures === logoTotal
              ? 'No tool logos could be embedded — check your network connection. The tiles appear blank in the PNG.'
              : `${logoFailures} of ${logoTotal} tool logos could not be embedded and appear blank in the PNG. Try again, or check the logo proxy status if this persists.`,
        });
      } else {
        actionToast.success('Diagram exported', {
          description: 'The workflow diagram has been saved as a PNG image.',
        });
      }
    } catch (err) {
      console.error('PNG export failed:', err);
      // A capture can reject with a non-Error (e.g. a DOM Event from a failed
      // asset); `String(event)` would just print "[object Event]" — so fall
      // back to a readable message for anything that isn't an Error/string.
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'string'
            ? err
            : 'An asset failed to load while capturing the diagram.';
      actionToast.error('PNG export failed', {
        description: msg.slice(0, 240),
      });
    } finally {
      setExportingPng(false);
    }
  }

  const showDiagramPng = activeTab === 'workflow' && hasWorkflowDiagram;
  // In readOnly (template) mode the pin/rename/delete actions are suppressed.
  const hasMoreMenu = !readOnly && Boolean(onPin && onRename && onDelete);
  const showSaveTemplate = readOnly && Boolean(saveTemplate);
  const isTemplateSaved = saveTemplate?.isSaved ?? false;
  /**
   * Shared-blueprint "Duplicate" affordance (audit 2026-07-01). Renders
   * in the same slot logic as Save Template, but the two are mutually
   * exclusive in practice — a template uses saveTemplate (bookmark),
   * a shared blueprint uses duplicateAction (fork to my account).
   */
  const showDuplicate = readOnly && Boolean(duplicateAction) && !showSaveTemplate;

  return (
    // `flex-nowrap` (was `flex-wrap`) — when Version History opens, the
    // parent container shrinks by 344px on `lg:` viewports. The previous
    // `flex-wrap` let buttons drop to a second line during the reflow
    // and snap back as the panel finished animating, reading to the
    // user as the AI Prompts button "flashing show/hide". With nowrap,
    // the row stays locked in one line regardless of available width —
    // any clipping is uniform across all the secondary buttons (which
    // are gated by `hidden lg:inline-flex` and only render on desktop
    // anyway, where the row almost always fits).
    <div className="flex items-center gap-2 flex-nowrap">
      {/* Export PDF — visible on all sizes */}
      <Button hierarchy="Primary" size="sm" onClick={handleExportPDF} disabled={exportingPdf}>
        <FileText className="w-3.5 h-3.5" />
        {exportingPdf ? 'Exporting…' : 'Export'}
      </Button>

      {/* AI Prompts — desktop only, alongside Export (spec § 10.1).
          Mobile + tablet show the same action under the ⋯ More dropdown
          below. Omitted entirely when the parent doesn't supply
          `onOpenAiPrompts` (e.g., previewing a past version — read-only
          mode shouldn't trigger new generations). */}
      {onOpenAiPrompts && (
        <Button
          hierarchy="Secondary gray"
          size="sm"
          onClick={onOpenAiPrompts}
          disabled={aiPromptsDisabled}
          aria-label={aiPromptsDisabled
            ? 'AI Prompts: generate a blueprint with a tech stack first'
            : 'AI Prompts'}
          className="hidden lg:inline-flex"
        >
          <Sparkles className="w-3.5 h-3.5" />
          AI Prompts
        </Button>
      )}

      {/* Share — desktop only. Owner-only surface: opens the ShareBlueprintModal
          where the owner can toggle public share + copy the /shared/{slug} URL. */}
      {!readOnly && onOpenShare && (
        <Button
          hierarchy="Secondary gray"
          size="sm"
          onClick={onOpenShare}
          className="hidden lg:inline-flex"
          aria-label="Share this blueprint"
        >
          <Share2 className="w-3.5 h-3.5" />
          Share
        </Button>
      )}

      {/* Edit & Regenerate — desktop only. Hidden in read-only template mode. */}
      {!readOnly && (
        <Button
          hierarchy="Secondary gray"
          size="sm"
          onClick={onEditRegenerate}
          className="hidden lg:inline-flex"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Edit &amp; Regenerate
        </Button>
      )}

      {/* Version history — desktop icon-only button. Order in the row:
          Export · Edit & Regenerate · Version · ⋯ More. On mobile/tablet
          this collapses into the More dropdown below (parity with Edit &
          Regenerate). Hidden when the parent isn't wired (template mode). */}
      {!readOnly && onOpenVersionHistory && (
        <Button
          hierarchy="Secondary gray"
          size="sm"
          icon="Only"
          onClick={onOpenVersionHistory}
          aria-label="Version history"
          className="hidden lg:inline-flex"
        >
          <History className="w-3.5 h-3.5" />
        </Button>
      )}

      {/* Save / Saved Template — desktop only, only in read-only template mode. */}
      {showSaveTemplate && (
        <Button
          hierarchy="Secondary gray"
          size="sm"
          onClick={saveTemplate?.onToggle}
          className="hidden lg:inline-flex"
          aria-pressed={isTemplateSaved}
        >
          {isTemplateSaved ? (
            <BookmarkCheck className="w-3.5 h-3.5" />
          ) : (
            <Bookmark className="w-3.5 h-3.5" />
          )}
          {isTemplateSaved ? 'Saved' : 'Save Template'}
        </Button>
      )}

      {/* Duplicate — desktop only, only on the public /shared/[slug] view.
          For signed-in visitors this fires POST /api/blueprints/duplicate
          and routes them to the new copy in their account. For anonymous
          visitors the parent surface intercepts the click and opens the
          sign-in prompt modal — this button never sees an unauth request. */}
      {showDuplicate && (
        <Button
          hierarchy="Primary"
          size="sm"
          onClick={duplicateAction?.onDuplicate}
          className="hidden lg:inline-flex"
          disabled={duplicateAction?.isDuplicating}
        >
          <Copy className="w-3.5 h-3.5" />
          {duplicateAction?.isDuplicating ? 'Duplicating…' : 'Duplicate'}
        </Button>
      )}

      {/* ⋯ more dropdown
          Desktop: Diagram PNG + Pin / Rename / Delete (only when hasMoreMenu)
          Mobile:  Edit & Regenerate + Diagram PNG + Pin / Rename / Delete (when hasMoreMenu)
          Diagram PNG was previously a visible desktop button alongside
          Export — moved here 2026-06-11 to declutter the header row. The
          action is still workflow-tab-only via the `showDiagramPng` gate. */}
      <DropdownMenu>
        <DropdownMenuTrigger
          type="button"
          className={cn(
            buttonVariants({ hierarchy: 'Secondary gray', size: 'sm', icon: 'Only' }),
            // On desktop, hide if there are no more-menu actions
            !hasMoreMenu && 'lg:hidden',
            'shrink-0 outline-none'
          )}
          aria-label="More blueprint actions"
        >
          <span
            className={buttonInnerVariants({
              hierarchy: 'Secondary gray',
              size: 'sm',
              icon: 'Only',
            })}
          >
            <span className={buttonContentVariants({ icon: 'Only' })}>
              <EllipsisVertical className="size-4 text-foreground" strokeWidth={2} />
            </span>
          </span>
        </DropdownMenuTrigger>
        {/* Width: no explicit `w-max` — inherits the primitive's
            `min-w-[220px]` so this matches every other dropdown in the
            app (MoreDropdown sidebar, Profile, etc.). The min-w lets
            wider content (e.g. "Edit & Regenerate") still expand the
            menu but starts from a consistent baseline. */}
        <DropdownMenuContent
          align="end"
          className="p-1.5 flex flex-col gap-0 rounded-xl border border-border shadow-[0px_4px_10px_0px_rgba(0,0,0,0.04)]"
        >
          {/* Mobile-only: Edit & Regenerate (hidden in read-only template mode). */}
          {!readOnly && (
            <div className="lg:hidden">
              <ListMenu
                onClick={onEditRegenerate}
                leftIcon={<RefreshCw className="size-4" />}
                label="Edit & Regenerate"
                variant="sm"
              />
            </div>
          )}

          {/* Mobile-only: Version history. Hidden in read-only template mode. */}
          {!readOnly && onOpenVersionHistory && (
            <div className="lg:hidden">
              <ListMenu
                onClick={onOpenVersionHistory}
                leftIcon={<History className="size-4" />}
                label="Version history"
                variant="sm"
              />
            </div>
          )}

          {/* Mobile-only: Save Template (read-only mode). */}
          {showSaveTemplate && (
            <div className="lg:hidden">
              <ListMenu
                onClick={saveTemplate?.onToggle}
                leftIcon={
                  isTemplateSaved ? (
                    <BookmarkCheck className="size-4" />
                  ) : (
                    <Bookmark className="size-4" />
                  )
                }
                label={isTemplateSaved ? 'Saved' : 'Save Template'}
                variant="sm"
              />
            </div>
          )}

          {/* Download Diagram PNG — all sizes, workflow tab only */}
          {showDiagramPng && (
            <ListMenu
              onClick={() => void handleDownloadPNG()}
              leftIcon={<Download className="size-4" />}
              label={exportingPng ? 'Capturing…' : 'Diagram PNG'}
              variant="sm"
            />
          )}

          {/* Mobile-only: AI Prompts (spec § 10.1 + decision Option A).
              Desktop shows the visible header button above. We keep the
              dropdown entry hidden on desktop so it doesn't double up
              with the header button. Disabled state matches the desktop
              button — when canonical_stack is empty, the entry still
              renders so the affordance is discoverable, but the click
              handler is omitted and the label hints why. */}
          {onOpenAiPrompts && (
            <div className="lg:hidden">
              <ListMenu
                onClick={aiPromptsDisabled ? undefined : onOpenAiPrompts}
                leftIcon={<Sparkles className="size-4" />}
                label={aiPromptsDisabled ? 'AI Prompts (stack needed)' : 'AI Prompts'}
                variant="sm"
              />
            </div>
          )}

          {/*
            "Copy link" was removed 2026-08-08: it copied a `/?b=<id>`
            deep-link that only resolves for the OWNER (the blueprints API
            is owner-scoped), so a recipient just got bounced home — it read
            as a share link but wasn't one. The Share button (owner-only,
            opens ShareBlueprintModal → public `/shared/{slug}` URL) is the
            single, unambiguous sharing path now. Two earlier siblings
            (Export as JSON, Copy as Markdown) were removed 2026-06-11.
            See audit § 2.4 for the original share/export block rationale.
          */}

          {/* Pin / Rename / Delete — all sizes */}
          {hasMoreMenu && (
            <>
              <ListMenu
                onClick={onPin}
                leftIcon={<Pin className="size-4" />}
                label={isPinned ? 'Unpin' : 'Pin'}
                variant="sm"
              />
              <ListMenu
                onClick={onRename}
                leftIcon={<Pencil className="size-4" />}
                label="Rename"
                variant="sm"
              />
              <ListMenu
                onClick={onDelete}
                leftIcon={<Trash2 className="size-4 text-destructive!" />}
                label="Delete"
                variant="sm"
                // Tailwind v4 important (suffix `!`) — the primitive
                // ships with `not-data-[variant=destructive]:focus:**:text-accent-foreground`
                // which outranks any plain class on specificity, so we
                // need `!` to win on hover/focus and keep the label
                // red. Matches MoreDropdown so both dropdowns behave
                // identically.
                className="**:text-destructive!"
              />
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

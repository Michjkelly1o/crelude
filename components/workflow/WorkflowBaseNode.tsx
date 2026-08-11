'use client';

import { memo, useMemo, type ReactNode } from 'react';
import { LogIn, Settings, LogOut, GitBranch, Zap } from 'lucide-react';
import { Position, type Node, type NodeProps } from '@xyflow/react';
import { cn } from '@/lib/utils';
import { ToolLogo } from '@/components/ui/tool-logo';
import { resolveToolMention } from '@/lib/catalog/lookup';
import type { WorkflowDependencySlotId } from '@/lib/workflow-contract';
import { WorkflowStackedHandles, workflowHandleStyle } from '@/components/workflow/workflow-node-handle';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

/** React Flow node type for workflow steps (matches API `workflow_graph` node `type`). */
export type WorkflowRfNode = Node<
  {
    label: string;
    subtext?: string;
    dependencySlots?: WorkflowDependencySlotId[];
    /** Tool nodes feeding this primary — used for dependency icons in the card. */
    dependencyTools?: { slot: WorkflowDependencySlotId; label: string; subtext?: string }[];
    /**
     * Set by `WorkflowDiagram` when this primary node has n8n in its
     * dependency tools (per `lib/catalog/n8n-capability.ts`) AND the n8n
     * scaffold feature is enabled at the diagram level (not previewing a
     * past version, not a template). When true:
     *   - A small lightning badge appears in the upper-right of the card
     *   - The whole card gets `cursor-pointer` + subtle hover accent
     *   - React Flow's onNodeClick (bound in WorkflowDiagram) opens the
     *     N8nScaffoldModal for THIS primary
     */
    hasN8nScaffold?: boolean;
    /**
     * Set by `WorkflowDiagram` when the Architecture Decision Records
     * feature is enabled at the diagram level (the `archDecisions` prop
     * is present — not undefined). When defined, each catalog-resolvable
     * dependency tile becomes a clickable button with a `?` hover badge;
     * clicking opens the side panel for THAT tool. The handler receives
     * the catalog id (kebab-case slug), already resolved by the tile
     * — non-catalog tools fall back to the static tile and never invoke
     * this callback. See spec § 10.1 + § 12 edge case for "Custom tool".
     */
    onToolClick?: (toolId: string) => void;
  },
  'input' | 'process' | 'output' | 'decision' | 'default'
>;

const nodeConfig = {
  input: {
    icon: LogIn,
    label: 'Input',
    badgeClass:
      'bg-node-badge-input-bg border border-node-badge-input-border text-node-badge-input-text',
  },
  process: {
    icon: Settings,
    label: 'Process',
    badgeClass:
      'bg-node-badge-process-bg border border-node-badge-process-border text-node-badge-process-text',
  },
  default: {
    icon: Settings,
    label: 'Process',
    badgeClass:
      'bg-node-badge-process-bg border border-node-badge-process-border text-node-badge-process-text',
  },
  output: {
    icon: LogOut,
    label: 'Output',
    badgeClass:
      'bg-node-badge-output-bg border border-node-badge-output-border text-node-badge-output-text',
  },
  decision: {
    icon: GitBranch,
    label: 'Decision',
    badgeClass:
      'bg-node-badge-decision-bg border border-node-badge-decision-border text-node-badge-decision-text',
  },
};

/**
 * Phase 6.1 — cap visible dependency tiles per primary. Beyond this number,
 * card height overflows ELK's PRIMARY_H_WITH_DEP estimate and the canvas
 * routes edges through the overflowing card. 8 fits comfortably; lift to 10
 * if the design system widens the card later.
 */
const MAX_VISIBLE_DEPS = 8;

/**
 * Overflow tile shown when a primary has more dependencies than
 * MAX_VISIBLE_DEPS. Displays "+N" with a tooltip enumerating the hidden
 * tool labels — info isn't dropped, just trimmed from the visual row.
 */
function DependencyOverflowTile({ hiddenLabels }: { hiddenLabels: string[] }) {
  const count = hiddenLabels.length;
  return (
    <Tooltip>
      <TooltipTrigger className="cursor-default">
        <span
          className="inline-flex size-7 items-center justify-center rounded-[6px] border border-border bg-card text-2xs font-medium text-muted-foreground"
          aria-label={`${count} more dependencies`}
        >
          +{count}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top">{hiddenLabels.join(', ')}</TooltipContent>
    </Tooltip>
  );
}

function DependencyLogoTile({
  toolLabel,
  slot,
  onToolClick,
}: {
  toolLabel: string;
  slot: WorkflowDependencySlotId;
  onToolClick?: (toolId: string) => void;
}) {
  const tool = useMemo(() => resolveToolMention(toolLabel), [toolLabel]);
  const displayName = tool?.displayName ?? toolLabel;
  const site = (tool?.website ?? '').trim();
  // Only catalog-resolvable tiles get the ADR affordance — custom
  // (non-catalog) tools fall back to the static tile (spec § 2 + § 12).
  const clickableId = onToolClick && tool ? tool.id : null;

  // Reuses the shared `<ToolLogo>` so the SAME tool's logo looks identical
  // across every section of the app (Recommended Tech Stack, Where-to-Build,
  // workflow dependency tiles). `proxied` is on because the workflow canvas
  // is captured by html-to-image for PNG export — cross-origin CDN images
  // can't be rasterized reliably, so we re-serve through `/api/logo`.
  const logo = (
    <ToolLogo
      websiteUrl={site}
      displayName={displayName}
      className="size-8 rounded-[6px] border border-border bg-card"
      proxied
    />
  );

  if (clickableId && onToolClick) {
    // Capture into a non-nullable local so TS doesn't lose narrowing
    // across the click handler closure.
    const click = onToolClick;
    // Clickable variant — wraps the logo in a button that opens the
    // ADR side panel for THIS tool. Hover affordance: a small `?`
    // badge appears in the top-right corner (spec § 10.1). The badge
    // uses `pointer-events-none` so clicks pass through to the button.
    // `stopPropagation` prevents React Flow's onNodeClick (which the
    // n8n flow uses on the outer card) from firing concurrently — a
    // primary card can have BOTH a tool tile (opens ADR panel) AND
    // n8n-on-card (opens scaffold modal), and we don't want both at
    // once.
    //
    // Base UI's TooltipTrigger renders a <button> by default and
    // accepts standard button props, so we put the click handler +
    // ARIA on it directly rather than nesting a child button (which
    // would produce a <button> inside a <button> — invalid HTML +
    // accessibility violation).
    return (
      <Tooltip>
        <TooltipTrigger
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            click(clickableId);
          }}
          aria-label={`${displayName}: see alternatives for this tool`}
          // `nodrag` tells React Flow to ignore this element for node
          // dragging — without it, grabbing the logo could start a
          // node drag instead of registering a click. The
          // `onMouseDown` / `onPointerDown` stopPropagation handlers
          // are the load-bearing part of "logo NEVER opens the n8n
          // modal": React Flow's `onNodeClick` fires off the
          // mousedown→mouseup pair on the outer node wrapper, so
          // stopping just `onClick` is too late (the node-click has
          // already been registered by mouseup time). Killing
          // propagation at the pointer/mouse-down phase prevents
          // React Flow from ever seeing this as a node interaction,
          // so only the ADR side panel opens — the n8n modal stays
          // closed even though the logo lives inside an n8n-clickable
          // card.
          className="nodrag group/tool relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-[6px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {logo}
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full',
              'border border-border bg-card text-[10px] font-semibold leading-none text-foreground shadow-[0px_1px_2px_rgba(0,0,0,0.06)]',
              'opacity-0 transition-opacity duration-150 motion-reduce:transition-none',
              'group-hover/tool:opacity-100 group-focus-visible/tool:opacity-100',
            )}
          >
            ?
          </span>
        </TooltipTrigger>
        <TooltipContent side="top">{displayName} — see alternatives</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger className="cursor-default">{logo}</TooltipTrigger>
      <TooltipContent side="top">{displayName}</TooltipContent>
    </Tooltip>
  );
}

function WorkflowBaseNodeInner({ data, type, dragging, selected }: NodeProps<WorkflowRfNode>) {
  const sub = typeof data.subtext === 'string' ? data.subtext.trim() : '';
  const slots = Array.isArray(data.dependencySlots) ? data.dependencySlots : [];
  const depTools = Array.isArray(data.dependencyTools) ? data.dependencyTools : [];
  const hasDeps = slots.length > 0;
  const showDependencyRow = depTools.length > 0 || hasDeps;
  const hasN8n = Boolean(data.hasN8nScaffold);
  const onToolClick = data.onToolClick;

  const config = nodeConfig[type as keyof typeof nodeConfig] || nodeConfig.process;
  const Icon = config.icon;

  const kind = type as keyof typeof nodeConfig;
  const isInput = kind === 'input';
  const isOutput = kind === 'output';
  const isProcessLike = kind === 'process' || kind === 'default';

  const renderFlowHandles = (): ReactNode => {
    const parts: ReactNode[] = [];

    const needsTargetN = isProcessLike || isOutput || isInput;
    const needsTargetE = isProcessLike || isInput;
    const needsTargetS = isProcessLike || isOutput || isInput;
    const needsTargetW = isProcessLike || isOutput;

    const needsSourceN = isProcessLike || isInput;
    const needsSourceE = isProcessLike || isInput;
    const needsSourceS = isProcessLike || isInput;
    const needsSourceW = isProcessLike;

    if (needsTargetN || needsSourceN) {
      parts.push(
        <WorkflowStackedHandles
          key="n"
          position={Position.Top}
          style={workflowHandleStyle('n')}
          targetId="flow-in-n"
          sourceId="flow-out-n"
          needTarget={needsTargetN}
          needSource={needsSourceN}
        />
      );
    }

    if (needsTargetE || needsSourceE) {
      parts.push(
        <WorkflowStackedHandles
          key="e"
          position={Position.Right}
          style={workflowHandleStyle('e')}
          targetId="flow-in-e"
          sourceId="flow-out-e"
          needTarget={needsTargetE}
          needSource={needsSourceE}
        />
      );
    }

    if (needsTargetS || needsSourceS) {
      parts.push(
        <WorkflowStackedHandles
          key="s"
          position={Position.Bottom}
          style={workflowHandleStyle('s')}
          targetId="flow-in-s"
          sourceId="flow-out-s"
          needTarget={needsTargetS}
          needSource={needsSourceS}
        />
      );
    }

    if (needsTargetW || needsSourceW) {
      parts.push(
        <WorkflowStackedHandles
          key="w"
          position={Position.Left}
          style={workflowHandleStyle('w')}
          targetId="flow-in-w"
          sourceId="flow-out-w"
          needTarget={needsTargetW}
          needSource={needsSourceW}
        />
      );
    }

    return <>{parts}</>;
  };

  return (
    <div
      className={cn(
        // Phase 7.4 — narrower card on mobile (≤sm) so a vertical-layout
        // diagram stops overflowing a 375px viewport. Desktop unchanged.
        // ELK uses the measured DOM size, so this CSS responsive class is
        // the single source of truth — no per-breakpoint constants needed
        // in the layout code.
        'relative w-[min(240px,100%)] min-w-[210px] sm:w-[min(280px,100%)] sm:min-w-[250px] overflow-visible rounded-[24px] border bg-muted dark:bg-surface-container px-1 pb-1 text-left shadow-none transition-colors',
        // When the primary has an n8n scaffold available: cursor + subtle
        // accent on the outer wrapper border. The React Flow `onNodeClick`
        // callback in WorkflowDiagram handles the actual click semantic.
        hasN8n
          ? 'cursor-pointer border-border hover:border-foreground/30'
          : 'border-border',
        // Drag affordance — when React Flow is mid-drag on this node,
        // pin the same accent border the n8n card uses on hover so the
        // user gets visual confirmation the node is "grabbed". Applies
        // to every node type (input/process/output/decision), not just
        // n8n-clickable ones. `selected` reuses the same treatment so
        // a click-selected node also reads as "this is the active one".
        (dragging || selected) && 'border-foreground/60',
      )}
      // ARIA: announce the trigger to screen readers when clickable.
      role={hasN8n ? 'button' : undefined}
      aria-label={hasN8n ? `${data.label}. Click to view n8n scaffold.` : undefined}
      // Data-attribute hook for the focus-visible ring rule in globals.css.
      // Lets us add the keyboard-only focus ring to React Flow node WRAPPERS
      // (which we can't target by hasN8nScaffold directly) via the `:has()`
      // descendant selector.
      data-n8n-clickable={hasN8n ? 'true' : undefined}
    >
      <div className="flex w-full items-center justify-between gap-2 px-3 py-2">
        <div
          className={cn(
            'inline-flex items-center gap-1 rounded-2xl py-0.5 pl-1.5 pr-2 text-left text-xs font-medium tracking-normal',
            config.badgeClass
          )}
        >
          <Icon className="size-3 shrink-0" strokeWidth={2} aria-hidden />
          {config.label}
        </div>

        {/* n8n-scaffold badge — visual indicator that this card is clickable.
            Renders only when the diagram says n8n is enabled for this
            primary. Tooltip explains the affordance on hover. */}
        {hasN8n && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger className="cursor-pointer">
                <span
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-1.5 py-0.5 text-2xs font-medium text-foreground shadow-[0px_1px_2px_rgba(0,0,0,0.04)]"
                  aria-hidden
                >
                  <Zap className="size-3" strokeWidth={2.25} />
                  n8n
                </span>
              </TooltipTrigger>
              <TooltipContent side="top">Click to view n8n scaffold</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>

      <div
        className={cn(
          'flex w-full flex-col rounded-[20px] border border-border bg-card text-left shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]',
          showDependencyRow ? 'gap-3 p-4' : 'gap-0 p-4'
        )}
      >
        <div className="flex min-h-0 flex-col items-start gap-1.5 text-left">
          <div className="text-left text-sm font-semibold leading-5 tracking-normal text-foreground">
            {data.label}
          </div>
          {sub ? (
            <div className="text-left text-xs font-medium leading-4 text-muted-foreground">
              {sub}
            </div>
          ) : null}
        </div>

        {showDependencyRow ? (
          <>
            <div className="flex w-full items-center gap-0">
              <div className="h-px flex-1 bg-border" aria-hidden />
            </div>
            <div className="flex flex-col items-start gap-2 text-left">
              <p className="text-left text-xs font-medium leading-4 text-muted-foreground">Dependencies</p>
              {depTools.length > 0 ? (
                <TooltipProvider>
                  <div className="flex flex-wrap justify-start gap-2">
                    {/*
                      Phase 6.1 — cap visible dependency tiles at MAX_VISIBLE_DEPS.
                      Past this number the card height overflows PRIMARY_H_WITH_DEP
                      (228px) and breaks ELK's size estimate, which makes downstream
                      edge routing crash through the overflowing card. The "+N more"
                      tile is a Tooltip trigger that lists every hidden dep so the
                      info isn't lost — just trimmed from the visual tile row.
                    */}
                    {depTools.slice(0, MAX_VISIBLE_DEPS).map((d, i) => (
                      <DependencyLogoTile
                        // Multiple deps can share a slot (e.g. two "storage"
                        // tools backing the same step), so the slot alone
                        // collides. Compound with index for uniqueness.
                        key={`${d.slot}-${d.label}-${i}`}
                        toolLabel={d.label}
                        slot={d.slot}
                        onToolClick={onToolClick}
                      />
                    ))}
                    {depTools.length > MAX_VISIBLE_DEPS ? (
                      <DependencyOverflowTile
                        hiddenLabels={depTools.slice(MAX_VISIBLE_DEPS).map((d) => d.label)}
                      />
                    ) : null}
                  </div>
                </TooltipProvider>
              ) : (
                <div className="flex flex-wrap justify-start gap-1">
                  {slots.slice(0, MAX_VISIBLE_DEPS).map((slot, i) => (
                    <span
                      // The same slot can recur within a primary's incoming
                      // deps (multiple "storage" / "other" tools); pair with
                      // index so the keys stay unique.
                      key={`${slot}-${i}`}
                      className="rounded bg-muted px-1.5 py-0.5 text-2xs capitalize text-muted-foreground"
                    >
                      {slot}
                    </span>
                  ))}
                  {slots.length > MAX_VISIBLE_DEPS ? (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-2xs text-muted-foreground">
                      +{slots.length - MAX_VISIBLE_DEPS}
                    </span>
                  ) : null}
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>

      {renderFlowHandles()}
    </div>
  );
}

export const WorkflowBaseNode = memo(WorkflowBaseNodeInner);
WorkflowBaseNode.displayName = 'WorkflowBaseNode';

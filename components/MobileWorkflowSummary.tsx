'use client';

/**
 * Mobile-only fallback for the Workflow tab.
 *
 * The full React Flow canvas (`<WorkflowDiagram />`) is heavy: 200KB+ of
 * client JS for ELK + framer-motion + the dot-grid background, pinch-
 * to-zoom + node-drag UX that doesn't translate well to a 375px
 * viewport. Rather than ship a degraded React Flow experience to mobile
 * users, this component renders the same `WorkflowGraph` as a vertical
 * text-only summary — fast, readable on a phone, and accessibility-
 * friendly.
 *
 * Layout:
 *   1. Primary nodes in execution order (numbered cards)
 *   2. Each card: label + subtext + the tools that fire at that step
 *   3. Decision nodes: branch labels rendered inline
 *
 * Strategy in ResultTabs: rendered alongside `<WorkflowDiagram />`, the
 * outer wrapper toggles via Tailwind's `lg:` breakpoint — this
 * component shows on `< lg`, the canvas shows on `>= lg`. Both
 * components subscribe to the same `workflow_json` prop so they render
 * the same content; no logic forks. The canvas is ALWAYS mounted on
 * desktop, so the React Flow client bundle is downloaded for desktop
 * users only on the first workflow tab render — exactly the prior
 * behaviour.
 */

import { ArrowDown, Diamond } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { WorkflowGraph, WorkflowNode } from '@/lib/types';

interface MobileWorkflowSummaryProps {
  workflowGraph: WorkflowGraph;
  className?: string;
}

export function MobileWorkflowSummary({ workflowGraph, className }: MobileWorkflowSummaryProps) {
  // Walk the graph in execution order. Primaries (role === 'primary' OR
  // role === undefined for legacy) make up the spine; tools (role ===
  // 'tool') are dependencies attached to a specific primary via a
  // `kind: 'dependency'` edge.
  const primaries: WorkflowNode[] = workflowGraph.nodes.filter(
    (n) => (n.role ?? 'primary') === 'primary',
  );

  const toolsByPrimary = collectToolsByPrimary(workflowGraph);
  const branchesByDecision = collectBranchesByDecision(workflowGraph);

  if (primaries.length === 0) {
    return (
      <div className={cn('flex h-full items-center justify-center text-sm text-muted-foreground', className)}>
        No workflow steps to display.
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col gap-3 px-4 py-6', className)}>
      <header className="space-y-1 pb-2">
        <h2 className="text-base font-semibold text-foreground">Workflow steps</h2>
        <p className="text-xs text-muted-foreground">
          Text view shown on mobile. Open on desktop for the interactive diagram.
        </p>
      </header>

      <ol className="flex flex-col gap-2" aria-label="Workflow execution order">
        {primaries.map((node, index) => {
          const tools = toolsByPrimary.get(node.id) ?? [];
          const branches = branchesByDecision.get(node.id) ?? [];
          const isDecision = node.type === 'decision';
          const isLast = index === primaries.length - 1;

          return (
            <li key={node.id} className="flex flex-col items-stretch gap-2">
              <article
                className={cn(
                  'rounded-2xl border border-border bg-card p-4',
                  'shadow-[0px_1px_4px_0px_rgba(0,0,0,0.04)]',
                )}
              >
                <div className="flex items-start gap-3">
                  {/* Step number badge — visually anchors the step in the chain.
                      Decision nodes use the semantic warning tokens so the
                      badge follows the design system (also see Badge variant
                      'Warning' in components/ui/badge.tsx). */}
                  <div
                    className={cn(
                      'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-medium',
                      isDecision
                        ? 'bg-status-warning-bg text-status-warning-text'
                        : 'bg-muted text-foreground',
                    )}
                    aria-hidden
                  >
                    {isDecision ? <Diamond className="size-3.5" /> : index + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-medium leading-5 text-foreground">
                      {node.data.label}
                      {isDecision && (
                        <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                          (decision)
                        </span>
                      )}
                    </h3>
                    {node.data.subtext && (
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        {node.data.subtext}
                      </p>
                    )}
                  </div>
                </div>

                {/* Tools attached to this step (dependency edges, deduplicated by tool id) */}
                {tools.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {tools.map((tool) => (
                      <span
                        key={tool.id}
                        className="rounded-md border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-medium leading-4 text-foreground"
                      >
                        {tool.data.label}
                      </span>
                    ))}
                  </div>
                )}

                {/* Decision branch labels — semantic ("Paid"/"Free" etc.) */}
                {isDecision && branches.length > 0 && (
                  <div className="mt-3 grid gap-1 text-xs">
                    {branches.map((b) => (
                      <div
                        key={b.edgeId}
                        className="flex items-center gap-1.5 text-muted-foreground"
                      >
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-foreground">
                          {b.label || 'Yes'}
                        </span>
                        <span>→ {b.targetLabel}</span>
                      </div>
                    ))}
                  </div>
                )}
              </article>

              {/* Connector arrow between primary steps; suppressed after the last step */}
              {!isLast && (
                <div className="flex justify-center" aria-hidden>
                  <ArrowDown className="size-4 text-muted-foreground/60" />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Graph helpers — derive secondary structures the renderer above iterates over.
// All pure; no React state.
// ─────────────────────────────────────────────────────────────────────────────

function collectToolsByPrimary(graph: WorkflowGraph): Map<string, WorkflowNode[]> {
  const toolById = new Map<string, WorkflowNode>();
  for (const node of graph.nodes) {
    if (node.role === 'tool') toolById.set(node.id, node);
  }

  // Dependency edges go tool → primary. Iterate edges, group tool nodes by
  // the primary they fire on. De-dup so a tool wired to N steps still
  // shows once per step (Map per-step + Set guard inside).
  const out = new Map<string, WorkflowNode[]>();
  for (const edge of graph.edges) {
    if ((edge.kind ?? 'flow') !== 'dependency') continue;
    const tool = toolById.get(edge.source);
    if (!tool) continue;
    const bucket = out.get(edge.target);
    if (!bucket) {
      out.set(edge.target, [tool]);
      continue;
    }
    if (!bucket.some((t) => t.id === tool.id)) bucket.push(tool);
  }
  return out;
}

type DecisionBranch = {
  edgeId: string;
  label: string | null;
  targetLabel: string;
};

function collectBranchesByDecision(graph: WorkflowGraph): Map<string, DecisionBranch[]> {
  const labelById = new Map<string, string>();
  for (const node of graph.nodes) labelById.set(node.id, node.data.label);

  // Outgoing flow edges from decision nodes carry the branch labels
  // ("Paid"/"Free", "Yes"/"No", etc.). Show both branches per decision.
  const decisionIds = new Set(
    graph.nodes.filter((n) => n.type === 'decision').map((n) => n.id),
  );
  const out = new Map<string, DecisionBranch[]>();
  for (const edge of graph.edges) {
    if ((edge.kind ?? 'flow') !== 'flow') continue;
    if (!decisionIds.has(edge.source)) continue;
    const targetLabel = labelById.get(edge.target) ?? edge.target;
    const branch: DecisionBranch = {
      edgeId: edge.id,
      label: edge.label ?? null,
      targetLabel,
    };
    const bucket = out.get(edge.source);
    if (!bucket) {
      out.set(edge.source, [branch]);
    } else {
      bucket.push(branch);
    }
  }
  return out;
}

/**
 * Converts a WorkflowGraph into an ELK JSON graph for the layered layout algorithm.
 *
 * Strategy:
 *  - Phase 1 (ELK): Only PRIMARY nodes enter the ELK graph. ELK computes X/Y positions
 *    using real measured dimensions supplied by the caller.
 *  - Tool/dependency nodes are not laid out in ELK; dependency tools appear inside primary cards only.
 */

import type { WorkflowGraph, WorkflowEdge } from '@/lib/types';
import { normalizeDependencySlot } from '@/lib/workflow-contract';
import type { WorkflowDependencySlotId } from '@/lib/workflow-contract';
import {
  buildPrimaryNodePorts,
  ELK_LAYOUT_OPTIONS,
  PRIMARY_W,
  PRIMARY_H_NO_DEP,
  PRIMARY_H_WITH_DEP,
  DECISION_W,
  DECISION_H,
  type ElkPortDef,
} from './elk-port-utils';

// ── Minimal ELK JSON types (avoids importing from elkjs directly) ──────────────────────────

export type ElkNodeDef = {
  id: string;
  width: number;
  height: number;
  ports?: ElkPortDef[];
  layoutOptions?: Record<string, string>;
};

export type ElkEdgeDef = {
  id: string;
  sources: string[];
  targets: string[];
  labels?: { text: string }[];
};

export type ElkGraph = {
  id: string;
  layoutOptions: Record<string, string>;
  children: ElkNodeDef[];
  edges: ElkEdgeDef[];
};

export type ElkPosition = { id: string; x: number; y: number; width: number; height: number };

// ── Helpers ────────────────────────────────────────────────────────────────────────────────

function isPrimaryNode(n: { role?: string }): boolean {
  return n.role !== 'tool';
}

/** Detect alt-branch edges by label convention: "No", "Free", "Fail", "Paywall", "Reject" */
function isAltBranchEdge(e: WorkflowEdge): boolean {
  return (
    e.label != null &&
    /^(no|free|fail|paywall|reject|denied|else)/i.test(e.label.trim())
  );
}

/**
 * Phase 7.6 — emerge-side rotation for decision nodes with 2+ alt branches.
 *
 * Before this, every alt edge from a decision node routed through the
 * same port (SOUTH-OUT in RIGHT layout, EAST-OUT in DOWN). With 3 alt
 * branches that single port had three edges fighting for the same exit
 * angle; ELK couldn't spread them and the user saw three overlapping
 * arrows.
 *
 * Two improvements:
 *   1. Per-decision counter assigns each alt branch a unique emerge side
 *      from a rotation list.
 *   2. The list is direction-aware so we never collide with the main
 *      flow's used sides.
 *
 * The "in" port on the TARGET stays the same as before — only the
 * source's emerge side rotates. ELK + the React Flow handle resolver
 * pick the matching in-port from the available cardinal sides on the
 * target node.
 */
function altEmergeSidesFor(direction: 'RIGHT' | 'DOWN'): ReadonlyArray<'n' | 's' | 'e' | 'w'> {
  // RIGHT layout main flow uses EAST-out / WEST-in. Free sides for alts: SOUTH, NORTH, WEST.
  // DOWN layout main flow uses SOUTH-out / NORTH-in. Free sides for alts: EAST, WEST, NORTH.
  return direction === 'DOWN'
    ? ['e', 'w', 'n'] // east → west → north
    : ['s', 'n', 'w']; // south → north → west
}

/**
 * Pair each emerge side with the IN-port handle on the target so React
 * Flow renders a connected line. Mirrors the cardinal handle ids declared
 * in `buildPrimaryNodePorts` (e.g. `flow-out-s` ↔ `flow-in-n`).
 */
function altInPortFor(side: 'n' | 's' | 'e' | 'w'): string {
  switch (side) {
    case 's': return 'flow-in-n';
    case 'n': return 'flow-in-s';
    case 'e': return 'flow-in-w';
    case 'w': return 'flow-in-e';
  }
}

// ── Main export ────────────────────────────────────────────────────────────────────────────

/**
 * Build the ELK JSON graph from a WorkflowGraph.
 *
 * @param graph         The workflow graph (primary + tool nodes + edges)
 * @param measuredSizes Map of nodeId → real DOM dimensions from React Flow `node.measured`
 */
export function buildElkGraph(
  graph: WorkflowGraph,
  measuredSizes: Map<string, { width: number; height: number }>,
  direction: 'RIGHT' | 'DOWN' = 'RIGHT'
): ElkGraph {
  const primaryNodes = graph.nodes.filter(isPrimaryNode);
  const primaryIds = new Set(primaryNodes.map((n) => n.id));

  // Build dep-slot index: primaryId → unique incoming slots
  const slotsById = new Map<string, Set<WorkflowDependencySlotId>>();
  for (const e of graph.edges) {
    if (e.kind !== 'dependency') continue;
    if (!primaryIds.has(e.target)) continue;
    const set = slotsById.get(e.target) ?? new Set<WorkflowDependencySlotId>();
    set.add(normalizeDependencySlot(e.dependency_slot ?? undefined));
    slotsById.set(e.target, set);
  }

  // Build ELK children (primary nodes only)
  const elkChildren: ElkNodeDef[] = primaryNodes.map((n) => {
    const isDecision = n.type === 'decision';
    const slots = [...(slotsById.get(n.id) ?? new Set<WorkflowDependencySlotId>())];

    // Use real DOM measurements; fall back to design-system defaults
    const measured = measuredSizes.get(n.id);
    const width = measured?.width ?? (isDecision ? DECISION_W : PRIMARY_W);
    const height =
      measured?.height ??
      (isDecision ? DECISION_H : slots.length > 0 ? PRIMARY_H_WITH_DEP : PRIMARY_H_NO_DEP);

    return {
      id: n.id,
      width,
      height,
      ports: buildPrimaryNodePorts(n.id, isDecision),
      layoutOptions: { portConstraints: 'FIXED_SIDE' },
    };
  });

  // Build layout options, swapping direction + spacing for mobile vertical layout.
  //
  // Note: ELK's built-in `wrapping.strategy=SINGLE_EDGE` (the natural fit for
  // the hybrid snake-back layout in `docs/text-workflow-audit-06-2026.md`
  // §Workflow.2) collapses our graph into stacked-on-one-point nodes because
  // it conflicts with the FIXED_SIDE port constraints we need for the
  // cardinal flow-in/out handles. Switching ports to FIXED_ORDER or FREE
  // breaks the post-ELK `resolveBundledFlowEdgeHandles` reassignment.
  // For now we ship tight single-row layout in RIGHT direction; users can
  // pan horizontally for long chains. A follow-up will implement snake-back
  // as a post-ELK position transform rather than via ELK's wrap option.
  const layoutOptions: Record<string, string> =
    direction === 'DOWN'
      ? {
          ...ELK_LAYOUT_OPTIONS,
          'elk.direction': 'DOWN',
          'elk.layered.spacing.nodeNodeBetweenLayers': '60',
          'elk.spacing.nodeNode': '30',
        }
      : { ...ELK_LAYOUT_OPTIONS };

  // Phase 7.6 — track how many alt branches each decision node has
  // already emitted so the 2nd, 3rd, ... rotate through distinct
  // emerge sides instead of stacking on one port.
  const decisionIds = new Set(
    primaryNodes.filter((n) => n.type === 'decision').map((n) => n.id),
  );
  const altRotationBySource = new Map<string, number>();
  const altSides = altEmergeSidesFor(direction);

  // For vertical (DOWN) layout, main flow edges connect SOUTH→NORTH
  const elkEdges: ElkEdgeDef[] = graph.edges
    .filter((e) => e.kind === 'flow' && primaryIds.has(e.source) && primaryIds.has(e.target))
    .map((e) => {
      const isAlt = isAltBranchEdge(e);

      // Decision-node alt branches rotate through the free cardinal sides
      // (per altEmergeSidesFor). Non-decision alts and main-flow edges
      // keep the original SOUTH/EAST split.
      if (isAlt && decisionIds.has(e.source)) {
        const k = altRotationBySource.get(e.source) ?? 0;
        altRotationBySource.set(e.source, k + 1);
        const side = altSides[k % altSides.length];
        return {
          id: e.id,
          sources: [`${e.source}:flow-out-${side}`],
          targets: [`${e.target}:${altInPortFor(side)}`],
          labels: e.label ? [{ text: e.label }] : undefined,
        };
      }

      if (direction === 'DOWN') {
        // vertical: main flow SOUTH→NORTH, alt branches EAST→WEST
        return {
          id: e.id,
          sources: [`${e.source}:${isAlt ? 'flow-out-e' : 'flow-out-s'}`],
          targets: [`${e.target}:${isAlt ? 'flow-in-w' : 'flow-in-n'}`],
          labels: e.label ? [{ text: e.label }] : undefined,
        };
      }
      // horizontal (RIGHT): main flow EAST→WEST, alt branches SOUTH→NORTH
      return {
        id: e.id,
        sources: [`${e.source}:${isAlt ? 'flow-out-s' : 'flow-out-e'}`],
        targets: [`${e.target}:${isAlt ? 'flow-in-n' : 'flow-in-w'}`],
        labels: e.label ? [{ text: e.label }] : undefined,
      };
    });

  return {
    id: 'root',
    layoutOptions,
    children: elkChildren,
    edges: elkEdges,
  };
}

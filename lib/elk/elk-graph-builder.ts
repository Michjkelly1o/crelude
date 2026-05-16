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

// ── Main export ────────────────────────────────────────────────────────────────────────────

/**
 * Build the ELK JSON graph from a WorkflowGraph.
 *
 * @param graph         The workflow graph (primary + tool nodes + edges)
 * @param measuredSizes Map of nodeId → real DOM dimensions from React Flow `node.measured`
 */
export function buildElkGraph(
  graph: WorkflowGraph,
  measuredSizes: Map<string, { width: number; height: number }>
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

  // Build ELK edges (flow edges between primary nodes only)
  const elkEdges: ElkEdgeDef[] = graph.edges
    .filter((e) => e.kind === 'flow' && primaryIds.has(e.source) && primaryIds.has(e.target))
    .map((e) => {
      const srcPort = isAltBranchEdge(e)
        ? `${e.source}:flow-out-s`
        : `${e.source}:flow-out-e`;
      return {
        id: e.id,
        sources: [srcPort],
        targets: [`${e.target}:flow-in-w`],
        labels: e.label ? [{ text: e.label }] : undefined,
      };
    });

  return {
    id: 'root',
    layoutOptions: { ...ELK_LAYOUT_OPTIONS },
    children: elkChildren,
    edges: elkEdges,
  };
}

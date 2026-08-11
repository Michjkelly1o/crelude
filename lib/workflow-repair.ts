/**
 * Ensures every workflow `tool` node has at least one `dependency` edge to a primary
 * so the React Flow layout never leaves vendor nodes visually disconnected.
 *
 * Phase 7.3 — also detects and breaks circular dependencies in the
 * primary→primary flow graph. ELK can't lay out a cycle cleanly; it
 * routes the edges as an opaque pretzel that the user reads as a
 * broken diagram. We break the back-edge of any cycle we find and
 * emit a console warning so the LLM regression is visible without
 * blocking the user.
 */

import type { WorkflowDependencySlotId } from '@/lib/workflow-contract';
import type { WorkflowEdge, WorkflowGraph, WorkflowNode } from '@/lib/types';

function isToolNode(n: WorkflowNode): boolean {
  return n.role === 'tool';
}

function pickFallbackPrimary(graph: WorkflowGraph): string | null {
  const primaries = graph.nodes.filter((n) => !isToolNode(n));
  if (!primaries.length) return null;

  const primaryIds = new Set(primaries.map((p) => p.id));
  const flowEdges = graph.edges.filter((e) => {
    const k = e.kind ?? 'flow';
    return k === 'flow' && primaryIds.has(e.source) && primaryIds.has(e.target);
  });

  const input = primaries.find((p) => p.type === 'input');
  if (input) return input.id;

  const incoming = new Set<string>();
  for (const e of flowEdges) {
    incoming.add(e.target);
  }

  const head = primaries.find((p) => !incoming.has(p.id));
  return head?.id ?? primaries[0].id;
}

/** Must stay within `workflowGraphSchema` edge cap after repair (cap is 75). */
const MAX_GRAPH_EDGES = 75;

/**
 * DFS-based cycle detector over the primary→primary flow subgraph.
 * Returns the FIRST back-edge it finds (the edge that, if removed, breaks
 * the cycle that contains it), or `null` if the subgraph is acyclic.
 *
 * Phase 7.3. The pipeline's `enforceArchitecturalOrder` already emits a
 * topologically clean plan, but Step C occasionally emits a flow edge
 * back to an earlier step ("re-process"-style loops) that ELK can't
 * route. Removing the back-edge keeps the rest of the graph intact;
 * removing the WHOLE cycle would silently delete valid forward edges.
 */
function findFlowCycleBackEdge(graph: WorkflowGraph): WorkflowEdge | null {
  const primaryIds = new Set(graph.nodes.filter((n) => !isToolNode(n)).map((n) => n.id));
  if (primaryIds.size === 0) return null;

  // Adjacency list of flow edges only (primary → primary).
  const outEdges = new Map<string, WorkflowEdge[]>();
  for (const e of graph.edges) {
    const kind = e.kind ?? 'flow';
    if (kind !== 'flow') continue;
    if (!primaryIds.has(e.source) || !primaryIds.has(e.target)) continue;
    const list = outEdges.get(e.source) ?? [];
    list.push(e);
    outEdges.set(e.source, list);
  }

  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color = new Map<string, number>();
  for (const id of primaryIds) color.set(id, WHITE);

  let backEdge: WorkflowEdge | null = null;

  const visit = (nodeId: string): void => {
    if (backEdge) return;
    color.set(nodeId, GRAY);
    for (const e of outEdges.get(nodeId) ?? []) {
      if (backEdge) return;
      const c = color.get(e.target) ?? WHITE;
      if (c === GRAY) {
        // The current edge closes a cycle — that's the back-edge to drop.
        backEdge = e;
        return;
      }
      if (c === WHITE) visit(e.target);
    }
    color.set(nodeId, BLACK);
  };

  for (const id of primaryIds) {
    if (backEdge) break;
    if ((color.get(id) ?? WHITE) === WHITE) visit(id);
  }

  return backEdge;
}

/**
 * Break the FIRST detected cycle in the primary→primary flow subgraph.
 * Iterative — a graph with multiple disjoint cycles gets all of them
 * broken, one back-edge per pass, capped at 8 cycles to avoid an
 * O(n²) wall when the LLM emits something pathological.
 */
function breakFlowCycles(graph: WorkflowGraph): WorkflowGraph {
  let working = graph;
  for (let i = 0; i < 8; i++) {
    const back = findFlowCycleBackEdge(working);
    if (!back) return working;
    console.warn(
      `[workflow-repair] circular flow detected; removing back-edge ${back.source}→${back.target} (id=${back.id}) so ELK can route the rest of the graph`,
    );
    working = {
      ...working,
      edges: working.edges.filter((e) => e.id !== back.id),
    };
  }
  console.warn(
    '[workflow-repair] hit the 8-cycle cap; graph may still have residual cycles — investigate Step C output',
  );
  return working;
}

export function repairWorkflowGraph(graph: WorkflowGraph): WorkflowGraph {
  if (!graph?.nodes?.length) return graph;

  // Phase 7.3 — break any primary→primary cycles BEFORE the rest of the
  // repair runs. Downstream callers (the orphan-tool linker below + the
  // post-Step-C `enforceFlowEdges`) assume an acyclic flow graph; running
  // them against a cycle produces inconsistent edge sets.
  const acyclic = breakFlowCycles(graph);

  const byId = new Map(acyclic.nodes.map((n) => [n.id, n]));
  const primaryIds = new Set(
    acyclic.nodes.filter((n) => !isToolNode(n)).map((n) => n.id)
  );
  const toolNodes = acyclic.nodes.filter((n) => isToolNode(n));
  if (!toolNodes.length) return acyclic;

  const edges = [...acyclic.edges];
  const edgeIdTaken = new Set(edges.map((e) => e.id));

  const toolHasDependencyOut = new Set<string>();
  for (const e of edges) {
    const k = e.kind ?? 'flow';
    if (k !== 'dependency') continue;
    const src = byId.get(e.source);
    const tgt = byId.get(e.target);
    if (!src || !tgt || !isToolNode(src)) continue;
    if (!primaryIds.has(e.target)) continue;
    toolHasDependencyOut.add(e.source);
  }

  const missing = toolNodes.filter((t) => !toolHasDependencyOut.has(t.id));
  if (!missing.length) return acyclic;

  const fallbackPrimary = pickFallbackPrimary(acyclic);
  if (!fallbackPrimary || !primaryIds.has(fallbackPrimary)) return acyclic;

  let room = Math.max(0, MAX_GRAPH_EDGES - edges.length);
  for (const t of missing) {
    if (room <= 0) break;
    let id = `repair-dep-${t.id}-${fallbackPrimary}`;
    let n = 0;
    while (edgeIdTaken.has(id)) {
      n += 1;
      id = `repair-dep-${t.id}-${fallbackPrimary}-${n}`;
    }
    edgeIdTaken.add(id);
    const edge: WorkflowEdge = {
      id,
      source: t.id,
      target: fallbackPrimary,
      animated: false,
      label: null,
      kind: 'dependency',
      dependency_slot: 'other' as WorkflowDependencySlotId,
    };
    edges.push(edge);
    room -= 1;
  }

  return { ...acyclic, edges };
}

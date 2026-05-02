/**
 * Ensures every workflow `tool` node has at least one `dependency` edge to a primary
 * so the React Flow layout never leaves vendor nodes visually disconnected.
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

export function repairWorkflowGraph(graph: WorkflowGraph): WorkflowGraph {
  if (!graph?.nodes?.length) return graph;

  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const primaryIds = new Set(
    graph.nodes.filter((n) => !isToolNode(n)).map((n) => n.id)
  );
  const toolNodes = graph.nodes.filter((n) => isToolNode(n));
  if (!toolNodes.length) return graph;

  const edges = [...graph.edges];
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
  if (!missing.length) return graph;

  const fallbackPrimary = pickFallbackPrimary(graph);
  if (!fallbackPrimary || !primaryIds.has(fallbackPrimary)) return graph;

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

  return { ...graph, edges };
}

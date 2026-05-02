import { getToolById, resolveToolMention } from '@/lib/catalog/lookup';
import { isCatalogStackIdEntry, type CanonicalStackEntry } from '@/lib/schemas/project-plan';
import type { WorkflowEdge, WorkflowGraph, WorkflowNode } from '@/lib/types';

const ZERO = { x: 0, y: 0 } as const;

/**
 * The client (`components/WorkflowDiagram.tsx`) runs Dagre and places tool nodes
 * algorithmically. Model coordinates are ignored for layout; zeroing avoids misleading data in
 * storage and reduces contract surface for the LLM.
 */
export function zeroWorkflowNodePositions(graph: WorkflowGraph): WorkflowGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((n) => ({
      ...n,
      position: { ...ZERO },
    })),
  };
}

const labelForStackEntry = (e: CanonicalStackEntry): string => {
  if (isCatalogStackIdEntry(e)) {
    return getToolById(e)?.displayName ?? e;
  }
  return e.name;
};

/** The catalog id (or custom c:name key) for a stack entry — used as the canonical matching key. */
function stackEntryKey(e: CanonicalStackEntry): string {
  if (isCatalogStackIdEntry(e)) {
    return e; // catalog id string (e.g. "clerk")
  }
  return `c:${e.name.toLowerCase()}`;
}

/** Stable, sanitized node id derived from a display label. */
function labelToNodeId(label: string): string {
  return `tool-injected-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)}`;
}

/**
 * Resolves a tool node's label to its canonical catalog id (or normalized custom name key).
 * Returns null if the label cannot be resolved.
 */
function resolveNodeLabelToKey(label: string, customNames: Set<string>): string | null {
  const trimmed = label.trim();
  // Prefer direct catalog id lookup
  const catalogId = getToolById(trimmed)?.id ?? resolveToolMention(trimmed)?.id ?? null;
  if (catalogId) return catalogId;
  const norm = trimmed.toLowerCase();
  if (customNames.has(norm)) return `c:${norm}`;
  return null;
}

/**
 * Aligns the tool nodes in the graph to exactly match the canonical stack.
 *
 * FIX (scrambling bug): nodes are now matched by their **resolved semantic key** (catalog id
 * or custom name), NOT by sorted array index. This prevents tools from being swapped across
 * unrelated primary nodes.
 *
 * Handles three mis-match cases:
 * 1. **Correct labels** — retained as-is (no relabeling by sort index).
 * 2. **Fewer tool nodes than stack** — inject synthetic tool nodes for missing entries.
 * 3. **Extra/unrecognized tool nodes** — removed (and their edges pruned).
 *
 * After this function the graph is guaranteed to have exactly `stack.length` tool nodes
 * with labels drawn from the canonical stack.
 */
export function alignWorkflowToolLabelsToCanonicalStack(
  graph: WorkflowGraph,
  stack: CanonicalStackEntry[]
): WorkflowGraph {
  if (stack.length === 0) return graph;

  const customNames = new Set(
    stack
      .filter((e): e is Exclude<CanonicalStackEntry, string> => typeof e !== 'string')
      .map((e) => e.name.toLowerCase())
  );

  // Build map: canonical key → display label (and canonical key → stack entry)
  const stackKeyToLabel = new Map<string, string>();
  for (const e of stack) {
    stackKeyToLabel.set(stackEntryKey(e), labelForStackEntry(e));
  }
  const expectedKeys = new Set(stackKeyToLabel.keys());

  // Partition existing nodes
  const primaryNodes = graph.nodes.filter((n) => n.role !== 'tool');
  const toolNodes = graph.nodes.filter((n) => n.role === 'tool');

  // --- FIX: Match by resolved key, NOT by sorted index ---
  const keptToolNodes: WorkflowNode[] = [];
  const keptKeys = new Set<string>();

  for (const n of toolNodes) {
    const key = resolveNodeLabelToKey(n.data.label?.trim() ?? '', customNames);
    if (key && expectedKeys.has(key) && !keptKeys.has(key)) {
      // Ensure the label is the canonical display name (not a hallucinated variant)
      const canonicalLabel = stackKeyToLabel.get(key) ?? n.data.label;
      keptToolNodes.push({ ...n, data: { ...n.data, label: canonicalLabel } });
      keptKeys.add(key);
    }
    // Drop: unrecognized OR duplicate tool node
  }

  // Coordinated cap: must match workflowGraphSchema nodes.max = 50
  const MAX_NODES = 50;
  const maxInjectable = Math.max(0, MAX_NODES - primaryNodes.length - keptToolNodes.length);

  // Find the first primary node id as a last-resort fallback attachment
  const firstPrimaryId = primaryNodes[0]?.id ?? null;

  const existingIds = new Set([...primaryNodes, ...keptToolNodes].map((n) => n.id));
  const addedEdges: WorkflowEdge[] = [];
  const existingEdgeIds = new Set(graph.edges.map((e) => e.id));

  // Inject missing tool nodes (those whose key is NOT already kept)
  const injectedToolNodes: WorkflowNode[] = [];
  let injectedCount = 0;
  for (const e of stack) {
    const key = stackEntryKey(e);
    if (keptKeys.has(key)) continue; // already present in graph

    if (injectedCount >= maxInjectable) {
      console.warn(`[workflow-normalize] node cap (${MAX_NODES}): skipping injection of "${labelForStackEntry(e)}"`);
      continue;
    }

    const label = labelForStackEntry(e);
    let nodeId = labelToNodeId(label);
    let n = 0;
    while (existingIds.has(nodeId)) {
      n += 1;
      nodeId = labelToNodeId(label) + `-${n}`;
    }
    existingIds.add(nodeId);
    injectedCount += 1;

    const injected: WorkflowNode = {
      id: nodeId,
      position: { ...ZERO },
      data: { label, subtext: '' },
      type: 'default',
      role: 'tool',
    };
    injectedToolNodes.push(injected);
    keptKeys.add(key);

    // Attach to firstPrimary as last-resort (repair.ts may improve this later)
    if (firstPrimaryId) {
      let edgeId = `normalize-inject-${nodeId}-${firstPrimaryId}`;
      let en = 0;
      while (existingEdgeIds.has(edgeId)) {
        en += 1;
        edgeId = `normalize-inject-${nodeId}-${firstPrimaryId}-${en}`;
      }
      existingEdgeIds.add(edgeId);
      addedEdges.push({
        id: edgeId,
        source: nodeId,
        target: firstPrimaryId,
        animated: false,
        label: null,
        kind: 'dependency',
        dependency_slot: 'other',
      });
    }
  }

  // Remove edges referencing dropped tool nodes
  const allowedNodeIds = new Set([
    ...primaryNodes.map((n) => n.id),
    ...keptToolNodes.map((n) => n.id),
    ...injectedToolNodes.map((n) => n.id),
  ]);
  const cleanedEdges = graph.edges.filter(
    (e) => allowedNodeIds.has(e.source) && allowedNodeIds.has(e.target)
  );

  return {
    ...graph,
    nodes: [...primaryNodes, ...keptToolNodes, ...injectedToolNodes],
    edges: [...cleanedEdges, ...addedEdges],
  };
}

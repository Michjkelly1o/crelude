'use client';

import { useEffect, useMemo } from 'react';
import { useTheme } from 'next-themes';
import {
  ReactFlow,
  Background,
  Controls,
  MarkerType,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Node,
  type Edge,
  type NodeTypes,
  BackgroundVariant,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from 'dagre';
import type { WorkflowGraph, WorkflowEdge, WorkflowNode } from '@/lib/types';
import {
  type WorkflowDependencySlotId,
  dependencySlotSortIndex,
  dependencySlotToHandleId,
  normalizeDependencySlot,
  sortDependencySlots,
} from '@/lib/workflow-contract';
import { WorkflowBaseNode } from '@/components/workflow/WorkflowBaseNode';
import { WorkflowToolNode } from '@/components/workflow/WorkflowToolNode';
import { WorkflowDecisionNode } from '@/components/workflow/WorkflowDecisionNode';
import { repairWorkflowGraph } from '@/lib/workflow-repair';

const nodeTypes: NodeTypes = {
  input: WorkflowBaseNode,
  process: WorkflowBaseNode,
  output: WorkflowBaseNode,
  decision: WorkflowDecisionNode,
  default: WorkflowBaseNode,
  tool: WorkflowToolNode,
};

/** Legacy graphs used `default` for process steps — map to `process` for React Flow. */
function normalizeNodeType(
  t: string | undefined
): 'input' | 'process' | 'output' | 'decision' | 'default' {
  if (t === 'default' || t === undefined || t === '') return 'default';
  if (t === 'input' || t === 'process' || t === 'output' || t === 'decision') return t;
  return 'default';
}

function isToolNode(n: WorkflowNode): boolean {
  return n.role === 'tool';
}

function normalizeEdgeKind(e: WorkflowEdge): 'flow' | 'dependency' {
  return e.kind === 'dependency' ? 'dependency' : 'flow';
}

/**
 * Fix LLM / legacy graphs so edges match what React Flow can render:
 * - Tool nodes only expose `dep-source` (top); primary nodes use `flow-*` for the main chain.
 * - Any edge between exactly one tool and one primary MUST be `kind: "dependency"` (tool → primary),
 *   never `flow`, or dashed lines will not attach to handles.
 * - Primary↔primary edges must not use `dependency` (coerce to `flow`).
 */
function normalizeWorkflowEdge(e: WorkflowEdge, byId: Map<string, WorkflowNode>): WorkflowEdge {
  const a = byId.get(e.source);
  const b = byId.get(e.target);
  if (!a || !b) return e;

  const aTool = isToolNode(a);
  const bTool = isToolNode(b);

  if (aTool && bTool) {
    return e;
  }

  if (!aTool && !bTool) {
    if (normalizeEdgeKind(e) === 'dependency') {
      return { ...e, kind: 'flow', dependency_slot: null };
    }
    return e;
  }

  const source = aTool ? e.source : e.target;
  const target = aTool ? e.target : e.source;

  return {
    ...e,
    source,
    target,
    kind: 'dependency',
    dependency_slot: normalizeDependencySlot(e.dependency_slot ?? undefined),
    label: null,
    animated: false,
  };
}

/** Primary node width (dagre). */
const PRIMARY_W = 300;
/** Primary without incoming tool dependencies (no bottom handle strip). */
const PRIMARY_H_NO_DEP = 150;
/** Primary with at least one dependency edge (compact handle strip). */
const PRIMARY_H_WITH_DEP = 182;
/** Decision diamond — square bounding box matching DIAMOND_SIZE in WorkflowDecisionNode. */
const DECISION_W = 130;
const DECISION_H = 130;
const TOOL_W = 140;
const TOOL_GAP_X = 14;
const TOOL_GAP_BELOW = 28;

function applyDagreLayout(nodes: Node[], edges: Edge[], heightById: Map<string, number>, widthById: Map<string, number>) {
  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: 'LR',
    ranksep: 110,
    nodesep: 72,
    marginx: 56,
    marginy: 56,
    edgesep: 40,
  });
  g.setDefaultEdgeLabel(() => ({}));

  nodes.forEach((n) => {
    const h = heightById.get(n.id) ?? PRIMARY_H_NO_DEP;
    const w = widthById.get(n.id) ?? PRIMARY_W;
    g.setNode(n.id, { width: w, height: h });
  });
  edges.forEach((e) => g.setEdge(e.source, e.target));

  dagre.layout(g);

  return nodes.map((n) => {
    const pos = g.node(n.id);
    const h = heightById.get(n.id) ?? PRIMARY_H_NO_DEP;
    const w = widthById.get(n.id) ?? PRIMARY_W;
    return {
      ...n,
      position: { x: pos.x - w / 2, y: pos.y - h / 2 },
    };
  });
}

const markerEnd = {
  type: MarkerType.ArrowClosed,
  width: 16,
  height: 16,
  color: 'var(--workflow-edge)',
} as const;

const markerEndDep = {
  type: MarkerType.ArrowClosed,
  width: 14,
  height: 14,
  color: 'var(--workflow-edge-dep)',
} as const;

function buildLayoutedGraph(graph: WorkflowGraph): { nodes: Node[]; edges: Edge[] } {
  if (!graph?.nodes?.length) return { nodes: [], edges: [] };

  const graphFixed = repairWorkflowGraph(graph);

  const byId = new Map(graphFixed.nodes.map((n) => [n.id, n]));
  const normalizedDeps = graphFixed.edges.map((e) => normalizeWorkflowEdge(e, byId));

  const primaryWorkflowNodes = graphFixed.nodes.filter((n) => !isToolNode(n));
  const toolWorkflowNodes = graphFixed.nodes.filter((n) => isToolNode(n));
  const primaryIds = new Set(primaryWorkflowNodes.map((n) => n.id));

  const flowEdgesRaw = normalizedDeps.filter((e) => normalizeEdgeKind(e) === 'flow');
  const flowEdgesForLayout = flowEdgesRaw.filter(
    (e) => primaryIds.has(e.source) && primaryIds.has(e.target)
  );

  const depEdges = normalizedDeps.filter((e) => normalizeEdgeKind(e) === 'dependency');
  const incomingSlotsByPrimary = new Map<string, WorkflowDependencySlotId[]>();

  for (const e of depEdges) {
    const tool = byId.get(e.source);
    const primary = byId.get(e.target);
    if (!tool || !primary || !isToolNode(tool) || isToolNode(primary)) continue;
    const slot = normalizeDependencySlot(e.dependency_slot ?? undefined);
    const list = incomingSlotsByPrimary.get(e.target) ?? [];
    list.push(slot);
    incomingSlotsByPrimary.set(e.target, list);
  }
  incomingSlotsByPrimary.forEach((slots, id) => {
    incomingSlotsByPrimary.set(id, sortDependencySlots(slots));
  });

  const heightByPrimary = new Map<string, number>();
  const widthByPrimary = new Map<string, number>();
  primaryWorkflowNodes.forEach((n) => {
    const isDecision = normalizeNodeType(n.type) === 'decision';
    if (isDecision) {
      heightByPrimary.set(n.id, DECISION_H);
      widthByPrimary.set(n.id, DECISION_W);
    } else {
      const slots = incomingSlotsByPrimary.get(n.id);
      heightByPrimary.set(
        n.id,
        slots?.length ? PRIMARY_H_WITH_DEP : PRIMARY_H_NO_DEP
      );
      widthByPrimary.set(n.id, PRIMARY_W);
    }
  });

  const rfPrimaryBase: Node[] = primaryWorkflowNodes.map((n) => ({
    id: n.id,
    position: n.position ?? { x: 0, y: 0 },
    data: {
      label: n.data.label,
      subtext: n.data.subtext ?? '',
      dependencySlots: incomingSlotsByPrimary.get(n.id) ?? [],
    },
    type: normalizeNodeType(n.type),
  }));

  const layoutEdges: Edge[] = flowEdgesForLayout.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
  }));

  const layoutedPrimaries = applyDagreLayout(rfPrimaryBase, layoutEdges, heightByPrimary, widthByPrimary);
  const posById = new Map(layoutedPrimaries.map((n) => [n.id, n.position]));

  const toolsByPrimary = new Map<string, { node: WorkflowNode; slot: WorkflowDependencySlotId }[]>();

  for (const e of depEdges) {
    const tool = byId.get(e.source);
    const primary = byId.get(e.target);
    if (!tool || !primary || !isToolNode(tool) || isToolNode(primary)) continue;
    const slot = normalizeDependencySlot(e.dependency_slot ?? undefined);
    const list = toolsByPrimary.get(e.target) ?? [];
    if (!list.some((x) => x.node.id === tool.id)) list.push({ node: tool, slot });
    toolsByPrimary.set(e.target, list);
  }

  const placedToolIds = new Set<string>();
  toolsByPrimary.forEach((entries, primaryId) => {
    const p = posById.get(primaryId);
    if (!p) return;
    const sorted = [...entries].sort(
      (a, b) => dependencySlotSortIndex(a.slot) - dependencySlotSortIndex(b.slot)
    );
    const tools = sorted.map((x) => x.node);
    const w = widthByPrimary.get(primaryId) ?? PRIMARY_W;
    const centerX = p.x + w / 2;
    const ph = heightByPrimary.get(primaryId) ?? PRIMARY_H_NO_DEP;
    const rowY = p.y + ph + TOOL_GAP_BELOW;
    const n = tools.length;
    const totalW = n * TOOL_W + (n - 1) * TOOL_GAP_X;
    const startX = centerX - totalW / 2;
    tools.forEach((t, i) => {
      posById.set(t.id, { x: startX + i * (TOOL_W + TOOL_GAP_X), y: rowY });
      placedToolIds.add(t.id);
    });
  });

  let orphanX = 48;
  const orphanY = 420;
  for (const t of toolWorkflowNodes) {
    if (placedToolIds.has(t.id)) continue;
    posById.set(t.id, { x: orphanX, y: orphanY });
    orphanX += TOOL_W + TOOL_GAP_X;
  }

  const rfNodes: Node[] = graphFixed.nodes.map((n) => {
    const pos = posById.get(n.id) ?? { x: 0, y: 0 };
    if (isToolNode(n)) {
      return {
        id: n.id,
        position: pos,
        data: { label: n.data.label, subtext: n.data.subtext ?? '' },
        type: 'tool',
      };
    }
    return {
      id: n.id,
      position: pos,
      data: {
        label: n.data.label,
        subtext: n.data.subtext ?? '',
        dependencySlots: incomingSlotsByPrimary.get(n.id) ?? [],
      },
      type: normalizeNodeType(n.type),
    };
  });

  const rfEdges: Edge[] = normalizedDeps.map((e) => {
    const kind = normalizeEdgeKind(e);
    if (kind === 'dependency') {
      const slot = normalizeDependencySlot(e.dependency_slot ?? undefined);
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: 'dep-source',
        targetHandle: dependencySlotToHandleId(slot),
        animated: false,
        label: undefined,
        type: 'default',
        markerEnd: markerEndDep,
        style: {
          stroke: 'var(--workflow-edge-dep)',
          strokeWidth: 1.75,
          strokeDasharray: '6 4',
        },
        zIndex: 0,
      };
    }
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: 'flow-source',
      targetHandle: 'flow-target',
      animated: e.animated ?? false,
      label: e.label ?? undefined,
      type: 'default',
      markerEnd,
      style: { stroke: 'var(--workflow-edge)', strokeWidth: 2 },
      zIndex: 1,
    };
  });

  return { nodes: rfNodes, edges: rfEdges };
}

function AutoFitView({ graph }: { graph: WorkflowGraph }) {
  const { fitView } = useReactFlow();

  useEffect(() => {
    if (!graph?.nodes?.length) return;
    const id = requestAnimationFrame(() => {
      fitView({ padding: 0.2, duration: 200 });
    });
    return () => cancelAnimationFrame(id);
  }, [graph, fitView]);

  return null;
}

interface WorkflowDiagramProps {
  graph: WorkflowGraph;
  containerId?: string;
}

export function WorkflowDiagram({ graph, containerId = 'workflow-diagram-container' }: WorkflowDiagramProps) {
  const layout = useMemo(() => buildLayoutedGraph(graph), [graph]);
  const { resolvedTheme } = useTheme();
  const [nodes, setNodes, onNodesChange] = useNodesState(layout.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(layout.edges);

  useEffect(() => {
    setNodes(layout.nodes);
    setEdges(layout.edges);
  }, [layout, setNodes, setEdges]);

  if (!layout.nodes.length) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        No workflow data available.
      </div>
    );
  }

  const defaultEdgeOptions = {
    type: 'default' as const,
    zIndex: 1,
    labelStyle: {
      fill: 'var(--workflow-edge-label-fill)',
      fontWeight: 600,
      fontSize: 11,
    },
    labelBgStyle: {
      fill: 'var(--workflow-edge-label-bg)',
      stroke: 'var(--workflow-edge-label-stroke)',
      strokeWidth: 1,
    },
    labelBgPadding: [8, 4] as [number, number],
    labelBgBorderRadius: 4,
  };

  return (
    <div className="flex h-full flex-col">
      <div
        id={containerId}
        className="workflow-canvas min-h-[420px] flex-1"
        data-workflow-canvas
        style={{ minHeight: 420 }}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodeTypes={nodeTypes}
          defaultEdgeOptions={defaultEdgeOptions}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.15}
          maxZoom={1.75}
          colorMode={resolvedTheme === 'dark' ? 'dark' : 'light'}
          nodesDraggable
          nodesConnectable={false}
          elementsSelectable
          nodesFocusable
          edgesFocusable={false}
          zoomOnDoubleClick={false}
          panOnScroll
          selectNodesOnDrag={false}
          elevateNodesOnSelect
        >
          <AutoFitView graph={graph} />
          <Background variant={BackgroundVariant.Dots} gap={16} size={2} color="var(--dotbackground)" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border px-4 py-3 text-xs text-muted-foreground">
        <span>
          Solid arrows = main flow. Dashed lines = tools only where needed. Dependency handles appear only on steps
          that use tools. Drag to adjust.
        </span>
      </div>
    </div>
  );
}

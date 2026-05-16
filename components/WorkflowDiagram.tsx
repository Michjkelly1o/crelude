'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import {
  ReactFlow,
  Background,
  Controls,
  MarkerType,
  useEdgesState,
  useNodesState,
  useNodesInitialized,
  useReactFlow,
  type Node,
  type Edge,
  type NodeTypes,
  BackgroundVariant,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import type { WorkflowGraph, WorkflowEdge, WorkflowNode } from '@/lib/types';
import {
  type WorkflowDependencySlotId,
  normalizeDependencySlot,
  sortDependencySlots,
} from '@/lib/workflow-contract';
import { WorkflowBaseNode } from '@/components/workflow/WorkflowBaseNode';
import { WorkflowDecisionNode } from '@/components/workflow/WorkflowDecisionNode';
import { repairWorkflowGraph } from '@/lib/workflow-repair';
import { resolveFlowEdgeHandles } from '@/lib/workflow-flow-handle-routing';
import { buildElkGraph, type ElkPosition } from '@/lib/elk/elk-graph-builder';
import {
  PRIMARY_W,
  PRIMARY_H_NO_DEP,
  PRIMARY_H_WITH_DEP,
  DECISION_W,
  DECISION_H,
} from '@/lib/elk/elk-port-utils';

// ── Node type registry ─────────────────────────────────────────────────────────────────────

const nodeTypes: NodeTypes = {
  input: WorkflowBaseNode,
  process: WorkflowBaseNode,
  output: WorkflowBaseNode,
  decision: WorkflowDecisionNode,
  default: WorkflowBaseNode,
};

// ── Utility helpers ────────────────────────────────────────────────────────────────────────

function normalizeNodeType(
  t: string | undefined
): 'input' | 'process' | 'output' | 'decision' | 'default' {
  if (t === 'decision') return 'decision';
  if (t === 'input') return 'input';
  if (t === 'output') return 'output';
  if (t === 'process') return 'process';
  return 'default';
}

function isToolNode(n: WorkflowNode): boolean {
  return n.role === 'tool';
}

function normalizeEdgeKind(e: WorkflowEdge): 'flow' | 'dependency' {
  return e.kind === 'dependency' ? 'dependency' : 'flow';
}

/** Ensure edges between tool and primary nodes are correctly typed. */
function normalizeWorkflowEdge(e: WorkflowEdge, byId: Map<string, WorkflowNode>): WorkflowEdge {
  const a = byId.get(e.source);
  const b = byId.get(e.target);
  if (!a || !b) return e;

  const aTool = isToolNode(a);
  const bTool = isToolNode(b);

  if (!aTool && !bTool) {
    return normalizeEdgeKind(e) === 'dependency' ? { ...e, kind: 'flow', dependency_slot: null } : e;
  }
  if (aTool && bTool) return e;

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

// ── Arrow marker styles ────────────────────────────────────────────────────────────────────

const markerEnd = {
  type: MarkerType.ArrowClosed,
  width: 16,
  height: 16,
  color: 'var(--workflow-edge)',
} as const;

// ── Graph element builder (no positions — all at 0,0) ─────────────────────────────────────

interface GraphElements {
  rfNodes: Node[];
  rfEdges: Edge[];
  heightByPrimary: Map<string, number>;
  widthByPrimary: Map<string, number>;
}

function buildGraphElements(graph: WorkflowGraph): GraphElements {
  const graphFixed = repairWorkflowGraph(graph);
  const byId = new Map(graphFixed.nodes.map((n) => [n.id, n]));
  const normalizedEdges = graphFixed.edges.map((e) => normalizeWorkflowEdge(e, byId));

  const primaryNodes = graphFixed.nodes.filter((n) => !isToolNode(n));
  const primaryIds = new Set(primaryNodes.map((n) => n.id));

  const depEdges = normalizedEdges.filter((e) => normalizeEdgeKind(e) === 'dependency');

  // Build slot lookup: primaryId → sorted dep slots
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

  // Build estimated size maps (used as fallback in ELK if measurement fails)
  const heightByPrimary = new Map<string, number>();
  const widthByPrimary = new Map<string, number>();
  primaryNodes.forEach((n) => {
    if (normalizeNodeType(n.type) === 'decision') {
      heightByPrimary.set(n.id, DECISION_H);
      widthByPrimary.set(n.id, DECISION_W);
    } else {
      const slots = incomingSlotsByPrimary.get(n.id);
      heightByPrimary.set(n.id, slots?.length ? PRIMARY_H_WITH_DEP : PRIMARY_H_NO_DEP);
      widthByPrimary.set(n.id, PRIMARY_W);
    }
  });

  // Build tools-by-primary for inline dependency logos on primary cards
  const toolsByPrimary = new Map<
    string,
    { node: WorkflowNode; slot: WorkflowDependencySlotId }[]
  >();
  for (const e of depEdges) {
    const tool = byId.get(e.source);
    const primary = byId.get(e.target);
    if (!tool || !primary || !isToolNode(tool) || isToolNode(primary)) continue;
    const slot = normalizeDependencySlot(e.dependency_slot ?? undefined);
    const list = toolsByPrimary.get(e.target) ?? [];
    if (!list.some((x) => x.node.id === tool.id)) list.push({ node: tool, slot });
    toolsByPrimary.set(e.target, list);
  }

  // Build React Flow nodes — primaries only; tools show as logos inside cards
  const rfNodes: Node[] = primaryNodes.map((n) => {
    const depList = toolsByPrimary.get(n.id) ?? [];
    const dependencyTools = depList.map(({ node: tn, slot }) => ({
      slot,
      label: tn.data.label,
      subtext: tn.data.subtext ?? '',
    }));

    return {
      id: n.id,
      position: { x: 0, y: 0 },
      data: {
        label: n.data.label,
        subtext: n.data.subtext ?? '',
        dependencySlots: incomingSlotsByPrimary.get(n.id) ?? [],
        dependencyTools,
      },
      type: normalizeNodeType(n.type),
    };
  });

  // Flow edges only — dependency relationships are inlined in node data
  const rfEdges: Edge[] = normalizedEdges
    .filter((e) => normalizeEdgeKind(e) === 'flow')
    .map((e) => {
      const isAlt =
        e.label != null && /^(no|free|fail|paywall|reject|denied|else)/i.test(e.label.trim());

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: isAlt ? 'flow-out-s' : 'flow-out-e',
        targetHandle: 'flow-in-w',
        animated: e.animated ?? false,
        label: e.label ?? undefined,
        type: 'smoothstep',
        markerEnd,
        style: {
          stroke: 'var(--workflow-edge)',
          strokeWidth: 1.5,
          strokeDasharray: '6 6',
        },
        zIndex: 1,
      };
    });

  const validEdges = rfEdges.filter(
    (e) => primaryIds.has(e.source) && primaryIds.has(e.target)
  );

  return {
    rfNodes,
    rfEdges: validEdges,
    heightByPrimary,
    widthByPrimary,
  };
}

// ── ELK layout trigger (inner component — runs inside ReactFlow context) ───────────────────

interface ElkLayoutRunnerProps {
  graph: WorkflowGraph;
  graphKey: string;
  heightByPrimary: Map<string, number>;
  widthByPrimary: Map<string, number>;
  onDone: (positions: ElkPosition[]) => void;
}

function ElkLayoutRunner({
  graph,
  graphKey,
  heightByPrimary,
  widthByPrimary,
  onDone,
}: ElkLayoutRunnerProps) {
  const { getNodes } = useReactFlow();
  const initialized = useNodesInitialized();
  const lastKey = useRef('');

  useEffect(() => {
    if (!initialized) return;
    if (lastKey.current === graphKey) return;
    lastKey.current = graphKey;

    // Read real DOM measurements from React Flow
    const rfNodes = getNodes();
    const measuredSizes = new Map(
      rfNodes
        .filter((n) => n.measured?.width && n.measured?.height)
        .map((n) => [n.id, { width: n.measured!.width!, height: n.measured!.height! }])
    );

    const elkGraph = buildElkGraph(graph, measuredSizes);

    let cancelled = false;

    // Dynamic import — safe for SSR, loads ELK only on client
    import('elkjs/lib/elk.bundled.js')
      .then(({ default: ELK }) => {
        if (cancelled) return null;
        const elk = new ELK();
        return elk.layout(elkGraph);
      })
      .then((layouted) => {
        if (cancelled || !layouted) return;

        // Extract primary node positions from ELK result
        const posById = new Map<string, { x: number; y: number }>();
        for (const c of layouted.children ?? []) {
          posById.set(c.id, { x: c.x ?? 0, y: c.y ?? 0 });
        }

        const allPositions: ElkPosition[] = [];
        posById.forEach(({ x, y }, id) => {
          const rfNode = rfNodes.find((n) => n.id === id);
          const fw = widthByPrimary.get(id) ?? PRIMARY_W;
          const fh = heightByPrimary.get(id) ?? PRIMARY_H_NO_DEP;
          allPositions.push({
            id,
            x,
            y,
            width: rfNode?.measured?.width ?? measuredSizes.get(id)?.width ?? fw,
            height: rfNode?.measured?.height ?? measuredSizes.get(id)?.height ?? fh,
          });
        });

        onDone(allPositions);
      })
      .catch((err) => {
        console.error('[ELK] layout failed, falling back to sequential positions:', err);
        if (!cancelled) onDone([]); // empty → parent keeps nodes at 0,0 and still shows them
      });

    return () => {
      cancelled = true;
    };
  }, [initialized, graphKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}

// ── Auto fit view ─────────────────────────────────────────────────────────────────────────

function AutoFitView({ isReady }: { isReady: boolean }) {
  const { fitView } = useReactFlow();
  const firedRef = useRef(false);

  useEffect(() => {
    if (!isReady || firedRef.current) return;
    firedRef.current = true;
    requestAnimationFrame(() => fitView({ padding: 0.2, duration: 350 }));
  }, [isReady, fitView]);

  // Reset when layout cycles again
  useEffect(() => {
    if (!isReady) firedRef.current = false;
  }, [isReady]);

  return null;
}

// ── Main component ─────────────────────────────────────────────────────────────────────────

interface WorkflowDiagramProps {
  graph: WorkflowGraph;
  containerId?: string;
}

export function WorkflowDiagram({
  graph,
  containerId = 'workflow-diagram-container',
}: WorkflowDiagramProps) {
  const { resolvedTheme } = useTheme();

  // Derive stable graph elements (positions all at 0,0)
  const { rfNodes, rfEdges, heightByPrimary, widthByPrimary } = useMemo(
    () => buildGraphElements(graph),
    [graph]
  );

  // Stable key — changes only when the set of node IDs changes (new blueprint)
  const graphKey = useMemo(
    () => graph.nodes.map((n) => n.id).join(','),
    [graph.nodes]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(rfNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(rfEdges);

  // opacity: 0 while ELK computes; 1 after positions are ready
  const [isLayoutReady, setIsLayoutReady] = useState(false);

  // When graph changes → reset to invisible, initial positions
  useEffect(() => {
    setNodes(rfNodes);
    setEdges(rfEdges);
    setIsLayoutReady(false);
  }, [rfNodes, rfEdges, setNodes, setEdges]);

  const handleLayoutDone = useCallback(
    (positions: ElkPosition[]) => {
      if (positions.length > 0) {
        setNodes((prev) =>
          prev.map((n) => {
            const p = positions.find((pos) => pos.id === n.id);
            return p ? { ...n, position: { x: p.x, y: p.y } } : n;
          })
        );

        const posById = new Map(positions.map((p) => [p.id, p]));

        setEdges((prev) =>
          prev.map((edge) => {
            const wfEdge = graph.edges.find((x) => x.id === edge.id);
            // Legacy/API graphs often omit `kind` — treat as flow (was blocking handle resolution).
            if (!wfEdge || (wfEdge.kind ?? 'flow') !== 'flow') return edge;

            const srcP = posById.get(edge.source);
            const tgtP = posById.get(edge.target);
            if (!srcP || !tgtP) return edge;

            const srcN = graph.nodes.find((n) => n.id === edge.source);
            const tgtN = graph.nodes.find((n) => n.id === edge.target);
            if (!srcN || !tgtN || isToolNode(srcN) || isToolNode(tgtN)) return edge;

            const { sourceHandle, targetHandle } = resolveFlowEdgeHandles({
              sourceRect: {
                x: srcP.x,
                y: srcP.y,
                width: srcP.width,
                height: srcP.height,
              },
              targetRect: {
                x: tgtP.x,
                y: tgtP.y,
                width: tgtP.width,
                height: tgtP.height,
              },
              sourceNodeType: srcN.type,
              targetNodeType: tgtN.type,
              edgeLabel: wfEdge.label,
            });

            return { ...edge, sourceHandle, targetHandle };
          })
        );
      }
      // Fade in even if positions were empty (fallback)
      setIsLayoutReady(true);
    },
    [graph.edges, graph.nodes, setEdges, setNodes]
  );

  if (!rfNodes.length) {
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
      fontWeight: 500,
      fontSize: '0.75rem',
    },
    labelBgStyle: {
      fill: 'var(--workflow-edge-label-bg)',
      stroke: 'var(--workflow-edge-label-stroke)',
      strokeWidth: 1,
    },
    labelBgPadding: [6, 2] as [number, number],
    labelBgBorderRadius: 16,
  };

  return (
    <div className="flex h-full flex-col">
      <div
        id={containerId}
        className="workflow-canvas min-h-[420px] flex-1"
        data-workflow-canvas
        style={{ minHeight: 420 }}
      >
        {/* Opacity toggle: mount invisible, fade in after ELK resolves */}
        <div
          style={{
            height: '100%',
            opacity: isLayoutReady ? 1 : 0,
            transition: isLayoutReady ? 'opacity 0.35s ease' : 'none',
            pointerEvents: isLayoutReady ? 'auto' : 'none',
          }}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            nodeTypes={nodeTypes}
            defaultEdgeOptions={defaultEdgeOptions}
            fitView={false} // AutoFitView handles this after ELK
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
            {/* ELK layout runner — inside ReactFlow context for useNodesInitialized */}
            <ElkLayoutRunner
              graph={graph}
              graphKey={graphKey}
              heightByPrimary={heightByPrimary}
              widthByPrimary={widthByPrimary}
              onDone={handleLayoutDone}
            />
            <AutoFitView isReady={isLayoutReady} />
            <Background variant={BackgroundVariant.Dots} gap={16} size={2} color="var(--dotbackground)" />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>

        {/* Loading spinner — visible while ELK computes */}
        {!isLayoutReady && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="flex flex-col items-center gap-3 text-muted-foreground">
              <svg
                className="h-6 w-6 animate-spin"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                aria-hidden
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
              <span className="text-xs">Computing layout…</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

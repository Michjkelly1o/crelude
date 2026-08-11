'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import {
  ReactFlow,
  Background,
  MarkerType,
  Panel,
  useEdgesState,
  useNodesState,
  useNodesInitialized,
  useReactFlow,
  useStore,
  type Node,
  type Edge,
  type NodeTypes,
  BackgroundVariant,
  MiniMap,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ZoomIn, ZoomOut, Maximize2, Minus, Plus, Maximize } from 'lucide-react';
import { computeExportPixelRatio, setWorkflowPngDownloader } from '@/lib/workflow-export';
import { cn } from '@/lib/utils';

import type { WorkflowGraph, WorkflowEdge, WorkflowNode } from '@/lib/types';
import {
  type WorkflowDependencySlotId,
  normalizeDependencySlot,
  sortDependencySlots,
} from '@/lib/workflow-contract';
import { WorkflowBaseNode } from '@/components/workflow/WorkflowBaseNode';
import { WorkflowDecisionNode } from '@/components/workflow/WorkflowDecisionNode';
import {
  WorkflowDatabaseSchemaNode,
  DATABASE_SCHEMA_NODE_W,
  DATABASE_SCHEMA_NODE_H,
} from '@/components/workflow/WorkflowDatabaseSchemaNode';
import { DatabaseSchemaModal, type DatabaseSchemaModalStatus } from '@/components/database-schema/database-schema-modal';
import type { ResolvedSchemaCapability } from '@/lib/catalog/database-schema-capabilities';
import type { DatabaseSchemaResponse } from '@/lib/database-schema/schemas';
import {
  N8nScaffoldModal,
  type N8nSubWorkflowState,
} from '@/components/n8n-scaffold/n8n-scaffold-modal';
import {
  primaryNodesWithN8n,
} from '@/lib/catalog/n8n-capability';
import type { N8nPrimaryEntry } from '@/lib/n8n-scaffold/schemas';
import type {
  ExecuteWorkflowAnchor,
} from '@/lib/n8n-scaffold/client-types';
import { executeWorkflowAnchorsFromParent } from '@/lib/n8n-scaffold/client-types';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { repairWorkflowGraph } from '@/lib/workflow-repair';
import {
  resolveBundledFlowEdgeHandles,
} from '@/lib/workflow-flow-handle-routing';
import { buildElkGraph, type ElkPosition } from '@/lib/elk/elk-graph-builder';
import { applySnakeBackWrap } from '@/lib/elk/elk-snake-wrap';
import {
  PRIMARY_W,
  PRIMARY_H_NO_DEP,
  PRIMARY_H_WITH_DEP,
  DECISION_W,
  DECISION_H,
} from '@/lib/elk/elk-port-utils';
import {
  useDatabaseSchemaCache,
  type DatabaseSchemaSource,
} from '@/components/workflow/use-database-schema-cache';
import {
  useN8nScaffoldCache,
  subKey,
  type N8nParentEntry,
  type N8nSubEntry,
  type N8nScaffoldSource,
} from '@/components/workflow/use-n8n-scaffold-cache';
import {
  useArchDecisionsCache,
  type ArchDecisionsSource,
} from '@/components/workflow/use-arch-decisions-cache';
import {
  ArchDecisionsPanel,
  type ArchDecisionsPanelState,
} from '@/components/architecture-decisions/ArchDecisionsPanel';
import { getToolById } from '@/lib/catalog/lookup';

/** Synthetic node id for the database schema entry point (Tier 4, Option 2). */
const DATABASE_SCHEMA_NODE_ID = '__database_schema__';
/** Gap between the top-most ELK node and the synthetic database node. */
const DATABASE_SCHEMA_NODE_GAP = 80;

// L1 cache entry types + the subKey helper are imported above from
// `components/workflow/use-n8n-scaffold-cache.ts` (Phase 7.8 extract).

// ── Node type registry ─────────────────────────────────────────────────────────────────────

const nodeTypes: NodeTypes = {
  input: WorkflowBaseNode,
  process: WorkflowBaseNode,
  output: WorkflowBaseNode,
  decision: WorkflowDecisionNode,
  default: WorkflowBaseNode,
  database_schema: WorkflowDatabaseSchemaNode,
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

// ── Edge colors ────────────────────────────────────────────────────────────────────────────

type EdgeColors = {
  edge: string;
  labelFill: string;
  labelBg: string;
  labelStroke: string;
};

/**
 * Resolves the `--workflow-edge*` CSS variables to concrete `rgb()` strings.
 *
 * Why: React Flow renders edges, arrow markers and edge labels as SVG. When
 * html-to-image clones that SVG for the PNG export it does NOT carry over the
 * stylesheet rule that defines those custom properties, so `var(--workflow-edge)`
 * resolves to nothing — strokes vanish and SVG `fill` falls back to black
 * (the black blobs). Passing already-resolved colors fixes the export and is
 * harmless on-screen. The vars use raw `--stone-*` tokens, so they're
 * theme-independent and only need resolving once.
 */
function resolveEdgeColors(): EdgeColors {
  const FALLBACK: EdgeColors = {
    edge: 'rgb(168,162,158)',
    labelFill: 'rgb(41,37,36)',
    labelBg: 'rgb(245,245,244)',
    labelStroke: 'rgb(231,229,228)',
  };
  if (typeof document === 'undefined') return FALLBACK;

  // A `.workflow-canvas`-classed probe puts the `--workflow-*` vars in scope;
  // reading `color` (a real property) returns the fully-resolved rgb value.
  const scope = document.createElement('div');
  scope.className = 'workflow-canvas';
  scope.style.cssText = 'position:absolute;left:-9999px;top:-9999px;visibility:hidden';
  const probe = document.createElement('span');
  scope.appendChild(probe);
  document.body.appendChild(scope);
  const read = (varName: string, fallback: string): string => {
    probe.style.color = `var(${varName})`;
    return getComputedStyle(probe).color || fallback;
  };
  const colors: EdgeColors = {
    edge: read('--workflow-edge', FALLBACK.edge),
    labelFill: read('--workflow-edge-label-fill', FALLBACK.labelFill),
    labelBg: read('--workflow-edge-label-bg', FALLBACK.labelBg),
    labelStroke: read('--workflow-edge-label-stroke', FALLBACK.labelStroke),
  };
  document.body.removeChild(scope);
  return colors;
}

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

      // `style` + `markerEnd` are NOT set here — they come from
      // `defaultEdgeOptions` with resolved (non-var) colors so the PNG export
      // doesn't lose them. See `resolveEdgeColors`.
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        // For vertical (DOWN) layout: alt edges go EAST→WEST; main flow SOUTH→NORTH handled post-ELK.
        // Initial handles set here are overridden by resolveFlowEdgeHandles after ELK positions resolve.
        sourceHandle: isAlt ? 'flow-out-s' : 'flow-out-e',
        targetHandle: isAlt ? 'flow-in-n' : 'flow-in-w',
        animated: e.animated ?? false,
        label: e.label ?? undefined,
        type: 'smoothstep',
        className: 'workflow-edge-animated',
        zIndex: 0,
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
  direction: 'RIGHT' | 'DOWN';
  onDone: (positions: ElkPosition[]) => void;
}

function ElkLayoutRunner({
  graph,
  graphKey,
  heightByPrimary,
  widthByPrimary,
  direction,
  onDone,
}: ElkLayoutRunnerProps) {
  const { getNodes } = useReactFlow();
  const initialized = useNodesInitialized();
  const lastKey = useRef('');

  useEffect(() => {
    if (!initialized) return;
    if (lastKey.current === graphKey) return;

    // IMPORTANT: do NOT mark `lastKey.current = graphKey` here.
    //
    // When the parent's `graph` prop changes (e.g. user switches to a
    // different blueprint), this effect's `graphKey` dep flips
    // BEFORE the WorkflowDiagram-level `setNodes(rfNodes)` effect can
    // sync the new nodes into the React Flow store. At that instant:
    //   - `initialized` still reads `true` from the OLD blueprint's
    //     measurements (the new nodes haven't replaced them yet).
    //   - `graphKey` is the NEW value.
    //   - `lastKey.current` is the OLD value.
    // So the "is this a new key?" check passes and the effect runs —
    // but with stale store data.
    //
    // After this premature run, `setNodes` propagates and the store
    // gets the NEW nodes (un-measured); `initialized` flips false,
    // and the cleanup below cancels the stale ELK call. Once
    // measurements arrive, `initialized` flips true again and this
    // effect re-fires. If we marked `lastKey.current = graphKey` at
    // the top, this real run would short-circuit at the early-return
    // and the spinner would never clear.
    //
    // Mark `lastKey.current` only inside the `.then()` / `.catch()`
    // paths so it gets updated only when an ELK run actually finishes
    // (or its fallback fires). A cancelled run never poisons the key.
    const targetKey = graphKey;

    // Read real DOM measurements from React Flow
    const rfNodes = getNodes();
    const measuredSizes = new Map(
      rfNodes
        .filter((n) => n.measured?.width && n.measured?.height)
        .map((n) => [n.id, { width: n.measured!.width!, height: n.measured!.height! }])
    );

    const elkGraph = buildElkGraph(graph, measuredSizes, direction);

    let cancelled = false;

    // Phase 7.1 — runs in a Web Worker, transparently falling back to
    // the in-thread bundled ELK if the worker can't be spawned. Either
    // way the layout call returns the same ElkNode shape.
    import('@/lib/elk/elk-worker-client')
      .then(({ runElkLayout }) => {
        if (cancelled) return null;
        return runElkLayout(elkGraph);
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
        // Mark done only AFTER onDone fires, so a subsequent
        // re-render with the same graphKey skips the re-run.
        lastKey.current = targetKey;
      })
      .catch((err) => {
        console.error('[ELK] layout failed, falling back to sequential positions:', err);
        if (!cancelled) {
          onDone([]); // empty → parent keeps nodes at 0,0 and still shows them
          // Even a fallback counts as "done" — otherwise the effect
          // would loop on the next render trying to lay out a graph
          // that just failed.
          lastKey.current = targetKey;
        }
      });

    return () => {
      cancelled = true;
    };
  }, [initialized, graphKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}

// ── Mobile gesture hint (audit § 3.x) ────────────────────────────────────────────────────
//
// First-time mobile visitors don't always realise the workflow canvas is
// pinch-to-zoom + drag-to-pan. A one-time pill rendered at the bottom
// edge teaches that without becoming an eyesore for return users. State
// is persisted via `localStorage` so a dismissal sticks across reloads.
// The pill is `sm:hidden` so desktop / tablet never sees it.

const GESTURE_HINT_DISMISS_KEY = 'wfd_gesture_hint_dismissed_v1';
const GESTURE_HINT_AUTO_DISMISS_MS = 6_000;

function MobileGestureHint({ visible }: { visible: boolean }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!visible) return;
    // SSR-safe: window exists only on the client. Skip silently when
    // not in a browser context (e.g. unit tests via Vitest).
    if (typeof window === 'undefined') return;
    try {
      if (window.localStorage.getItem(GESTURE_HINT_DISMISS_KEY) === '1') return;
    } catch {
      // localStorage can throw in Safari private mode / when disabled.
      // Treat as "not dismissed yet" so the hint still shows once; we
      // just can't remember the dismissal across reloads.
    }
    setShow(true);
    const t = window.setTimeout(() => setShow(false), GESTURE_HINT_AUTO_DISMISS_MS);
    return () => window.clearTimeout(t);
  }, [visible]);

  const dismiss = () => {
    setShow(false);
    try {
      window.localStorage.setItem(GESTURE_HINT_DISMISS_KEY, '1');
    } catch {
      /* See note above — best-effort persistence. */
    }
  };

  if (!show) return null;
  return (
    <div
      role="status"
      onClick={dismiss}
      className={cn(
        'sm:hidden', // desktop / tablet → never render
        'absolute bottom-3 left-1/2 z-20 -translate-x-1/2',
        'rounded-full bg-foreground/85 px-3 py-1.5 text-xs font-medium text-background',
        'shadow-md backdrop-blur-sm',
        'animate-in fade-in slide-in-from-bottom-2 duration-300',
      )}
    >
      Pinch to zoom · drag to pan
    </div>
  );
}

// ── PNG export bridge (lives inside ReactFlow context for useReactFlow) ───────────────────

/** Waits two animation frames so a just-applied viewport transform is committed. */
function nextFrames(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

/**
 * PNG export — html-to-image `toPng`.
 *
 * Capture target is the `.workflow-canvas` CONTAINER (passed in via `targetRef`),
 * not the inner React Flow viewport. That matters: the `--workflow-edge` /
 * `--workflow-handle-*` CSS variables are declared on `.workflow-canvas`, so
 * capturing the container keeps the clone root in scope of those vars and the
 * edges / handles render with the right colors.
 *
 * `fitView` runs first so the whole graph is on-screen — no crop regardless of
 * the user's zoom / pan — and the previous viewport is restored afterwards.
 */
function WorkflowPngBridge({
  isReady,
  targetRef,
}: {
  isReady: boolean;
  targetRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { getNodes, fitView, getViewport, setViewport } = useReactFlow();
  const readyRef = useRef(isReady);
  useEffect(() => {
    readyRef.current = isReady;
  }, [isReady]);

  useEffect(() => {
    setWorkflowPngDownloader(async () => {
      if (!readyRef.current) {
        throw new Error('Diagram is still computing layout. Try again in a moment.');
      }
      if (getNodes().length === 0) {
        throw new Error('Nothing to export — the diagram has no nodes.');
      }
      const target = targetRef.current;
      if (!target) {
        throw new Error('Workflow canvas not found in the DOM.');
      }

      // Fit the whole graph into the pane (no crop), capture, then restore view.
      const prevViewport = getViewport();
      fitView({ padding: 0.2, duration: 0 });
      await nextFrames();

      // A large graph fits at a small zoom — capturing at a flat pixelRatio
      // would bake that low-res, "zoomed-out" look into the PNG. Scale the
      // pixelRatio inversely with the fitted zoom so every node is captured at
      // a consistent, crisp density no matter how big the graph is.
      //
      // Audit § 2.5 — extracted the upper cap into a node-count-adaptive
      // helper so large diagrams (>30 nodes) export at a tighter density.
      // Per the audit, 40-node diagrams were locking the tab for 1-3s
      // because `toPng` cost is roughly O((width * pixelRatio) ** 2). The
      // helper drops max from 4× to 2.5× past 30 nodes — roughly halves
      // the canvas pixel count without perceptibly degrading the export.
      const fittedZoom = getViewport().zoom || 1;
      const pixelRatio = computeExportPixelRatio({
        fittedZoom,
        nodeCount: getNodes().length,
      });

      // Canvas-size guard. html-to-image rasterizes the captured node into a
      // <canvas> at (rect.width * pixelRatio) × (rect.height * pixelRatio).
      // Browsers (and html-to-image) silently produce a blank PNG when either
      // dimension exceeds ~16384px, AND a sufficiently large canvas can OOM
      // the tab on memory-constrained devices. Cap at 4096px per side — that
      // already accommodates a fitView'd graph with 50+ primary nodes at
      // crisp density. If we're over, restore the user's viewport and throw
      // a friendly error instead of letting the export silently fail.
      const MAX_CANVAS_PX = 4096;
      const rect = target.getBoundingClientRect();
      // A big graph fits at low zoom, which drives `pixelRatio` UP (to keep
      // nodes crisp). paneWidth × that ratio can exceed the canvas ceiling —
      // e.g. a 1360px pane at 4× = 5440px. The old code THREW here ("too
      // large, remove nodes"), which made legitimate diagrams un-exportable.
      // Instead, clamp the density down to whatever still fits so the PNG
      // always downloads — only very large graphs lose a little crispness.
      // 4096/side stays the hard ceiling: html-to-image blanks the canvas
      // past ~16384px and an oversized canvas can OOM low-memory tabs.
      const fitRatio = Math.min(
        MAX_CANVAS_PX / rect.width,
        MAX_CANVAS_PX / rect.height,
      );
      const effectivePixelRatio = Math.max(1, Math.min(pixelRatio, fitRatio));
      // Truly unexportable only if the on-screen pane ITSELF exceeds the
      // ceiling at 1× — effectively never on real displays, but guard so a
      // freak layout can't silently emit a blank PNG.
      if (rect.width > MAX_CANVAS_PX || rect.height > MAX_CANVAS_PX) {
        setViewport(prevViewport, { duration: 0 });
        throw new Error(
          `Diagram pane is too large to export (${Math.round(rect.width)}×${Math.round(rect.height)}px exceeds the ${MAX_CANVAS_PX}px limit). Zoom your browser out, or export the blueprint as PDF instead.`,
        );
      }

      const { toPng } = await import('html-to-image');
      // Restored in `finally` — maps each pre-embedded <img> to its live src.
      const restoreSrc = new Map<HTMLImageElement, string>();

      // Phase 7.5 — surface logo-embed failures back to the caller so the
      // user gets a "N of M tile logos couldn't be embedded" toast instead
      // of a silently-blank tile in the PNG.
      let logoTotal = 0;
      let logoFailures = 0;

      try {
        // Pre-embed every logo as a data URL before capture. html-to-image's
        // own concurrent image-fetch step otherwise occasionally resolves
        // multiple <img> to the SAME logo; inlining them up front means it
        // only has to rasterize settled, self-contained pixels.
        await Promise.all(
          Array.from(target.querySelectorAll('img')).map(async (img) => {
            const src = img.getAttribute('src');
            if (!src || src.startsWith('data:')) return;
            logoTotal++;
            try {
              const res = await fetch(src, { cache: 'force-cache' });
              if (!res.ok) {
                logoFailures++;
                return;
              }
              const blob = await res.blob();
              const dataUrl = await new Promise<string>((resolve, reject) => {
                const fr = new FileReader();
                fr.onload = () => resolve(String(fr.result));
                fr.onerror = () => reject(new Error('logo read failed'));
                fr.readAsDataURL(blob);
              });
              restoreSrc.set(img, src);
              img.setAttribute('src', dataUrl);
            } catch {
              // Network error, blob read error, etc. Leave the original src —
              // it just won't be pre-embedded and the filter() below will
              // drop it from the capture, leaving a blank tile.
              logoFailures++;
            }
          })
        );

        const dataUrl = await toPng(target, {
          quality: 1,
          pixelRatio: effectivePixelRatio,
          backgroundColor: '#FFFFFF',
          // Normalise any residual transform on the captured root so user
          // zoom/pan can't shift or scale the snapshot.
          style: {
            transform: 'scale(1) translate(0px, 0px)',
            transformOrigin: 'top left',
          },
          // Safety net — a single un-fetchable asset becomes a blank pixel
          // instead of rejecting the whole export.
          imagePlaceholder:
            'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          filter: (node) => {
            if (!(node instanceof Element)) return true;

            // Drop the synthetic "Project Database Schema" node — it's an
            // interactive UI affordance (Click to view), not part of the
            // workflow's actual data flow. Keeping it out of the PNG keeps
            // the exported diagram identical to before this feature shipped.
            // Filter is called for the wrapper; descendants are skipped
            // automatically when the wrapper returns false.
            if (node.getAttribute('data-id') === DATABASE_SCHEMA_NODE_ID) {
              return false;
            }

            // Exclude external (cross-origin) logo images. They live on logo
            // CDNs that can fail to fetch mid-capture and error the export —
            // dropping them up front guarantees a clean PNG every time.
            if (node instanceof HTMLImageElement) {
              const src = node.currentSrc || node.src || '';
              if (/^https?:/i.test(src)) {
                try {
                  if (new URL(src).origin !== window.location.origin) return false;
                } catch {
                  return false;
                }
              }
            }

            // Drop React Flow chrome (zoom controls) and the dotted background
            // grid — keep nodes, edges, handles and labels.
            const cl = node.classList;
            return !(
              cl.contains('react-flow__controls') ||
              cl.contains('react-flow__minimap') ||
              cl.contains('react-flow__attribution') ||
              cl.contains('react-flow__panel') ||
              cl.contains('react-flow__background')
            );
          },
        });
        return { dataUrl, logoTotal, logoFailures };
      } finally {
        // Restore the live logo srcs + the user's view, even if capture threw.
        for (const [img, src] of restoreSrc) img.setAttribute('src', src);
        setViewport(prevViewport, { duration: 0 });
      }
    });

    return () => setWorkflowPngDownloader(null);
  }, [getNodes, fitView, getViewport, setViewport, targetRef]);

  return null;
}

// ── Auto fit view ─────────────────────────────────────────────────────────────────────────

function AutoFitView({ isReady }: { isReady: boolean }) {
  const { fitView } = useReactFlow();
  const firedRef = useRef(false);

  useEffect(() => {
    if (!isReady || firedRef.current) return;
    firedRef.current = true;
    // Phase 7.7 — mobile viewports get a tighter padding (5% vs 20%) so
    // a 300px-wide card actually uses the available width instead of
    // floating in the middle of a 375px screen at 60% zoom. Detected at
    // fire time so a rotate-back-to-portrait after layout still picks
    // up the correct padding.
    requestAnimationFrame(() => {
      const padding =
        typeof window !== 'undefined' && window.innerWidth < 768 ? 0.05 : 0.2;
      fitView({ padding, duration: 350 });
    });
  }, [isReady, fitView]);

  // Re-fit when the viewport crosses the mobile / desktop boundary
  // (rotate, resize). The fit re-runs with the new padding so the graph
  // adapts to the new aspect ratio without the user having to tap "fit".
  useEffect(() => {
    if (!isReady) return;
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const refit = () => {
      requestAnimationFrame(() => {
        fitView({ padding: mq.matches ? 0.05 : 0.2, duration: 280 });
      });
    };
    mq.addEventListener('change', refit);
    return () => mq.removeEventListener('change', refit);
  }, [isReady, fitView]);

  // Reset when layout cycles again
  useEffect(() => {
    if (!isReady) firedRef.current = false;
  }, [isReady]);

  return null;
}

// ── Floating toolbar — zoom out / % / zoom in / show all ─────────────────────────────────

function WorkflowToolbar() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  // Live zoom from React Flow store — re-renders whenever the user zooms/pans.
  const zoom = useStore((state) => state.transform[2]);
  const pct = Math.round(zoom * 100);

  const btn =
    'flex size-8 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted/60';

  return (
    <Panel
      position="bottom-center"
      // Matches the Templates floating-filter pill: full-rounded, translucent
      // card with a subtle border + the same deep soft shadow + backdrop blur.
      className="flex items-center gap-1 rounded-full border border-border-subtle bg-card/85 p-1 shadow-[0px_18px_50px_-20px_rgba(0,0,0,0.25)] backdrop-blur-xl"
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => zoomOut({ duration: 200 })}
              className={btn}
            >
              <Minus className="size-4" strokeWidth={2} />
            </button>
          }
        />
        <TooltipContent side="top">Zoom out</TooltipContent>
      </Tooltip>
      <span className="min-w-[44px] select-none text-center text-sm font-medium tabular-nums text-foreground">
        {pct}%
      </span>
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => zoomIn({ duration: 200 })}
              className={btn}
            >
              <Plus className="size-4" strokeWidth={2} />
            </button>
          }
        />
        <TooltipContent side="top">Zoom in</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-label="Fit view (show all)"
              onClick={() => fitView({ padding: 0.2, duration: 400 })}
              className={btn}
            >
              <Maximize className="size-4" strokeWidth={2} />
            </button>
          }
        />
        <TooltipContent side="top">Fit view</TooltipContent>
      </Tooltip>
    </Panel>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────────────────

interface WorkflowDiagramProps {
  graph: WorkflowGraph;
  containerId?: string;
  /**
   * When set, injects the "Project Database Schema" synthetic node above the
   * top-most ELK-laid row. Two sources:
   *
   *   - `source: 'api'`    — generated blueprints. Clicking the node POSTs to
   *                          `/api/database-schema` (read-through L2 cache).
   *                          Used by the home page result view.
   *
   *   - `source: 'inline'` — templates. Schema is hand-authored in code; we
   *                          skip the network entirely and open the modal
   *                          synchronously with the provided value. Used by
   *                          the template detail view — templates don't have
   *                          a Supabase row to read/write.
   *
   * Pass `undefined` (or omit) for blueprints that don't need a DB schema —
   * the canvas behaves exactly as before.
   */
  databaseSchema?:
  | {
    source: 'api';
    blueprintId: string;
    /**
     * Every schema-capable tool in the stack. `[0]` is the default —
     * single-tool stacks pass a single-element array and the picker stays
     * hidden. Multi-tool stacks pass all of them and the modal renders
     * the "Schema for: [tool ▾]" dropdown.
     */
    capabilities: ResolvedSchemaCapability[];
    /**
     * Per-Version Caches (Phase 4) — when set, the fetch lands on the
     * route's past-version branch. Null/undefined = live current.
     */
    versionId?: string | null;
    /**
     * Per-Version Caches (Phase 4) — invoked by the DB schema modal's
     * "Back to current version" CTA when previewing a past version
     * without a cache.
     */
    onBackToCurrent?: () => void;
  }
  | {
    source: 'inline';
    /** Map keyed by toolId, mirrors the L2 cache shape. */
    schemas: Record<string, DatabaseSchemaResponse>;
    capabilities: ResolvedSchemaCapability[];
  };
  /**
   * When set, enables the n8n Workflow Scaffold feature on primary nodes
   * whose dependency tools include an `export-n8n-json` capability. Two
   * sources, mirroring the `databaseSchema` prop's pattern:
   *
   *   - `source: 'api'`    — generated blueprints. Clicking a primary fires
   *                          `/api/n8n-scaffold` (read-through L2 cache).
   *                          Used by the home page result view.
   *
   *   - `source: 'inline'` — templates. Scaffolds are hand-authored in code
   *                          and hydrated SYNCHRONOUSLY into L1 when the
   *                          modal opens. No Supabase row, no OpenAI call.
   *                          Used by `TemplateDetailView`.
   *
   * Pass `undefined` to suppress the feature (version preview, blueprint
   * without n8n primaries). `ResultTabs` makes those decisions; this
   * component just respects the presence/absence of the prop.
   */
  n8nScaffold?:
  | {
    source: 'api';
    blueprintId: string;
    /**
     * Per-Version Caches (Phase 4) — when set, the fetch lands on the
     * route's past-version branch. Null/undefined = live current.
     */
    versionId?: string | null;
    /**
     * Per-Version Caches (Phase 4) — invoked by the n8n modal's
     * "Back to current version" CTA when previewing a past version
     * without a cache.
     */
    onBackToCurrent?: () => void;
  }
  | {
    source: 'inline';
    /** Map keyed by primary node id. Same shape as the L2 cache column. */
    scaffolds: Record<string, N8nPrimaryEntry>;
  };
  /**
   * When set, enables the "Why this, not that?" side-panel feature on
   * catalog-resolvable dependency tiles. Two sources, mirroring
   * `databaseSchema` and `n8nScaffold`:
   *
   *   - `source: 'api'`    — generated blueprints. Clicking a tool fires
   *                          `/api/architecture-decisions` (read-through
   *                          L2 cache).
   *   - `source: 'inline'` — templates. Pre-frozen entries shipped in
   *                          `Template.body.architecture_decisions`,
   *                          hydrated into L1 on mount. Zero LLM calls.
   *                          Used by `TemplateDetailView`.
   *
   * Pass `undefined` to suppress the feature (version preview, templates
   * without inline ADR data, any non-blueprint surface).
   *
   * See [docs/Feature-Specification-Architecture-Decision-Records.md](../docs/Feature-Specification-Architecture-Decision-Records.md).
   */
  archDecisions?:
    | {
        source: 'api';
        blueprintId: string;
        /**
         * Per-Version Caches (Phase 3) — when the user is previewing a
         * past version, the canvas shows that version's workflow and the
         * ADR panel should read from `version_caches` for that version
         * (not the live blueprint cache). Undefined/null = current version.
         */
        versionId?: string | null;
        /**
         * Per-Version Caches (Phase 3) — invoked by the panel's
         * "Back to current version" CTA when the user clicks an Alternative
         * for a past-version tool that has no cache. The parent (ResultTabs)
         * uses this to clear `previewVersionId` and close the panel,
         * snapping the canvas back to current. Omit when not previewing
         * a past version.
         */
        onBackToCurrent?: () => void;
      }
    | {
        source: 'inline';
        /**
         * Map keyed by `tool_id` — alternatives for each tool the user
         * might click in the canonical stack. Empty arrays render as
         * the "no close alternatives stood out" state.
         */
        entriesByTool: Record<string, import('@/components/workflow/use-arch-decisions-cache').ArchDecisionsAlternative[]>;
      };
}

export function WorkflowDiagram({
  graph,
  containerId = 'workflow-diagram-container',
  databaseSchema,
  n8nScaffold,
  archDecisions,
}: WorkflowDiagramProps) {
  const { resolvedTheme } = useTheme();

  // Detect mobile: vertical layout when viewport < 1024px (lg breakpoint)
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    setIsMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  const elkDirection: 'RIGHT' | 'DOWN' = isMobile ? 'DOWN' : 'RIGHT';

  // Derive stable graph elements (positions all at 0,0)
  const baseElements = useMemo(() => buildGraphElements(graph), [graph]);
  const { rfEdges, heightByPrimary, widthByPrimary } = baseElements;

  // Resolve which primary nodes carry an n8n dependency tool. Empty set when
  // the feature is disabled (preview / template / no blueprintId). Memoized
  // separately from the rest of the graph build so toggling the feature
  // doesn't force a full ELK relayout — only the node `data` changes.
  //
  // Template (inline) mode has an EXTRA gate: even if a primary has an
  // n8n dependency tool, we only mark it as scaffold-ready if the
  // template author actually shipped an inline scaffold for it (audit
  // 2026-07-01). Without this, clicking a "has n8n" primary that isn't
  // in the authored scaffolds map opened the modal into an immediate
  // "No scaffold authored for this step in the template." error state —
  // which is really the UI showing an affordance for content that
  // doesn't exist. The gate makes the badge match reality: the lightning
  // affordance only appears on nodes the modal can actually populate.
  const n8nPrimaryIds: ReadonlySet<string> = useMemo(() => {
    if (!n8nScaffold) return new Set<string>();
    const withN8n = primaryNodesWithN8n(graph);
    if (n8nScaffold.source !== 'inline') return withN8n;
    const authored = new Set(Object.keys(n8nScaffold.scaffolds));
    return new Set(Array.from(withN8n).filter((id) => authored.has(id)));
  }, [n8nScaffold, graph]);

  // Hoist the ADR feature flag + click handler refs above the rfNodes
  // decoration so the decorator can fold them into node data. Defined
  // below in the "Architecture Decision Records state" block, but JS
  // hoisting + the closure pattern below mean the freshly-set handler
  // is read on every re-render. We tag the data field as a function
  // closure that captures the LATEST `handleArchToolClick` via the
  // `archToolClickRef` indirection so node data isn't recreated each
  // render (would force React Flow to re-diff every node) yet still
  // dispatches to the up-to-date callback.

  // Decorate the base rfNodes with the `hasN8nScaffold` flag — only the
  // primary nodes in `n8nPrimaryIds` get true. WorkflowBaseNode reads this
  // to render the lightning badge + hover affordance. Cheap shallow remap
  // when the n8n flag set changes; identity-stable otherwise so React Flow's
  // diffing stays efficient.
  //
  // Also folds in the ADR `onToolClick` handler when archDecisions is
  // enabled. Routed through a stable `useRef`-backed dispatcher so the
  // node data identity doesn't churn every time the closure of
  // `handleArchToolClick` changes — React Flow's per-node memo would
  // otherwise re-render every node on each parent re-render.
  const archToolClickRef = useRef<((toolId: string) => void) | null>(null);
  const stableArchToolDispatch = useMemo<((toolId: string) => void) | undefined>(
    () => {
      if (!archDecisions) return undefined;
      return (toolId: string) => archToolClickRef.current?.(toolId);
    },
    [archDecisions],
  );
  const rfNodes: Node[] = useMemo(() => {
    const hasN8nFlag = n8nPrimaryIds.size > 0;
    // Derive the gate from `archDecisions` (the original feature flag)
    // rather than from the memoized dispatcher — the react-compiler
    // lint rule otherwise flags reading a function that closes over a
    // ref as "ref access during render", even though `Boolean(fn)` just
    // tests existence and never calls the ref-reading closure.
    const hasArchHandler = Boolean(archDecisions);
    if (!hasN8nFlag && !hasArchHandler) return baseElements.rfNodes;
    return baseElements.rfNodes.map((n) => {
      const data = { ...n.data };
      if (n8nPrimaryIds.has(n.id)) data.hasN8nScaffold = true;
      if (hasArchHandler) data.onToolClick = stableArchToolDispatch;
      return { ...n, data };
    });
  }, [baseElements.rfNodes, n8nPrimaryIds, archDecisions, stableArchToolDispatch]);

  // Stable key — changes when node IDs change OR direction changes (mobile ↔ desktop)
  const graphKey = useMemo(
    () => `${graph.nodes.map((n) => n.id).join(',')}:${elkDirection}`,
    [graph.nodes, elkDirection]
  );

  // Snake-back wrap reads this to widen the gap on both sides of every
  // decision node so its branch label has room. Memoized so the set
  // identity is stable across re-renders that don't actually change the
  // graph topology.
  const decisionIds = useMemo(
    () =>
      new Set(
        graph.nodes
          .filter((n) => n.type === 'decision' && n.role !== 'tool')
          .map((n) => n.id),
      ),
    [graph.nodes],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(rfNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(rfEdges);

  // opacity: 0 while ELK computes; 1 after positions are ready
  const [isLayoutReady, setIsLayoutReady] = useState(false);

  // ── Database schema state ────────────────────────────────────────────────
  //
  // Phase 7.8 — the L1 cache + fetch routing lives in `useDatabaseSchemaCache`
  // (see [components/workflow/use-database-schema-cache.ts]). Modal open
  // state stays here because the canvas click handler needs it.
  const [schemaModalOpen, setSchemaModalOpen] = useState(false);
  const dbSchemaCache = useDatabaseSchemaCache(
    databaseSchema as DatabaseSchemaSource | null | undefined,
    { modalOpen: schemaModalOpen },
  );
  const {
    selectedToolId,
    setSelectedToolId,
    activeCapability,
    activeSchema,
    status: schemaStatus,
    error: schemaError,
    isFetching: isFetchingSchema,
    fetchSchemaForTool,
  } = dbSchemaCache;

  const onActivateSchemaNode = useCallback(() => {
    if (!activeCapability) return;
    setSchemaModalOpen(true);
    void fetchSchemaForTool(activeCapability.toolId);
  }, [activeCapability, fetchSchemaForTool]);

  const onSelectTool = useCallback(
    (toolId: string) => {
      setSelectedToolId(toolId);
      setSchemaModalOpen(true);
      void fetchSchemaForTool(toolId);
    },
    [fetchSchemaForTool, setSelectedToolId],
  );

  // ── n8n Scaffold state ────────────────────────────────────────────────────
  //
  // Phase 7.8 — L1 cache + fetch logic live in `useN8nScaffoldCache`
  // (see [components/workflow/use-n8n-scaffold-cache.ts]). Modal open
  // state stays here because the canvas click handler reads it.
  const n8nCache = useN8nScaffoldCache(
    n8nScaffold as N8nScaffoldSource | null | undefined,
  );
  const {
    parentByPrimary: n8nParentByPrimary,
    subByKey: n8nSubByKey,
    fetchParent: fetchN8nParent,
    fetchSubWorkflow: fetchN8nSubWorkflow,
  } = n8nCache;

  // Modal state — which primary's modal is open + which tab is active.
  const [n8nModalOpen, setN8nModalOpen] = useState(false);
  const [n8nActivePrimaryId, setN8nActivePrimaryId] = useState<string | null>(null);
  const [n8nActiveTab, setN8nActiveTab] = useState<string>('parent');

  // Lookup helper — the modal's primary-node-label header comes from here.
  // Reads off the graph so a previewed version's labels render correctly.
  const getPrimaryLabel = useCallback(
    (primaryId: string): string => {
      const node = graph.nodes.find((n) => n.id === primaryId);
      return node?.data?.label?.trim() || 'Workflow step';
    },
    [graph.nodes],
  );

  // ── Architecture Decision Records state ──────────────────────────────────
  //
  // L1 cache + AbortController-aware fetcher live in
  // `useArchDecisionsCache` (see [components/workflow/use-arch-decisions-cache.ts]).
  // Panel-open state + the currently-clicked tool id stay here because they
  // drive the dependency-tile click handler that's threaded into node data.
  //
  // Auto-switch (spec § 2.4 + § 12): when the user clicks a different
  // tool while the panel is already open, we DON'T close + reopen — we
  // swap the active tool id, and the cache hook aborts any prior in-
  // flight fetch on the previous tool. The panel itself is controlled,
  // so the swap is just two setState calls.
  const archCache = useArchDecisionsCache(
    archDecisions as ArchDecisionsSource | null | undefined,
  );
  const {
    entriesByTool: archEntriesByTool,
    fetchAlternatives: fetchArchAlternatives,
    getEntry: getArchEntry,
  } = archCache;
  const [archPanelOpen, setArchPanelOpen] = useState(false);
  const [archActiveToolId, setArchActiveToolId] = useState<string | null>(null);

  const handleArchToolClick = useCallback(
    (toolId: string) => {
      if (!archDecisions) return;
      setArchActiveToolId(toolId);
      setArchPanelOpen(true);
      // Fire-and-forget — the hook short-circuits L1 hits and aborts any
      // in-flight prior fetch when a different tool is requested.
      void fetchArchAlternatives(toolId);
    },
    [archDecisions, fetchArchAlternatives],
  );

  const closeArchPanel = useCallback(() => {
    setArchPanelOpen(false);
    // Leave `archActiveToolId` set so a re-open of the same tool feels
    // continuous (and the L1 cache still returns it instantly). The next
    // different-tool click resets it via `handleArchToolClick`.
  }, []);

  // Sync the ref so the stable dispatcher (folded into node data above)
  // always dispatches to the latest handler closure without invalidating
  // node identity on every re-render. Pairs with `stableArchToolDispatch`.
  useEffect(() => {
    archToolClickRef.current = handleArchToolClick;
    return () => {
      archToolClickRef.current = null;
    };
  }, [handleArchToolClick]);

  // Resolve the clicked tool's catalog metadata for the panel header.
  // `getToolById` returns the slim client-safe row (displayName + website
  // — enough for the ToolLogo + title). Null when the tool was renamed/
  // removed from the catalog after the blueprint was generated — the
  // panel renders nothing in that case (clickedTool=null gate).
  const archClickedTool = useMemo(() => {
    if (!archActiveToolId) return null;
    const t = getToolById(archActiveToolId);
    if (!t) return null;
    return {
      id: t.id,
      displayName: t.displayName,
      websiteUrl: t.website,
    };
  }, [archActiveToolId]);

  // Translate the L1 cache entry → panel state. The retry handler re-
  // invokes the cache fetcher for the current tool; the hook re-runs
  // through the error-retry branch.
  const archPanelState = useMemo<ArchDecisionsPanelState>(() => {
    if (!archActiveToolId) return { status: 'loading' };
    const entry = getArchEntry(archActiveToolId) ?? archEntriesByTool[archActiveToolId];
    if (!entry) return { status: 'loading' };
    switch (entry.status) {
      case 'loading':
        return { status: 'loading' };
      case 'empty':
        return { status: 'empty' };
      case 'success':
        return { status: 'success', alternatives: entry.alternatives };
      case 'no-cache-for-version':
        // Per-Version Caches (Phase 3) — past version had no
        // Alternatives generated for this tool. The CTA both closes
        // the panel locally AND clears the parent's
        // previewVersionId (via `archDecisions.onBackToCurrent`),
        // snapping the canvas back to current. Fall back to just
        // closing the panel when the parent didn't supply
        // onBackToCurrent — current-version code paths can't actually
        // hit this branch (the route only returns
        // `VERSION_HAS_NO_CACHE` for past versions) but the panel
        // still needs a valid handler at the type level.
        return {
          status: 'no-cache-for-version',
          onBackToCurrent: () => {
            setArchPanelOpen(false);
            // `no-cache-for-version` is only ever produced by the API
            // source — the inline path's hydration always lands as
            // `success` or `empty`. Narrow before invoking so the
            // discriminated union accepts the access; the inline arm
            // genuinely has no back-to-current handler (templates are
            // versionless).
            if (archDecisions?.source === 'api') archDecisions.onBackToCurrent?.();
          },
        };
      case 'auth-required':
        return { status: 'auth-required' };
      case 'error':
        return {
          status: 'error',
          onRetry: () => {
            void fetchArchAlternatives(archActiveToolId);
          },
        };
    }
  }, [
    archActiveToolId,
    archEntriesByTool,
    fetchArchAlternatives,
    getArchEntry,
    // Narrow to the api arm before reading — the inline arm has no
    // `onBackToCurrent`, so reading it unconditionally would break the
    // discriminated union check (and the value is always undefined for
    // inline anyway).
    archDecisions?.source === 'api' ? archDecisions.onBackToCurrent : undefined,
  ]);


  // ── Keyboard activation (Enter / Space on focused n8n primary) ───────────
  //
  // React Flow v12 has `onNodeClick` for mouse interaction but NO equivalent
  // keyboard callback. With `nodesFocusable={true}` (already set below) the
  // node WRAPPER gets a tabIndex, but pressing Enter on it does nothing by
  // default. We bridge that gap here with a document-level listener that:
  //
  //   1. Only fires when an n8n primary is enabled
  //   2. Checks document.activeElement is a `.react-flow__node` element
  //   3. Reads its `data-id` attribute (React Flow sets this) and matches
  //      against the n8n primary set
  //   4. Replicates the click handler's open-and-fetch logic
  //
  // Why document-level vs scoped: scoping to the canvas div doesn't help
  // because focus lives on the wrapper itself, which is INSIDE our canvas.
  // A document listener with the activeElement check has the same effective
  // scope and is the React Flow community's standard pattern for this gap.
  useEffect(() => {
    if (!n8nScaffold || n8nPrimaryIds.size === 0) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const target = document.activeElement;
      if (!(target instanceof HTMLElement)) return;
      if (!target.classList.contains('react-flow__node')) return;
      const nodeId = target.getAttribute('data-id');
      if (!nodeId || !n8nPrimaryIds.has(nodeId)) return;
      // preventDefault stops Space from page-scrolling AND keeps Enter from
      // triggering any React Flow keyboard shortcut we might not know about.
      e.preventDefault();
      setN8nActivePrimaryId(nodeId);
      setN8nActiveTab('parent');
      setN8nModalOpen(true);
      const existing = n8nParentByPrimary[nodeId];
      if (!existing || existing.status === 'error') {
        void fetchN8nParent(nodeId);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [n8nScaffold, n8nPrimaryIds, n8nParentByPrimary, fetchN8nParent]);

  // Edge / marker / label colors resolved to concrete rgb() once on the client
  // (theme-independent — raw stone tokens) so the PNG export keeps them.
  const edgeColors = useMemo(() => resolveEdgeColors(), []);

  // Outermost element wrapping the diagram — the PNG export captures this.
  // It carries `.workflow-canvas`, so the clone keeps the `--workflow-*` CSS
  // vars in scope and edges/handles export with the correct colors.
  const containerRef = useRef<HTMLDivElement>(null);

  // Synthetic database node — injected ONLY when caller passes `databaseSchema`.
  // ELK never sees it (we don't add it to `graph.nodes`), so it doesn't perturb
  // the layout of the actual workflow. It starts off-screen and is repositioned
  // by `handleLayoutDone` once we know where the top-most ELK row sits.
  const databaseSchemaRfNode: Node | null = useMemo(() => {
    if (!databaseSchema || !activeCapability) return null;
    return {
      id: DATABASE_SCHEMA_NODE_ID,
      type: 'database_schema',
      // Start hidden — `handleLayoutDone` repositions and `isLayoutReady`
      // fades the whole canvas in together.
      position: { x: 0, y: -10_000 },
      data: {
        // Node label reflects the currently selected DB (or first one).
        // When the user picks a different DB inside the modal, the node's
        // displayed tool name updates on the next render.
        capabilityTag: activeCapability.tag,
        toolDisplayName: activeCapability.toolDisplayName,
        isFetching: isFetchingSchema,
        onActivate: onActivateSchemaNode,
      },
      draggable: false,
      selectable: false,
    };
  }, [databaseSchema, activeCapability, isFetchingSchema, onActivateSchemaNode]);

  // Track the previous graphKey so we can switch strategies inside the
  // sync effect: a fresh graphKey means a brand-new graph topology
  // (different blueprint, mobile↔desktop direction flip) and the
  // canvas must drop everything from prev. A repeat graphKey means
  // data churn from parent prop refs changing (e.g. ADR side-panel
  // opens; archDecisions becomes a fresh object literal) and prev
  // already holds the laid-out positions we want to keep.
  const lastSyncedGraphKeyRef = useRef<string | null>(null);

  // Sync nodes/edges into React Flow whenever their references change.
  //
  // Two regimes:
  //
  //   1. GRAPH CHANGE (graphKey differs from last sync) — switching
  //      to a different blueprint, or mobile↔desktop direction flip.
  //      The PREV state holds the OLD graph's nodes; merging would
  //      leave them behind as zombies (because their ids aren't in
  //      `nextIds`, they'd fall into `preservedExtras`). Worse, those
  //      zombies confuse `useNodesInitialized()` and ELK never gets
  //      a clean trigger to lay the new graph out — that's the "spin
  //      forever when I open a different blueprint" bug.
  //
  //      So when graphKey changed, replace state with `rfNodes` as-is.
  //      Every node starts at its initial `{ x: 0, y: 0 }`; the
  //      `setIsLayoutReady(false)` effect below shows the spinner;
  //      ELK runs (graphKey is now distinct from its own
  //      `lastKey.current`) and `handleLayoutDone` repositions
  //      everything. The synthetic DB node gets re-added by its own
  //      effect on the next render.
  //
  //   2. DATA CHURN (graphKey matches last sync) — the parent re-
  //      rendered and ref-unstable props (`archDecisions`,
  //      `databaseSchema`, `n8nScaffold`) cascaded through to a fresh
  //      `rfNodes` ref. The DATA payload may have changed (e.g.
  //      `onToolClick` got re-bound) but every node still sits at the
  //      pre-layout `(0, 0)` because `rfNodes` is built from
  //      `buildGraphElements`. A naive `setNodes(rfNodes)` would
  //      collapse the laid-out graph onto the origin — the bug your
  //      screenshot showed where every node piled behind the Output
  //      card.
  //
  //      Instead, merge: each node's data comes from `rfNodes`, but
  //      its position is taken from prev. Any prev nodes whose ids
  //      aren't in `rfNodes` (most notably the synthetic
  //      database-schema node managed by the effect on line ~1294)
  //      are preserved so there's no one-render flash.
  useEffect(() => {
    const graphChanged = lastSyncedGraphKeyRef.current !== graphKey;
    lastSyncedGraphKeyRef.current = graphKey;
    if (graphChanged) {
      setNodes(rfNodes);
      setEdges(rfEdges);
      return;
    }
    setNodes((prev) => {
      const prevById = new Map(prev.map((n) => [n.id, n]));
      const nextIds = new Set(rfNodes.map((n) => n.id));
      const merged = rfNodes.map((n) => {
        const previous = prevById.get(n.id);
        if (!previous) return n;
        return { ...n, position: previous.position };
      });
      const preservedExtras = prev.filter((n) => !nextIds.has(n.id));
      return [...merged, ...preservedExtras];
    });
    setEdges(rfEdges);
  }, [rfNodes, rfEdges, setNodes, setEdges, graphKey]);

  // Reset layout-ready ONLY when the graph topology truly changes —
  // i.e. node ids or direction (mobile ↔ desktop). `graphKey` is the
  // same key `ElkLayoutRunner` uses to gate re-runs (line 354), so the
  // spinner's lifecycle stays in lockstep with actual ELK work.
  //
  // Why a separate effect: reference-unstable parent props (the result
  // of `databaseSchemaProps`/`n8nScaffoldProps`/`archDecisionsProps`
  // being fresh object literals in ResultTabs) flow through to
  // `rfNodes` via deps — so the previous combined effect re-fired on
  // every parent re-render and ran `setIsLayoutReady(false)` even
  // though `graphKey === lastKey` left ELK doing nothing. The spinner
  // then sat in front of the already-rendered diagram until something
  // else forced `handleLayoutDone` to fire and flip ready back to
  // true. That's the "loading appears suddenly out of nowhere" bug.
  useEffect(() => {
    setIsLayoutReady(false);
  }, [graphKey]);

  // Synthetic DB node: append / update / remove WITHOUT touching layout state.
  // Position is repositioned by `handleLayoutDone`; here we only refresh
  // `data` (capability label, isFetching flag). The memoized
  // `databaseSchemaRfNode` always carries the off-screen default position
  // `{ x: 0, y: -10_000 }` — naive replace would wipe the laid-out position
  // every time the schema modal opens or its deps shift (the bug where the
  // DB node disappeared after a canvas drag).
  useEffect(() => {
    setNodes((prev) => {
      const existing = prev.find((n) => n.id === DATABASE_SCHEMA_NODE_ID);
      const without = prev.filter((n) => n.id !== DATABASE_SCHEMA_NODE_ID);
      if (!databaseSchemaRfNode) return without;
      // Preserve the laid-out position if `handleLayoutDone` already moved
      // the node into place; otherwise use the off-screen default and let
      // the layout pass position it. The -9_000 threshold is paired with
      // the -10_000 off-screen default in `databaseSchemaRfNode` — any
      // position above -9000 means the layout has run and we should keep
      // it. A workflow can legitimately have negative y (ELK padding,
      // snake-back rows starting at small negative x); -9000 sits in the
      // gap nobody uses so it stays a unique sentinel.
      const preservedPosition =
        existing && existing.position.y > -9_000
          ? existing.position
          : databaseSchemaRfNode.position;
      return [...without, { ...databaseSchemaRfNode, position: preservedPosition }];
    });
  }, [databaseSchemaRfNode, setNodes]);

  const handleLayoutDone = useCallback(
    (positions: ElkPosition[]) => {
      if (positions.length > 0) {
        // Apply snake-back wrap (RIGHT direction only). For DOWN we keep ELK's
        // native vertical stacking. The transform is a no-op when the chain is
        // ≤ 6 nodes.
        // Decision nodes need a lot of extra room on both sides for their
        // branch labels (Paid / Free / Yes / No) which render in the middle
        // of the edge. The label itself is ~40-50px wide INSIDE its filled
        // pill background, and the diamond's rotated inner square extends
        // ~2px past the 240px container — at the 40px base gap the diamond
        // and the next card visually butt up against the label.
        //
        // 180px of extra gap (40 base + 180 = 220 total around a decision)
        // leaves ~85px of clearly-visible dashed line on each side of the
        // label, matching the rest of the diagram's rhythm.
        const wrapped =
          elkDirection === 'RIGHT'
            ? applySnakeBackWrap(positions, {
              nodesPerRow: 5,
              nodeGapX: 40,
              rowGapY: 160,
              decisionIds,
              decisionExtraGapX: 180,
            })
            : positions;

        // Anchor the synthetic database node directly above the workflow's
        // INPUT node. Previously it was centered over the whole top row, but
        // that read as detached when the snake-back lays multiple primaries
        // on the top row. Sitting above the input also visually communicates
        // "schema is consulted at the entry point" — which it is.
        let dbNodePos: { x: number; y: number } | null = null;
        if (databaseSchema && wrapped.length > 0) {
          const inputId =
            graph.nodes.find((n) => n.type === 'input' && n.role !== 'tool')?.id ?? null;
          const inputPos = inputId ? wrapped.find((p) => p.id === inputId) : null;
          // Fall back to the topmost node if no input is declared (defensive).
          const anchor =
            inputPos ??
            wrapped.reduce((min, p) => (p.y < min.y ? p : min), wrapped[0]);
          dbNodePos = {
            x: anchor.x + anchor.width / 2 - DATABASE_SCHEMA_NODE_W / 2,
            y: anchor.y - DATABASE_SCHEMA_NODE_H - DATABASE_SCHEMA_NODE_GAP,
          };
        }

        setNodes((prev) =>
          prev.map((n) => {
            if (n.id === DATABASE_SCHEMA_NODE_ID && dbNodePos) {
              return { ...n, position: dbNodePos };
            }
            const p = wrapped.find((pos) => pos.id === n.id);
            return p ? { ...n, position: { x: p.x, y: p.y } } : n;
          })
        );

        const posById = new Map(wrapped.map((p) => [p.id, p]));

        // Phase 7.2 — single bundled pass: groups edges by target, then
        // rotates IN handles so converging edges fan in from distinct
        // sides instead of stacking on one handle.
        setEdges((prev) => {
          type EdgeInput = Parameters<typeof resolveBundledFlowEdgeHandles>[0][number];
          const eligible = prev
            .map<EdgeInput | null>((edge) => {
              const wfEdge = graph.edges.find((x) => x.id === edge.id);
              if (!wfEdge || (wfEdge.kind ?? 'flow') !== 'flow') return null;
              const srcP = posById.get(edge.source);
              const tgtP = posById.get(edge.target);
              if (!srcP || !tgtP) return null;
              const srcN = graph.nodes.find((n) => n.id === edge.source);
              const tgtN = graph.nodes.find((n) => n.id === edge.target);
              if (!srcN || !tgtN || isToolNode(srcN) || isToolNode(tgtN)) return null;
              return {
                id: edge.id,
                source: edge.source,
                target: edge.target,
                sourceRect: { x: srcP.x, y: srcP.y, width: srcP.width, height: srcP.height },
                targetRect: { x: tgtP.x, y: tgtP.y, width: tgtP.width, height: tgtP.height },
                sourceNodeType: srcN.type,
                targetNodeType: tgtN.type,
                edgeLabel: wfEdge.label,
              };
            })
            .filter((e): e is EdgeInput => e !== null);

          const handlesById = resolveBundledFlowEdgeHandles(eligible);
          return prev.map((edge) => {
            const handles = handlesById.get(edge.id);
            return handles ? { ...edge, ...handles } : edge;
          });
        }
        );
      }
      // Fade in even if positions were empty (fallback)
      setIsLayoutReady(true);
    },
    [graph.edges, graph.nodes, setEdges, setNodes, databaseSchema, elkDirection, decisionIds]
  );

  if (!rfNodes.length) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        No workflow data available.
      </div>
    );
  }

  // Edge stroke, arrow marker and label colors all live here with RESOLVED
  // colors (not `var()`), so the html-to-image PNG export keeps them.
  const defaultEdgeOptions = {
    type: 'default' as const,
    zIndex: 1,
    style: {
      stroke: edgeColors.edge,
      strokeWidth: 1.5,
      strokeDasharray: '6 6',
    },
    markerEnd: {
      type: MarkerType.ArrowClosed,
      width: 16,
      height: 16,
      color: edgeColors.edge,
    },
    labelStyle: {
      fill: edgeColors.labelFill,
      fontWeight: 500,
      fontSize: '0.75rem',
    },
    labelBgStyle: {
      fill: edgeColors.labelBg,
      stroke: edgeColors.labelStroke,
      strokeWidth: 1,
    },
    labelBgPadding: [6, 2] as [number, number],
    labelBgBorderRadius: 16,
  };

  return (
    <div className="flex h-full flex-col">
      {databaseSchema && activeCapability && (
        <DatabaseSchemaModal
          open={schemaModalOpen}
          onClose={() => setSchemaModalOpen(false)}
          status={schemaStatus}
          schema={activeSchema}
          errorMessage={schemaError}
          // Retry re-fires the same fetch for the currently-active tool.
          onRetry={() => void fetchSchemaForTool(activeCapability.toolId)}
          filenamePrefix={activeCapability.toolId}
          // Always pass the full tools list; the modal hides the picker when
          // the list has only one entry, so single-DB blueprints look the same.
          tools={databaseSchema.capabilities.map((c) => ({
            toolId: c.toolId,
            toolDisplayName: c.toolDisplayName,
          }))}
          selectedToolId={activeCapability.toolId}
          onSelectTool={onSelectTool}
          // Per-Version Caches (Phase 4) — past version had no DB
          // schema generated. The CTA closes the modal locally then
          // invokes the parent's callback (clear previewVersionId).
          onBackToCurrent={
            databaseSchema.source === 'api' && databaseSchema.onBackToCurrent
              ? () => {
                  setSchemaModalOpen(false);
                  databaseSchema.onBackToCurrent?.();
                }
              : undefined
          }
        />
      )}
      {archDecisions && (
        <ArchDecisionsPanel
          open={archPanelOpen}
          onClose={closeArchPanel}
          clickedTool={archClickedTool}
          state={archPanelState}
        />
      )}
      {n8nScaffold && n8nActivePrimaryId && (() => {
        const primaryId = n8nActivePrimaryId;
        const rawParentEntry: N8nParentEntry =
          n8nParentByPrimary[primaryId] ?? { status: 'loading' };

        // Per-Version Caches (Phase 4) — inject the "Back to current
        // version" callback into the no-cache state. The hook only
        // knows the L1 status; the callback (close modal + clear
        // parent's previewVersionId) is a WorkflowDiagram concern.
        const n8nBackToCurrent =
          n8nScaffold.source === 'api' && n8nScaffold.onBackToCurrent
            ? () => {
                setN8nModalOpen(false);
                n8nScaffold.onBackToCurrent?.();
              }
            : undefined;
        const parentEntry: N8nParentEntry =
          rawParentEntry.status === 'no-cache-for-version'
            ? { status: 'no-cache-for-version', onBackToCurrent: n8nBackToCurrent }
            : rawParentEntry;

        // Derive the modal's `subWorkflows` from L1 by stripping the
        // primary-id prefix. We do this here (not at write time) so a
        // future switch to a different primary doesn't carry stale entries
        // — the prefix filter is the source of truth.
        const subWorkflows: Record<string, N8nSubWorkflowState> = {};
        const prefix = `${primaryId}::`;
        for (const [key, entry] of Object.entries(n8nSubByKey)) {
          if (!key.startsWith(prefix)) continue;
          const subId = key.slice(prefix.length);
          // Same callback injection for sub-workflows that hit
          // VERSION_HAS_NO_CACHE.
          const injectedState =
            entry.state.status === 'no-cache-for-version'
              ? { status: 'no-cache-for-version' as const, onBackToCurrent: n8nBackToCurrent }
              : entry.state;
          subWorkflows[subId] = { ...entry, state: injectedState };
        }

        // Anchor metadata for Generate / Retry — derived from the cached
        // parent's nodes. Only resolvable when parent is successful;
        // before then the user can't have clicked a Generate button anyway
        // (the parent tab is showing the loading/error state).
        const anchors: ExecuteWorkflowAnchor[] =
          parentEntry.status === 'success'
            ? executeWorkflowAnchorsFromParent(parentEntry.scaffold.n8n_json)
            : [];
        const anchorById = new Map(anchors.map((a) => [a.id, a]));

        return (
          <N8nScaffoldModal
            open={n8nModalOpen}
            onClose={() => setN8nModalOpen(false)}
            primaryNodeLabel={getPrimaryLabel(primaryId)}
            parent={parentEntry}
            onRetryParent={() => void fetchN8nParent(primaryId)}
            subWorkflows={subWorkflows}
            onGenerateSubWorkflow={(subId) => {
              const anchor = anchorById.get(subId);
              if (!anchor) return;
              // Switch to the new tab eagerly so the user sees the
              // loading state without an extra click.
              setN8nActiveTab(subId);
              void fetchN8nSubWorkflow(primaryId, anchor);
            }}
            onRetrySubWorkflow={(subId) => {
              const anchor = anchorById.get(subId);
              if (!anchor) return;
              void fetchN8nSubWorkflow(primaryId, anchor);
            }}
            activeKey={n8nActiveTab}
            onSelectTab={setN8nActiveTab}
            filenamePrefix={getPrimaryLabel(primaryId)}
          />
        );
      })()}
      <div
        ref={containerRef}
        id={containerId}
        className="workflow-canvas min-h-[420px] flex-1"
        data-workflow-canvas
        data-workflow-ready={isLayoutReady ? 'true' : 'false'}
        style={{ minHeight: 420 }}
      >
        {/* Opacity toggle: mount invisible, fade in after ELK resolves */}
        <div
          style={{
            position: 'relative', // anchor for the mobile gesture hint overlay (audit § 3.x)
            height: '100%',
            opacity: isLayoutReady ? 1 : 0,
            transition: isLayoutReady ? 'opacity 0.35s ease' : 'none',
            pointerEvents: isLayoutReady ? 'auto' : 'none',
          }}
        >
          <MobileGestureHint visible={isLayoutReady} />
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
            // Click → n8n modal when the node is in the n8n set. Otherwise
            // React Flow's default behavior (selection / drag) runs, since
            // we don't preventDefault on non-n8n clicks. Synthetic database
            // node has its own button inside, so React Flow's onNodeClick
            // never fires for it — guard is harmless either way.
            onNodeClick={(_e, node) => {
              if (!n8nScaffold) return;
              if (!n8nPrimaryIds.has(node.id)) return;
              setN8nActivePrimaryId(node.id);
              setN8nActiveTab('parent');
              setN8nModalOpen(true);
              // Fire the parent fetch only if we don't have a cached
              // payload OR last attempt errored. Lets the user retry by
              // closing + reopening without an extra "Try again" click.
              const existing = n8nParentByPrimary[node.id];
              if (!existing || existing.status === 'error') {
                void fetchN8nParent(node.id);
              }
            }}
          >
            {/* ELK layout runner — inside ReactFlow context for useNodesInitialized */}
            <ElkLayoutRunner
              graph={graph}
              graphKey={graphKey}
              heightByPrimary={heightByPrimary}
              widthByPrimary={widthByPrimary}
              direction={elkDirection}
              onDone={handleLayoutDone}
            />
            <AutoFitView isReady={isLayoutReady} />
            <WorkflowPngBridge isReady={isLayoutReady} targetRef={containerRef} />
            <Background variant={BackgroundVariant.Dots} gap={16} size={2} color="var(--dotbackground)" />
            <WorkflowToolbar />
            {/* MiniMap — tablet (md) + desktop only; hidden on mobile to save space. */}
            <MiniMap
              className="hidden md:block overflow-hidden"
              style={{
                width: 120,
                height: 88,
                borderRadius: 8,
                border: '1px solid var(--border-subtle)',
              }}
              pannable
              zoomable
              position="bottom-right"
            />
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

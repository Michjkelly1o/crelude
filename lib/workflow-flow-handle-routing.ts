/**
 * Picks React Flow source/target handle ids for flow edges after layout,
 * so connections follow the geometric direction between nodes (Figma-flexible routing).
 *
 * Handle ids: flow-out-{n|e|s|w} (source), flow-in-{n|e|s|w} (target).
 */

export type FlowHandleSide = 'n' | 'e' | 's' | 'w';

const VEC: Record<FlowHandleSide, { x: number; y: number }> = {
  n: { x: 0, y: -1 },
  e: { x: 1, y: 0 },
  s: { x: 0, y: 1 },
  w: { x: -1, y: 0 },
};

function bestSide(
  vx: number,
  vy: number,
  allowed: FlowHandleSide[]
): FlowHandleSide {
  const len = Math.hypot(vx, vy) || 1;
  const nx = vx / len;
  const ny = vy / len;
  let best = allowed[0] ?? 'e';
  let bestDot = -Infinity;
  for (const s of allowed) {
    const { x, y } = VEC[s];
    const d = nx * x + ny * y;
    if (d > bestDot) {
      bestDot = d;
      best = s;
    }
  }
  return best;
}

function normalizeWorkflowKind(
  t: string | undefined
): 'input' | 'process' | 'output' | 'decision' | 'default' {
  if (t === 'input') return 'input';
  if (t === 'output') return 'output';
  if (t === 'decision') return 'decision';
  if (t === 'process') return 'process';
  return 'default';
}

/** Detect alt-branch edges by label (matches WorkflowDiagram / ELK). */
function isAltBranchEdgeLabel(label: string | undefined | null): boolean {
  if (label == null) return false;
  return /^(no|free|fail|paywall|reject|denied|else)/i.test(label.trim());
}

const OUT_ALL: FlowHandleSide[] = ['n', 'e', 's', 'w'];
const IN_ALL: FlowHandleSide[] = ['n', 'e', 's', 'w'];
const OUT_INPUT: FlowHandleSide[] = ['n', 'e', 's'];
const IN_OUTPUT: FlowHandleSide[] = ['n', 'w', 's'];
const IN_INPUT: FlowHandleSide[] = ['n', 'e', 's'];

/**
 * When the target sits entirely below (or above) the source's bounding box,
 * we treat the edge as a "row transition" — the snake-back layout drops
 * between rows, and a vertical handle pair (SOUTH→NORTH or NORTH→SOUTH)
 * keeps the smoothstep edge clean instead of bending across the canvas via
 * WEST→EAST. The 8px slack absorbs decision-node height variance so a
 * same-row edge from a 240px diamond into a 168px process card doesn't
 * accidentally trip this branch.
 */
const ROW_SLACK_PX = 8;
function rowTransitionDirection(
  sr: { y: number; height: number },
  tr: { y: number; height: number },
): 'down' | 'up' | null {
  if (tr.y > sr.y + sr.height + ROW_SLACK_PX) return 'down';
  if (tr.y + tr.height < sr.y - ROW_SLACK_PX) return 'up';
  return null;
}

export function resolveFlowEdgeHandles(args: {
  sourceRect: { x: number; y: number; width: number; height: number };
  targetRect: { x: number; y: number; width: number; height: number };
  sourceNodeType: string | undefined;
  targetNodeType: string | undefined;
  edgeLabel?: string | null;
}): { sourceHandle: string; targetHandle: string } {
  const {
    sourceRect: sr,
    targetRect: tr,
    sourceNodeType,
    targetNodeType,
    edgeLabel,
  } = args;

  const scx = sr.x + sr.width / 2;
  const scy = sr.y + sr.height / 2;
  const tcx = tr.x + tr.width / 2;
  const tcy = tr.y + tr.height / 2;

  const vOutX = tcx - scx;
  const vOutY = tcy - scy;
  const vInX = scx - tcx;
  const vInY = scy - tcy;

  const sk = normalizeWorkflowKind(sourceNodeType);
  const tk = normalizeWorkflowKind(targetNodeType);
  const isAlt = isAltBranchEdgeLabel(edgeLabel);

  const outAllowed: FlowHandleSide[] =
    sk === 'input' ? OUT_INPUT : OUT_ALL;
  const inAllowed: FlowHandleSide[] =
    tk === 'output' ? IN_OUTPUT : tk === 'input' ? IN_INPUT : IN_ALL;

  // Alt-branch from decision: pin SOUTH out, NORTH in (matches ELK routing — clean drop-in).
  if (sk === 'decision' && isAlt) {
    return {
      sourceHandle: `flow-out-s`,
      targetHandle: `flow-in-${inAllowed.includes('n') ? 'n' : bestSide(vInX, vInY, inAllowed)}`,
    };
  }

  // Row-transition pass (snake-back / multi-row layouts). When target is
  // CLEARLY below or above the source, prefer the vertical handle pair so
  // the smoothstep edge drops between rows instead of arcing across the
  // canvas. Within-row edges (same y band) fall through to dot-product.
  const rowDir = rowTransitionDirection(sr, tr);
  if (rowDir === 'down' && outAllowed.includes('s') && inAllowed.includes('n')) {
    return { sourceHandle: 'flow-out-s', targetHandle: 'flow-in-n' };
  }
  if (rowDir === 'up' && outAllowed.includes('n') && inAllowed.includes('s')) {
    return { sourceHandle: 'flow-out-n', targetHandle: 'flow-in-s' };
  }

  let outSide = bestSide(vOutX, vOutY, outAllowed);
  let inSide = bestSide(vInX, vInY, inAllowed);

  if (sk === 'input' && outSide === 'w') outSide = bestSide(vOutX, vOutY, OUT_INPUT);
  if (tk === 'input' && inSide === 'w') inSide = bestSide(vInX, vInY, IN_INPUT);
  if (tk === 'output' && inSide === 'e') inSide = bestSide(vInX, vInY, IN_OUTPUT);

  return {
    sourceHandle: `flow-out-${outSide}`,
    targetHandle: `flow-in-${inSide}`,
  };
}

/**
 * Phase 7.2 — sibling-aware fan-out for dense edge clusters.
 *
 * `resolveFlowEdgeHandles` picks the best per-edge IN side in isolation,
 * so when 3+ edges converge on the same target node they all land on the
 * same handle and overlap. This wrapper:
 *
 *   1. Groups edges by target.
 *   2. For each group, sorts edges by their geometric "ideal" IN side.
 *   3. Walks the group: the first edge keeps its ideal side; subsequent
 *      edges rotate to the NEXT-best allowed side that hasn't been used
 *      yet (or the next-best with the fewest siblings).
 *
 * Net effect: 4 edges fanning into one primary use [w, n, s, e] instead
 * of all landing on `w`. Combined with the Phase-7.6 decision port
 * rotation, the practical clean-graph ceiling moves from ~15 to ~50
 * primaries (per the audit).
 *
 * Out-handles stay per-edge geometric — bundling only affects IN.
 */
export function resolveBundledFlowEdgeHandles<EdgeId extends string>(
  edges: ReadonlyArray<{
    id: EdgeId;
    source: string;
    target: string;
    sourceRect: { x: number; y: number; width: number; height: number };
    targetRect: { x: number; y: number; width: number; height: number };
    sourceNodeType: string | undefined;
    targetNodeType: string | undefined;
    edgeLabel?: string | null;
  }>,
): Map<EdgeId, { sourceHandle: string; targetHandle: string }> {
  // Pass 1 — compute per-edge IDEAL handles (the existing per-edge logic).
  type RankedEdge = {
    id: EdgeId;
    targetId: string;
    sourceHandle: string;
    /** Ideal IN side from `resolveFlowEdgeHandles`. */
    idealIn: FlowHandleSide;
    /** Allowed IN sides for the target (excludes input/output/decision quirks). */
    allowedIn: FlowHandleSide[];
    /** Geometry vector pointing FROM target center TO source center. */
    vInX: number;
    vInY: number;
  };
  const ranked: RankedEdge[] = edges.map((e) => {
    const ideal = resolveFlowEdgeHandles({
      sourceRect: e.sourceRect,
      targetRect: e.targetRect,
      sourceNodeType: e.sourceNodeType,
      targetNodeType: e.targetNodeType,
      edgeLabel: e.edgeLabel,
    });
    const scx = e.sourceRect.x + e.sourceRect.width / 2;
    const scy = e.sourceRect.y + e.sourceRect.height / 2;
    const tcx = e.targetRect.x + e.targetRect.width / 2;
    const tcy = e.targetRect.y + e.targetRect.height / 2;
    const vInX = scx - tcx;
    const vInY = scy - tcy;
    const tk = normalizeWorkflowKind(e.targetNodeType);
    const allowedIn: FlowHandleSide[] =
      tk === 'output' ? IN_OUTPUT : tk === 'input' ? IN_INPUT : IN_ALL;
    return {
      id: e.id,
      targetId: e.target,
      sourceHandle: ideal.sourceHandle,
      idealIn: (ideal.targetHandle.replace('flow-in-', '') as FlowHandleSide),
      allowedIn,
      vInX,
      vInY,
    };
  });

  // Pass 2 — group by target, rotate IN sides within each group.
  const byTarget = new Map<string, RankedEdge[]>();
  for (const r of ranked) {
    const list = byTarget.get(r.targetId) ?? [];
    list.push(r);
    byTarget.set(r.targetId, list);
  }

  const result = new Map<EdgeId, { sourceHandle: string; targetHandle: string }>();
  for (const [, group] of byTarget) {
    if (group.length === 1) {
      const e = group[0];
      result.set(e.id, {
        sourceHandle: e.sourceHandle,
        targetHandle: `flow-in-${e.idealIn}`,
      });
      continue;
    }

    // Fan-out: assign each edge in this group a distinct IN side, walking
    // out from the ideal side. The first edge keeps its ideal; the rest
    // pick the next side in `allowedIn` ranked by dot product to the
    // edge's own vIn vector. This keeps each edge as close to its ideal
    // as possible while avoiding stacking.
    const used = new Set<FlowHandleSide>();
    for (const e of group) {
      // Rank allowed sides by dot product to this edge's vIn — best first.
      const ranked = [...e.allowedIn].sort((a, b) => {
        const da = (e.vInX * VEC[a].x + e.vInY * VEC[a].y);
        const db = (e.vInX * VEC[b].x + e.vInY * VEC[b].y);
        return db - da;
      });
      let pick: FlowHandleSide = ranked[0];
      for (const s of ranked) {
        if (!used.has(s)) {
          pick = s;
          break;
        }
      }
      used.add(pick);
      result.set(e.id, {
        sourceHandle: e.sourceHandle,
        targetHandle: `flow-in-${pick}`,
      });
    }
  }
  return result;
}

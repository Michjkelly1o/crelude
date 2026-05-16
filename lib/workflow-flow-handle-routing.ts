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

  let outAllowed: FlowHandleSide[] =
    sk === 'input' ? OUT_INPUT : OUT_ALL;
  let inAllowed: FlowHandleSide[] =
    tk === 'output' ? IN_OUTPUT : tk === 'input' ? IN_INPUT : IN_ALL;

  let outSide = bestSide(vOutX, vOutY, outAllowed);
  let inSide = bestSide(vInX, vInY, inAllowed);

  if (sk === 'input' && outSide === 'w') {
    outSide = bestSide(vOutX, vOutY, OUT_INPUT);
  }
  if (tk === 'input' && inSide === 'w') {
    inSide = bestSide(vInX, vInY, IN_INPUT);
  }
  if (tk === 'output' && inSide === 'e') {
    inSide = bestSide(vInX, vInY, IN_OUTPUT);
  }

  if (sk === 'decision' && isAltBranchEdgeLabel(edgeLabel)) {
    if (outAllowed.includes('s')) outSide = 's';
  }

  return {
    sourceHandle: `flow-out-${outSide}`,
    targetHandle: `flow-in-${inSide}`,
  };
}

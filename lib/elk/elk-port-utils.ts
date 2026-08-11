/**
 * ELK layout utilities: port definitions, spacing constants, and node size helpers.
 * Single source of truth — replaces all hardcoded constants previously in WorkflowDiagram.tsx.
 */

// ── Spacing constants ──────────────────────────────────────────────────────────────────────

/** Primary workflow node width — desktop (sm breakpoint and above). */
export const PRIMARY_W = 300;
/**
 * Primary workflow node width — mobile (< 768px viewport).
 *
 * Phase 7.4. The desktop 300px width overflows a 375px viewport once
 * the diagram switches to vertical (DOWN) layout. 240px keeps the card
 * inside the visible canvas at the iPhone SE width with breathing room.
 *
 * This constant is a FALLBACK only — `WorkflowBaseNode` ships a
 * responsive Tailwind class (`w-[min(240px,100%)] sm:w-[min(280px,100%)]`)
 * so the rendered card is the single source of truth. ELK reads the
 * measured size, and falls back to one of these constants when the
 * measurement hasn't arrived yet (rare; only the first frame).
 */
export const PRIMARY_W_MOBILE = 240;
/** Primary node height — no tool dependencies. */
export const PRIMARY_H_NO_DEP = 168;
/** Primary node height — has tool dependencies (handle strip shown). */
export const PRIMARY_H_WITH_DEP = 228;

/**
 * Pick the right primary-node width given the current viewport.
 * Mobile cutoff matches Tailwind's `sm` breakpoint (640px).
 *
 * Server-side renders that don't have access to a window default to
 * the desktop width — the client's first paint corrects it once the
 * measurement bridge runs.
 */
export function getPrimaryNodeWidth(viewportWidth: number | null | undefined): number {
  if (viewportWidth == null) return PRIMARY_W;
  return viewportWidth < 768 ? PRIMARY_W_MOBILE : PRIMARY_W;
}
/** Decision diamond bounding box (square) — matches Figma outer frame. */
export const DECISION_W = 240;
export const DECISION_H = 240;
/** Tool chip width. */
export const TOOL_W = 140;
/** Horizontal gap between tool chips. */
export const TOOL_GAP_X = 14;
/** Vertical gap from bottom of primary node to top of tool chip row. */
export const TOOL_GAP_BELOW = 32;

// ── ELK algorithm configuration ────────────────────────────────────────────────────────────

/**
 * Threshold for enabling the hybrid snake-back layout in RIGHT direction.
 * At >6 primaries the horizontal chain gets unreadably long; ELK's
 * `wrapping.strategy=SINGLE_EDGE` folds row 1 left→right into row 2
 * right→left (per `docs/text-workflow-audit-06-2026.md` §Workflow.2).
 */
export const HYBRID_WRAP_THRESHOLD = 6;

export const ELK_LAYOUT_OPTIONS: Record<string, string> = {
  algorithm: 'layered',
  'elk.direction': 'RIGHT',
  'elk.edgeRouting': 'SPLINES',
  // Phase 7.audit-2026-06 — tightened from 130/80 because the prior values
  // left huge gaps once nodes shrank under the new text-length limits.
  'elk.layered.spacing.nodeNodeBetweenLayers': '90',
  'elk.spacing.nodeNode': '50',
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
  'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
  'elk.padding': '[top=40, bottom=40, left=40, right=40]',
  'elk.separateConnectedComponents': 'false',
};

// ── ELK port types ─────────────────────────────────────────────────────────────────────────

export type ElkPortDef = {
  id: string;
  properties: {
    'port.side': 'WEST' | 'EAST' | 'NORTH' | 'SOUTH';
    'port.index'?: string;
  };
};

/**
 * Build ELK port definitions for a primary workflow node.
 * Port suffixes match React Flow handle ids (`flow-in-w`, `flow-out-e`, …); ELK uses `${nodeId}:${handleId}`.
 *
 * We expose ports on all four cardinal sides so ELK can route alt-branch / cross-layer edges
 * (e.g. decision "No" → output's NORTH) cleanly. The post-ELK `resolveFlowEdgeHandles` picks the
 * final React Flow handle by node geometry, but ELK still needs the ports declared to route at all.
 */
export function buildPrimaryNodePorts(nodeId: string, _isDecision: boolean): ElkPortDef[] {
  return [
    { id: `${nodeId}:flow-in-w`, properties: { 'port.side': 'WEST' } },
    { id: `${nodeId}:flow-out-w`, properties: { 'port.side': 'WEST' } },
    { id: `${nodeId}:flow-in-e`, properties: { 'port.side': 'EAST' } },
    { id: `${nodeId}:flow-out-e`, properties: { 'port.side': 'EAST' } },
    { id: `${nodeId}:flow-in-n`, properties: { 'port.side': 'NORTH' } },
    { id: `${nodeId}:flow-out-n`, properties: { 'port.side': 'NORTH' } },
    { id: `${nodeId}:flow-in-s`, properties: { 'port.side': 'SOUTH' } },
    { id: `${nodeId}:flow-out-s`, properties: { 'port.side': 'SOUTH' } },
  ];
}

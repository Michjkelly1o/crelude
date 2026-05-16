/**
 * ELK layout utilities: port definitions, spacing constants, and node size helpers.
 * Single source of truth — replaces all hardcoded constants previously in WorkflowDiagram.tsx.
 */

// ── Spacing constants ──────────────────────────────────────────────────────────────────────

/** Primary workflow node width. */
export const PRIMARY_W = 300;
/** Primary node height — no tool dependencies. */
export const PRIMARY_H_NO_DEP = 168;
/** Primary node height — has tool dependencies (handle strip shown). */
export const PRIMARY_H_WITH_DEP = 228;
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

export const ELK_LAYOUT_OPTIONS: Record<string, string> = {
  algorithm: 'layered',
  'elk.direction': 'RIGHT',
  'elk.edgeRouting': 'SPLINES',
  'elk.layered.spacing.nodeNodeBetweenLayers': '130',
  'elk.spacing.nodeNode': '80',
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
  'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
  'elk.padding': '[top=60, bottom=60, left=60, right=60]',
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
 * Dependency tools are not separate graph nodes; flow routing uses the same ports regardless of deps.
 */
export function buildPrimaryNodePorts(nodeId: string, isDecision: boolean): ElkPortDef[] {
  const ports: ElkPortDef[] = [
    { id: `${nodeId}:flow-in-w`, properties: { 'port.side': 'WEST' } },
    { id: `${nodeId}:flow-out-e`, properties: { 'port.side': 'EAST' } },
  ];

  if (isDecision) {
    ports.push({
      id: `${nodeId}:flow-out-s`,
      properties: { 'port.side': 'SOUTH', 'port.index': '0' },
    });
  }

  return ports;
}

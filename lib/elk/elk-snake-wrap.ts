/**
 * Post-ELK snake-back wrap transform.
 *
 * ELK lays the primary workflow chain out in a single row (RIGHT direction).
 * For graphs with many nodes that single row becomes much wider than the
 * canvas — per `docs/text-workflow-audit-06-2026.md` §Workflow.2 the desired
 * shape is a serpentine "hybrid flow":
 *
 *   Node 1 -> Node 2 -> Node 3 -> Node 4 -> Node 5 ↓
 *   Node 10 <- Node 9 <- Node 8 <- Node 7 <- Node 6 <-
 *
 * ELK's built-in `wrapping.strategy=SINGLE_EDGE` is the natural fit but it
 * collapses the layout to a single point in combination with the
 * `FIXED_SIDE` port constraints the cardinal handle setup requires. This
 * module sidesteps that by running ELK in its default single-row mode and
 * re-positioning nodes here in a fixed-count grid.
 *
 * Algorithm:
 *   1. Sort positions by x ascending (= ELK's topological chain order).
 *   2. Slice the chain into rows of exactly `nodesPerRow` nodes (the last
 *      row may be shorter). Width-based packing was tried first but the
 *      measured card width varies with dependency-strip presence, which
 *      pushed the visible row count from the spec'd 5 down to 3 on some
 *      templates. Count-based is deterministic.
 *   3. Alternate row direction: even-indexed rows render left→right,
 *      odd-indexed rows render right→left. The first node of an odd row
 *      (logically the leftmost in chain order) gets the rightmost x, so
 *      the visual snake-back arrow goes straight down from the row above.
 *   4. Each row's vertical span is the max node height in that row;
 *      stack rows top to bottom with `rowGapY` between them.
 *
 * The post-ELK `resolveBundledFlowEdgeHandles` is run AFTER this transform
 * (see `WorkflowDiagram.handleLayoutDone`), so edge handle sides are
 * re-snapped to match the new geometry — no extra wiring needed here.
 *
 * Branch-heavy graphs: sorting by x merges parallel branches into a single
 * chain order. That's acceptable for the templates we ship today; if a
 * future template has multiple long branches we'll switch to a real
 * topological order keyed off `graph.edges`.
 */

import type { ElkPosition } from './elk-graph-builder';

export interface SnakeWrapOptions {
  /** How many nodes to place in each row before wrapping. */
  nodesPerRow: number;
  /** Horizontal gap between adjacent nodes in the same row. */
  nodeGapX: number;
  /** Vertical gap between row N and row N+1. */
  rowGapY: number;
  /**
   * Skip the transform entirely when the chain has at most this many nodes.
   * Threshold matches the user-visible spec line "If we have more than 6
   * Nodes" in `docs/text-workflow-audit-06-2026.md`.
   */
  minNodesToWrap?: number;
  /**
   * Node ids that should reserve extra horizontal breathing room on both
   * sides. Decision nodes carry branch labels (Paid / Free / Yes / No) that
   * sit in the middle of the edge — with a tight `nodeGapX` (40px) those
   * labels eat the entire visible dashed line and the diamond reads as
   * touching the next card.
   */
  decisionIds?: ReadonlySet<string>;
  /**
   * Additional gap added in front of AND after every decision node so its
   * branch label has room to render without overlapping either neighbour.
   * Added to `nodeGapX`, so a 40px base + 60px extra = 100px around the
   * decision.
   */
  decisionExtraGapX?: number;
}

export function applySnakeBackWrap(
  positions: ElkPosition[],
  options: SnakeWrapOptions,
): ElkPosition[] {
  const {
    nodesPerRow,
    nodeGapX,
    rowGapY,
    minNodesToWrap = 6,
    decisionIds,
    decisionExtraGapX = 60,
  } = options;
  if (positions.length <= minNodesToWrap) return positions;
  if (nodesPerRow < 1) return positions;

  /**
   * Gap between `left` and `right` adjacent in the chain. Returns the base
   * gap, bumped when either side is a decision node so its branch label can
   * fit without overlap.
   */
  const gapBetween = (left: ElkPosition, right: ElkPosition): number => {
    if (!decisionIds || decisionIds.size === 0) return nodeGapX;
    if (decisionIds.has(left.id) || decisionIds.has(right.id)) {
      return nodeGapX + decisionExtraGapX;
    }
    return nodeGapX;
  };

  // Sort by x; ties broken by y so a decision branch that ELK stacked
  // vertically keeps its relative order inside the chain.
  const sorted = [...positions].sort((a, b) =>
    a.x === b.x ? a.y - b.y : a.x - b.x,
  );

  // Slice into fixed-count rows
  type Row = ElkPosition[];
  const rows: Row[] = [];
  for (let i = 0; i < sorted.length; i += nodesPerRow) {
    rows.push(sorted.slice(i, i + nodesPerRow));
  }

  if (rows.length === 1) return positions;

  const rowHeights = rows.map((row) =>
    row.reduce((max, n) => Math.max(max, n.height), 0),
  );

  // Snake-back alignment: each row's "turn-into" edge has to line up with the
  // previous row's "turn-out" edge, otherwise the inter-row arrow has to jump
  // horizontally across the canvas.
  //   - l→r rows TURN OUT at their RIGHT edge → next r→l row TURNS IN at the
  //     same right edge, so its first node (rightmost in chain order) is
  //     placed flush with that x.
  //   - r→l rows TURN OUT at their LEFT edge → next l→r row starts placing
  //     at that left edge.
  // This guarantees a partial last row (e.g. a single output node) lands
  // directly under the previous row's turn-point instead of zooming to x=0.
  const result: ElkPosition[] = [];
  const rowRightEdges: number[] = [];
  const rowLeftEdges: number[] = [];
  let cursorY = 0;
  rows.forEach((row, rowIdx) => {
    const goLeft = rowIdx % 2 === 1;
    if (goLeft) {
      // Align this row's RIGHT edge to the previous (l→r) row's right edge.
      const targetRightEdge = rowRightEdges[rowIdx - 1] ?? Infinity;
      let cursorX = targetRightEdge;
      let leftmost = Infinity;
      for (let i = 0; i < row.length; i++) {
        const node = row[i];
        cursorX -= node.width;
        result.push({ ...node, x: cursorX, y: cursorY });
        leftmost = Math.min(leftmost, cursorX);
        const next = row[i + 1];
        cursorX -= next ? gapBetween(next, node) : 0;
      }
      rowRightEdges.push(targetRightEdge);
      rowLeftEdges.push(leftmost);
    } else {
      // Start this row at the previous (r→l) row's LEFT edge, or 0 for row 0.
      const startX = rowLeftEdges[rowIdx - 1] ?? 0;
      let cursorX = startX;
      let rightmost = -Infinity;
      for (let i = 0; i < row.length; i++) {
        const node = row[i];
        result.push({ ...node, x: cursorX, y: cursorY });
        rightmost = Math.max(rightmost, cursorX + node.width);
        const next = row[i + 1];
        cursorX += node.width + (next ? gapBetween(node, next) : 0);
      }
      rowRightEdges.push(rightmost);
      rowLeftEdges.push(startX);
    }
    cursorY += rowHeights[rowIdx] + rowGapY;
  });

  return result;
}

/**
 * Cross-component bridge so the export bar can trigger the workflow PNG capture
 * without prop-drilling through the entire tree.
 *
 * WorkflowDiagram registers a download function on mount (inside the React Flow
 * context, where `useReactFlow` is available). ExportActions calls it. Only one
 * workflow diagram is mounted at a time, so a module-level slot is enough.
 *
 * Phase 7.5 — the result now carries logo-embed telemetry so the caller can
 * warn the user when one or more tool logos couldn't be inlined (the
 * upstream logo proxy 502'd mid-export). Previously those failures
 * silently became blank pixels in the PNG.
 */

export type WorkflowPngCaptureResult = {
  /** PNG-encoded `data:image/png;base64,…` ready to anchor on an <a download>. */
  dataUrl: string;
  /** Number of <img> tiles the capture attempted to inline. */
  logoTotal: number;
  /** Number of those that failed to fetch (proxied logo URL not reachable). */
  logoFailures: number;
};

export type WorkflowPngDownloader = () => Promise<WorkflowPngCaptureResult>;

let registered: WorkflowPngDownloader | null = null;

export function setWorkflowPngDownloader(fn: WorkflowPngDownloader | null): void {
  registered = fn;
}

export async function captureWorkflowPng(): Promise<WorkflowPngCaptureResult> {
  if (!registered) {
    throw new Error(
      'Workflow diagram is not mounted yet. Switch to the Workflow tab and wait for the layout to settle.'
    );
  }
  return registered();
}

/**
 * Pure helper that picks the PNG pixelRatio for the workflow export
 * (audit § 2.5).
 *
 * The base formula was `min(4, max(2, 2/fittedZoom))` — fine for small
 * graphs but locks the tab for 1-3s on 40-node diagrams because
 * `toPng` rasterizes (width * px) × (height * px) pixels and the
 * compute cost grows with the square of pixelRatio. For larger graphs
 * we cap the upper bound tighter so the worst-case render stays under
 * the audit's complaint threshold (~1s).
 *
 * Cap policy:
 *   - ≤15 nodes → up to 4× (crisp small diagrams).
 *   - 16-30   → up to 3× (still readable, half the pixel count of 4×).
 *   - >30     → up to 2.5× (large diagrams are usually viewed zoomed
 *               so the lost detail isn't perceptible).
 */
export function computeExportPixelRatio(args: {
  fittedZoom: number;
  nodeCount: number;
}): number {
  const { fittedZoom, nodeCount } = args;
  const upper = nodeCount > 30 ? 2.5 : nodeCount > 15 ? 3 : 4;
  // Guard against zero / NaN: a fitted zoom of 0 would explode 2/x, so
  // default to 1× when the viewport isn't ready.
  const safeZoom = Number.isFinite(fittedZoom) && fittedZoom > 0 ? fittedZoom : 1;
  return Math.min(upper, Math.max(2, 2 / safeZoom));
}

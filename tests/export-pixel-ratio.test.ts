/**
 * Regression for Production-Readiness-Audit § 2.5 (PNG export blocks the
 * main thread on large diagrams).
 *
 * `computeExportPixelRatio` is the pure helper that picks the canvas
 * density for the workflow PNG capture. The audit-driven invariants:
 *   - For ≤15 nodes the helper preserves the prior 4× ceiling (small
 *     diagrams still look crisp on retina).
 *   - For 16-30 nodes the ceiling drops to 3×.
 *   - For >30 nodes it drops to 2.5× — roughly halves the pixel count
 *     vs. the old 4× cap, which is the bulk of the wall-clock win for
 *     the 40-node case the audit cited.
 *   - The floor is ALWAYS ≥2× regardless of node count, so even a
 *     tightly-fitted graph doesn't capture at sub-retina density.
 *   - Edge cases (zero/NaN/negative zoom) clamp safely; the helper must
 *     never throw or return Infinity into the html-to-image call site.
 */
import { describe, expect, it } from 'vitest';

import { computeExportPixelRatio } from '@/lib/workflow-export';

describe('computeExportPixelRatio (audit § 2.5)', () => {
  it('caps at 4× for small graphs (≤15 nodes)', () => {
    // fittedZoom 0.3 → 2/0.3 ≈ 6.66 → clamped to upper bound.
    expect(computeExportPixelRatio({ fittedZoom: 0.3, nodeCount: 5 })).toBe(4);
    expect(computeExportPixelRatio({ fittedZoom: 0.3, nodeCount: 15 })).toBe(4);
  });

  it('caps at 3× for medium graphs (16-30 nodes)', () => {
    expect(computeExportPixelRatio({ fittedZoom: 0.3, nodeCount: 16 })).toBe(3);
    expect(computeExportPixelRatio({ fittedZoom: 0.3, nodeCount: 30 })).toBe(3);
  });

  it('caps at 2.5× for large graphs (>30 nodes) — the main-thread win', () => {
    expect(computeExportPixelRatio({ fittedZoom: 0.3, nodeCount: 31 })).toBe(2.5);
    expect(computeExportPixelRatio({ fittedZoom: 0.3, nodeCount: 100 })).toBe(2.5);
  });

  it('keeps a 2× floor regardless of fitted zoom (no sub-retina capture)', () => {
    // fittedZoom 1.5 → 2/1.5 ≈ 1.33 → clamped UP to 2.
    expect(computeExportPixelRatio({ fittedZoom: 1.5, nodeCount: 5 })).toBe(2);
    expect(computeExportPixelRatio({ fittedZoom: 1.5, nodeCount: 50 })).toBe(2);
  });

  it('scales inversely with zoom in the mid range (crisp small-fitted diagrams)', () => {
    // fittedZoom 0.5 → 2/0.5 = 4. Within 5-node cap of 4.
    expect(computeExportPixelRatio({ fittedZoom: 0.5, nodeCount: 5 })).toBe(4);
    // fittedZoom 0.67 → 2/0.67 ≈ 2.99. Within 16-node cap of 3.
    expect(computeExportPixelRatio({ fittedZoom: 0.67, nodeCount: 20 })).toBeCloseTo(2.985, 2);
  });

  it('handles a zero/NaN/negative fittedZoom safely (no Infinity, no throw)', () => {
    const zero = computeExportPixelRatio({ fittedZoom: 0, nodeCount: 5 });
    expect(Number.isFinite(zero)).toBe(true);
    expect(zero).toBeGreaterThanOrEqual(2);
    expect(zero).toBeLessThanOrEqual(4);

    const nan = computeExportPixelRatio({ fittedZoom: Number.NaN, nodeCount: 5 });
    expect(Number.isFinite(nan)).toBe(true);

    const neg = computeExportPixelRatio({ fittedZoom: -1, nodeCount: 5 });
    expect(Number.isFinite(neg)).toBe(true);
    expect(neg).toBeGreaterThanOrEqual(2);
  });
});

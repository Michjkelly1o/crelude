'use client';

/**
 * Phase 7.1 — runs ELK layout in a dedicated Web Worker.
 *
 * Why a worker:
 *   - On graphs with ~30+ primary nodes, `NETWORK_SIMPLEX` placement +
 *     `LAYER_SWEEP` crossing minimization blocks the main thread for
 *     1-3 seconds. During that window the canvas is frozen — no
 *     scrolling, no hover, no fitView.
 *   - Moving the work into a worker keeps the UI responsive. Total
 *     wall time is similar; perceived snappiness is much better.
 *
 * Why a singleton:
 *   - Worker startup is ~80-150ms (fetching elk-worker.min.js, parsing,
 *     boot). Doing it once on first layout and caching the client means
 *     subsequent regenerations (new blueprint, version preview, etc.)
 *     pay zero startup cost.
 *   - Only one workflow diagram is mounted at a time so contention is
 *     a non-issue.
 *
 * Failure fallback:
 *   - If the worker can't be spawned (older browser, CSP blocking
 *     workers, build-time URL resolution failure) we transparently
 *     fall back to the bundled in-thread ELK. UX still works, just
 *     blocks the main thread on big graphs the way it always did.
 */

import type { ElkNode } from 'elkjs/lib/elk-api';

type ElkClient = {
  layout(graph: unknown): Promise<ElkNode>;
};

let clientPromise: Promise<ElkClient> | null = null;

async function buildClient(): Promise<ElkClient> {
  // Try the worker path first.
  try {
    const apiMod = await import('elkjs/lib/elk-api.js');
    // The default export of elk-api.js is the ELK class itself.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ELK: any = (apiMod as any).default ?? apiMod;
    // Resolved at build time by Turbopack / webpack into a separate
    // chunk URL so the worker spawn doesn't need any custom server
    // route. This pattern matches the Next.js worker idiom.
    const workerFactory = () =>
      new Worker(
        new URL('elkjs/lib/elk-worker.min.js', import.meta.url),
        { type: 'classic' },
      );
    const instance = new ELK({ workerFactory });
    return instance as ElkClient;
  } catch (err) {
    console.warn(
      '[elk] worker spawn failed; falling back to in-thread bundled ELK',
      err,
    );
    // Fallback: same bundled module the pre-Phase-7.1 path used.
    const bundled = await import('elkjs/lib/elk.bundled.js');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ELK: any = (bundled as any).default ?? bundled;
    return new ELK() as ElkClient;
  }
}

/**
 * Run an ELK layout in the worker (or in-thread fallback). The first
 * call boots the worker; subsequent calls reuse it.
 */
export async function runElkLayout(elkGraph: unknown): Promise<ElkNode> {
  if (!clientPromise) {
    clientPromise = buildClient();
  }
  const client = await clientPromise;
  return client.layout(elkGraph);
}

/**
 * Test-only — clear the cached client so a subsequent call rebuilds it.
 * Not exported from `lib/elk/index.ts` because production code should
 * never touch this.
 */
export function _resetElkClientForTests(): void {
  clientPromise = null;
}

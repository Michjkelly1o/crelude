/**
 * Test Harness — dev-only single-page tracker for blueprint generation
 * and feature LLM calls.
 *
 * Mounted at `/dev/test-harness`. Reads `.test-runs/*.jsonl` (captured
 * by `lib/test-harness/capture.ts`) and renders a table of the most
 * recent ~100 runs. Manual refresh button — no live polling, no
 * filters, no charts. v1 deliberately small — see TODO 2 in
 * `docs/TODO-Model-Routing-And-Test-Harness.md` for the "good enough"
 * list and the explicit non-goals.
 *
 * Production safety:
 *
 *   1. `process.env.NODE_ENV !== 'development'` triggers `notFound()`,
 *      so the route returns 404 in prod even if a paying user guesses
 *      the URL.
 *   2. The reader (`readRecentRuns`) ALSO no-ops in production
 *      (defense in depth — the empty-array return prevents leaking
 *      anything even if this notFound guard ever regressed).
 *   3. Next.js inlines the NODE_ENV constant at build time, so the
 *      bulk of this file's code path is tree-shaken from prod bundles.
 *
 * Server component intentionally — keeps the filesystem read on the
 * server and hands the runs to a small client component for
 * interactivity (refresh, row expand).
 */

import { notFound } from 'next/navigation';

import { readRecentRuns } from '@/lib/test-harness/read-runs';
import { HarnessTable } from './HarnessTable';

// Always render dynamically so the JSONL file changes are reflected on
// each navigation / refresh. Static rendering would cache the table.
export const dynamic = 'force-dynamic';

export default async function TestHarnessPage() {
  if (process.env.NODE_ENV !== 'development') {
    notFound();
  }

  const runs = await readRecentRuns(100);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-[1400px] px-6 py-8 flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="text-2xs font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">
              DEV
            </span>
            <h1 className="text-xl font-semibold">Test Harness</h1>
          </div>
          <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
            Recent LLM-touching calls across the pipeline and every feature
            route. Reads from <code className="text-xs bg-secondary px-1 py-0.5 rounded">.test-runs/*.jsonl</code> —
            no DB. Click a row to see the full record. Manual refresh only.
            Hidden in production builds.
          </p>
        </header>

        <HarnessTable initialRuns={runs} />
      </div>
    </main>
  );
}

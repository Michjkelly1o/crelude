/**
 * Test Harness — capture side
 *
 * Dev-only capture for blueprint generation runs and feature calls.
 * Each call writes one JSON line to `.test-runs/<YYYY-MM-DD>.jsonl`
 * so the test-harness page (`app/dev/test-harness/page.tsx`) can read
 * a recent activity stream without any database round-trip.
 *
 * Three production safety layers:
 *
 *   1. **Module-level NODE_ENV check.** Every entry point returns
 *      early when `process.env.NODE_ENV !== 'development'`. Next.js
 *      inlines that comparison at build time, so production bundles
 *      tree-shake the writer + filesystem imports entirely. There is
 *      no chance a paying-user request hits the disk for capture.
 *   2. **Try/catch around every write.** A failed capture must NEVER
 *      bubble up to the route handler — the test harness is here to
 *      help, not to introduce new failure modes. If the disk is full
 *      or the directory is unwritable, we swallow the error and log
 *      to console.
 *   3. **Fire-and-forget pattern.** Callers should NOT `await`
 *      `recordRun`; the helper returns a Promise but it's safe to
 *      ignore. The disk write happens off the response path.
 *
 * Local JSONL chosen over Supabase per the audit / dev-backlog doc
 * (TODO 2 in `docs/TODO-Model-Routing-And-Test-Harness.md`):
 *
 *   - No migration to maintain.
 *   - `rm .test-runs/*.jsonl` resets state instantly.
 *   - Survives `git checkout` cleanly (gitignored).
 *   - Works offline.
 *   - One day's worth fits comfortably in memory for the table view.
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * Stable identifiers for every capturable call site. Mirrors the
 * `AICallSiteId` union in `lib/ai/types.ts` but adds a top-level
 * `pipeline` aggregate so a multi-step blueprint generation lands as
 * ONE row (not three) in the harness table.
 */
export type HarnessCallSite =
  | 'pipeline'
  | 'ai_prompt_pack'
  | 'architecture_decisions'
  | 'db_schema'
  | 'n8n_parent'
  | 'n8n_sub_workflow';

export type HarnessStatus =
  | 'success'
  | 'error'
  | 'aborted'
  | 'bouncer';

export interface HarnessRecord {
  /** ISO timestamp — when the run finished, not started. */
  timestamp: string;
  /** Which feature / call site produced this row. */
  callSite: HarnessCallSite;
  /** Blueprint this run is associated with — null for fresh pipeline. */
  blueprintId: string | null;
  /**
   * Truncated user-facing prompt (or the relevant input the call
   * site received). Capped at 500 chars so the JSONL file doesn't
   * balloon. The full prompt isn't needed for at-a-glance triage —
   * just enough to recognize the run.
   */
  promptPreview: string | null;
  /** Resolved model id (e.g. 'gpt-5-mini'); null when env default. */
  model: string | null;
  /** Reasoning effort or null. */
  effort: string | null;
  status: HarnessStatus;
  /** HTTP status code OR app-level error code (BAD_REQUEST, etc.). */
  statusCode?: string | number;
  /** Wall-clock duration in ms. */
  totalMs: number;
  /**
   * Per-step timings for the pipeline (a/b/c). Undefined for feature
   * calls (single round-trip).
   */
  steps?: { a?: number; b?: number; c?: number };
  /**
   * For pipeline success: how many workflow nodes the result has.
   * For feature success: a short result hint (e.g. "5 alternatives").
   * Null on error/abort/bouncer. Keep short — this is the "did it
   * work?" glance column.
   */
  resultSummary: string | null;
  /** Error message when status === 'error'. */
  errorMessage?: string;
  /**
   * Aggregated token usage for this run.
   *
   * For feature routes (single LLM round-trip): the `usage` field from
   * `generateStructured`'s result (which already sums across internal
   * retries).
   *
   * For the pipeline: SUM across Step A + B + C, accumulated from the
   * `step-done` events' `usage` field.
   *
   * `null` means usage wasn't surfaced — typically because the call
   * errored before the model responded, or the provider's API omitted
   * the field. Treat null as "unknown", NOT "zero", in any rollup.
   */
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  /**
   * Estimated USD cost based on the model price table in
   * `lib/test-harness/pricing.ts`. `null` when the model isn't in the
   * table or tokens are missing — see `estimateCostUsd` for the
   * resolution rules. Treat null as "unknown", not "free".
   */
  costUsd: number | null;
}

const STORAGE_DIR = path.resolve(process.cwd(), '.test-runs');

function fileForToday(): string {
  // Date.now-free — uses ISO date from new Date() which is the only
  // accepted "current time" surface in the route layer. Captures
  // happen at response time, not during workflow planning, so this
  // is safe (no resume / replay concerns).
  const d = new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return path.join(STORAGE_DIR, `${y}-${m}-${day}.jsonl`);
}

/**
 * Append one record to today's JSONL file. No-op in production.
 *
 * Fire-and-forget: callers do not need to `await` the returned
 * Promise. The function self-handles errors and never throws.
 */
export async function recordRun(record: HarnessRecord): Promise<void> {
  if (process.env.NODE_ENV !== 'development') return;
  try {
    await fs.mkdir(STORAGE_DIR, { recursive: true });
    const line = JSON.stringify(record) + '\n';
    await fs.appendFile(fileForToday(), line, 'utf8');
  } catch (err) {
    // Swallow — capture is best-effort, never an error path.
    console.warn('[test-harness/capture] write failed', err);
  }
}

/**
 * Truncate a prompt-shaped string for storage. Strips leading /
 * trailing whitespace, collapses internal whitespace runs, and caps
 * at `MAX` chars with a "…" sentinel. Keeps the JSONL one-liner
 * readable without losing the recognizable head of the prompt.
 */
const MAX_PREVIEW = 500;

export function truncatePrompt(input: string | undefined | null): string | null {
  if (!input) return null;
  const cleaned = input.trim().replace(/\s+/g, ' ');
  if (cleaned.length <= MAX_PREVIEW) return cleaned;
  return cleaned.slice(0, MAX_PREVIEW - 1) + '…';
}

/**
 * Phase 8.5 — catalog resolution telemetry.
 *
 * `resolveRequestedToolsRaw` (in lib/catalog/normalize-stack.ts) already
 * emits a per-mention `RequestedToolResolutionTrace`. This module bridges
 * that trace into Sentry breadcrumbs + a structured `captureMessage` on
 * unresolved spikes, so the audit's "weekly catalog improvement report"
 * has a data source.
 *
 * What gets recorded:
 *   - Per-pipeline breadcrumb summarizing trace counts by method
 *     (`{ resolved_mention: 3, fuzzy: 1, unresolved: 2 }`). The
 *     breadcrumb tags the unresolved raw mentions so a Sentry query
 *     like `tags:catalog.unresolved:*` surfaces them weekly.
 *   - When ANY mention came back unresolved, a single
 *     `Sentry.captureMessage('catalog.unresolved_mention', 'info')`
 *     fires. This is the canary the maintainer subscribes to in
 *     Sentry — three of these in a week = "we should add Tool X
 *     to the catalog."
 *
 * What does NOT get recorded:
 *   - The user's full input text (PII risk, exact prompts).
 *   - The pipeline's downstream output.
 *
 * Privacy: only the verbatim "raw mention" strings ride through.
 * If the user types "stripe", that's a brand name — not PII. The
 * threshold matches what the catalog itself is — public tool names.
 */

import * as Sentry from '@sentry/nextjs';

import type { RequestedToolResolutionTrace } from './normalize-stack';

/**
 * Summarize a trace as `{ method → count }`. Public so the pipeline can
 * log the same shape to the console + send it to Sentry without
 * recomputing.
 */
export function summarizeTraceByMethod(
  trace: readonly RequestedToolResolutionTrace[],
): Record<RequestedToolResolutionTrace['method'], number> {
  const out: Record<RequestedToolResolutionTrace['method'], number> = {
    kept_id: 0,
    resolved_slug: 0,
    resolved_mention: 0,
    fuzzy: 0,
    unresolved: 0,
    baseline_fill: 0,
  };
  for (const t of trace) out[t.method]++;
  return out;
}

/**
 * Record a resolution pass. Fire-and-forget — no awaiting, no throw.
 *
 * @param trace        The trace array from `resolveRequestedToolsRaw`.
 * @param context      Optional fields to attach to the Sentry event.
 *                     `phase` defaults to `step_a` (the pipeline's
 *                     primary call site).
 */
export function recordResolutionTrace(
  trace: readonly RequestedToolResolutionTrace[],
  context: { phase?: 'step_a' | 'baseline_fill' | 'other' } = {},
): void {
  if (trace.length === 0) return;

  const counts = summarizeTraceByMethod(trace);
  const unresolved = trace
    .filter((t) => t.method === 'unresolved')
    .map((t) => t.raw)
    .slice(0, 16); // cap so a runaway prompt doesn't blow the breadcrumb size limit

  const fuzzy = trace
    .filter((t) => t.method === 'fuzzy')
    .map((t) => ({ from: t.raw, to: t.matchedId }))
    .slice(0, 16);

  // Always emit a breadcrumb — they're cheap and give post-incident
  // context even when nothing's gone wrong. Sentry-side breadcrumbs
  // are flushed as part of the next captureException/captureMessage.
  Sentry.addBreadcrumb({
    category: 'catalog.resolution',
    level: counts.unresolved > 0 ? 'warning' : 'info',
    message: `mentions resolved (phase=${context.phase ?? 'step_a'})`,
    data: { counts, unresolved, fuzzy },
  });

  // Spike signal: only when at least one mention came back unresolved.
  // Sentry deduplicates by message + fingerprint, so this becomes a
  // single rolled-up event the maintainer can subscribe to.
  if (counts.unresolved > 0) {
    Sentry.captureMessage('catalog.unresolved_mention', {
      level: 'info',
      tags: {
        'catalog.phase': context.phase ?? 'step_a',
        'catalog.unresolved_count': String(counts.unresolved),
        'catalog.fuzzy_count': String(counts.fuzzy),
      },
      extra: { unresolved, fuzzy, counts },
      fingerprint: ['catalog.unresolved_mention'],
    });
  }
}

'use client';

/**
 * useArchDecisionsCache — L1 RAM cache + AbortController-aware fetcher
 * for the "Why this, not that?" side-panel feature.
 *
 * Mirrors the pattern established by `useDatabaseSchemaCache` and
 * `useN8nScaffoldCache` (Phase 7.8): data-only hook, no JSX, no React
 * Flow knowledge. WorkflowDiagram owns the panel-open state because
 * that lives next to the canvas click handlers.
 *
 * What this hook adds over the sibling caches:
 *   1. **AbortController per fetch.** When the user clicks a different
 *      tool while a previous fetch is still in flight, the previous
 *      fetch is ABORTED — its response (if it arrives at all) is
 *      discarded by the controller's signal check.  Spec § 12 +
 *      audit § 1.2.
 *   2. **Empty-pool state.** The server can legitimately respond with
 *      `alternatives: []` when the deterministic filter produces no
 *      candidates for a tool — that's the "no close alternatives stood
 *      out" UI path, not an error. The L1 cache stores it as its own
 *      `status: 'empty'` so a re-click returns instantly without
 *      hitting the network again.
 *   3. **No inline source for v1.** Templates pre-author canonical
 *      stacks but don't pre-author ADRs (spec § 1 non-goals + § 4
 *      reactive-polish posture). The hook only supports the API
 *      source. Adding `inline` later is a parallel branch the same
 *      way `useN8nScaffoldCache` did it.
 *
 * State machine per tool id:
 *   undefined         → never been clicked (no L1 entry)
 *   { status: 'loading' }
 *   { status: 'success', alternatives }
 *   { status: 'empty' }                 // server replied with [] + reason
 *   { status: 'error', message }        // network / 5xx
 *
 * NOTE: Per spec § 17 decision #4, the API also returns a `source`
 * field (`'cluster' | 'filter' | 'none'`) for Sentry telemetry. The
 * client deliberately IGNORES it — it must never reach the UI.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { getDevAiModel } from '@/lib/dev-ai-model';
import { getDevAiReasoningEffort } from '@/lib/dev-ai-reasoning-effort';

export type ArchDecisionsAlternative = {
  tool_id: string;
  display_name: string;
  tradeoff: string;
  docs_url: string | null;
  /**
   * Category + tier badge denormalized server-side from the catalog
   * (the SAME authoritative source the Recommended Stack section
   * pulls from). Both are `string | null | undefined`:
   *   - string  → display value (e.g. "Database & Backend" / "Free tier available")
   *   - null    → catalog lookup missed at write time
   *   - undefined → cached entry was written before these fields existed
   *
   * The client treats null and undefined the same way: fall back to
   * the generic "Alternative" label and omit the tier badge entirely.
   */
  category_label?: string | null;
  tier_badge?: string | null;
};

export type ArchDecisionsEntry =
  | { status: 'loading' }
  | { status: 'success'; alternatives: ArchDecisionsAlternative[] }
  | { status: 'empty' }
  /** Viewer isn't signed in (route 401'd) — renders a sign-in prompt. */
  | { status: 'auth-required' }
  /**
   * Per-Version Caches (Phase 3) — the past version being previewed
   * never had Alternatives generated for this tool when that version
   * was current. Surfaced to the user as a friendly empty state in
   * the side panel (not an error toast), with a CTA to switch back
   * to current.
   */
  | { status: 'no-cache-for-version' }
  | { status: 'error'; message: string };

/**
 * API source — the only v1 source. See `inline` rationale in the file
 * header.
 *
 * Per-Version Caches (Phase 3) — `versionId` is threaded through to
 * the fetch body so past-version previews land on the route's
 * past-version branch. Null/undefined = live current version.
 */
export type ArchDecisionsSource =
  | {
      source: 'api';
      blueprintId: string;
      versionId?: string | null;
    }
  /**
   * Template-mode source — pre-frozen ADR entries shipped inside the
   * template body (see `Template.body.architecture_decisions`). Mirrors
   * the inline pattern used by `useDatabaseSchemaCache` /
   * `useN8nScaffoldCache` so the L1 cache code path is symmetric: when
   * the input is `inline`, an effect hydrates L1 once with the
   * pre-frozen `entriesByTool`, then the normal fetchAlternatives →
   * L1-hit short-circuit serves every subsequent click instantly with
   * zero network calls. Per-Version Caches doesn't apply because
   * templates are versionless.
   */
  | {
      source: 'inline';
      entriesByTool: Record<string, ArchDecisionsAlternative[]>;
    };

export type UseArchDecisionsCacheResult = {
  /** L1 cache snapshot, keyed by clicked tool id. */
  entriesByTool: Record<string, ArchDecisionsEntry>;

  /**
   * Trigger a fetch (or hydrate from L1) for one tool.
   *
   * Idempotent on already-`success`/`empty` entries — returns immediately
   * without touching the network. On `loading`/`error` re-clicks the
   * fetch re-runs (errors are retryable; loading short-circuits).
   *
   * Aborts any in-flight fetch for OTHER tools, so a fast user clicking
   * stripe → resend → clerk doesn't waste tokens on the first two
   * (audit § 1.2 + spec § 12 edge case).
   */
  fetchAlternatives: (toolId: string) => Promise<void>;

  /**
   * Convenience: read the current entry for a tool, or `undefined` if
   * the tool was never clicked. Stable across renders (closes over the
   * latest `entriesByTool`).
   */
  getEntry: (toolId: string) => ArchDecisionsEntry | undefined;
};

type FetchResponseBody = {
  cached?: boolean;
  tool_id?: string;
  alternatives?: ArchDecisionsAlternative[];
  /**
   * Server-only debug field per spec § 17 decision #4. We never read
   * this on the client — typed just so a future maintainer sees it
   * exists and knows the rule.
   */
  source?: 'cluster' | 'filter' | 'none';
  reason?: string;
  error?: string;
  code?: string;
};

/**
 * Build the L1 cache key from (blueprintId, versionId, toolId).
 *
 * Why all three: the hook's state survives `input` changes (e.g., the
 * user clicking a different blueprint in the sidebar — `ResultTabs`
 * is not keyed by blueprint id, so it re-renders without remounting).
 * If the key only partitioned by (toolId, versionId), Blueprint A's
 * "stripe" alternatives would silently serve when the user opened
 * the SAME tool on Blueprint B — different stacks → potentially
 * different alternatives → wrong content.
 *
 * Empty-string slots represent the absent dimension:
 *   - `blueprintId === undefined` (inline / template source) → templates
 *     are versionless AND don't share the L1 with any blueprint, so the
 *     empty slot can't collide.
 *   - `versionId === null/undefined` → LIVE current version of the
 *     blueprint, distinct from any past-version preview.
 */
function l1Key(
  toolId: string,
  blueprintId: string | null | undefined,
  versionId: string | null | undefined,
): string {
  return `${blueprintId ?? ''}:${versionId ?? ''}:${toolId}`;
}

export function useArchDecisionsCache(
  input: ArchDecisionsSource | null | undefined,
): UseArchDecisionsCacheResult {
  const [entriesByTool, setEntriesByTool] = useState<Record<string, ArchDecisionsEntry>>({});

  // Track the in-flight controller so a new fetch can abort the previous.
  // `useRef` (not state) because the value changes per fetch and we don't
  // want a re-render every time we swap controllers.
  const inFlightControllerRef = useRef<AbortController | null>(null);
  /**
   * Track which tool id each in-flight controller belongs to. Used to
   * decide "is the response I just received still relevant?" — if the
   * user already moved on to a different tool while THIS fetch was
   * running, drop the response without setState. The signal abort path
   * handles the network side; this flag handles the slow-server case
   * where the response arrives just after a new click but before the
   * abort can propagate.
   */
  const latestRequestToolIdRef = useRef<string | null>(null);
  /**
   * Mirror of `entriesByTool` for reading inside `fetchAlternatives`.
   *
   * Reading state directly from the callback closure would force
   * `entriesByTool` into the useCallback deps, churning the callback
   * reference on every cache write. Downstream consumers (any
   * `useEffect` that takes `fetchAlternatives` as a dep) would then
   * re-fire after every L1 update — a perf footgun, and a stale-
   * closure risk if consumers ever started binding the callback.
   * Refs sidestep both: `entriesByTool` stays out of the dep array,
   * `fetchAlternatives` keeps a stable identity, and the cache-hit
   * check always sees the latest entries.
   */
  const entriesByToolRef = useRef(entriesByTool);
  useEffect(() => {
    entriesByToolRef.current = entriesByTool;
  }, [entriesByTool]);

  // Abort any in-flight controller on unmount so we don't setState after
  // the consumer is gone (React 18 strict-mode double-mount safety).
  useEffect(() => {
    return () => {
      inFlightControllerRef.current?.abort();
      inFlightControllerRef.current = null;
      latestRequestToolIdRef.current = null;
    };
  }, []);

  // Inline-source hydration (Phase 3 of the templates feature). When the
  // consumer is in template mode, the pre-frozen `entriesByTool` is
  // shipped via `Template.body.architecture_decisions` and we pre-fill
  // the L1 cache once on mount. After that, `fetchAlternatives` for
  // every clicked tool hits the L1 short-circuit and returns instantly
  // — same code path the API success branch lands on, so the panel
  // renders identically.
  //
  // Templates are versionless, so the inline path uses `undefined`
  // versionId in the L1 key. Existing entries (e.g. from a previous
  // mount in the same browser session) are NOT overwritten — they
  // already have the correct content for that tool id by definition.
  useEffect(() => {
    if (!input || input.source !== 'inline') return;
    setEntriesByTool((prev) => {
      let next = prev;
      let changed = false;
      for (const [toolId, alternatives] of Object.entries(input.entriesByTool)) {
        // Inline source has no blueprintId — slot stays empty. Templates
        // are versionless AND don't share the cache with any blueprint,
        // so this is collision-free.
        const key = l1Key(toolId, undefined, undefined);
        if (next[key]?.status === 'success') continue;
        if (!changed) {
          next = { ...prev };
          changed = true;
        }
        // Empty array → render as the "no close alternatives stood out"
        // state, matching the API behavior. Same union the hook already
        // serves to consumers.
        next[key] =
          alternatives.length === 0
            ? { status: 'empty' }
            : { status: 'success', alternatives };
      }
      return next;
    });
  }, [input]);

  const fetchAlternatives = useCallback(
    async (toolId: string) => {
      if (!input) return;
      if (input.source !== 'api') return;

      // Per-Version Caches (Phase 3) — L1 key partitions entries by
      // versionId so switching between "preview V1" and "back to
      // current" never serves V1's alternatives for current, and
      // vice-versa. The latest-request guard also uses the compound
      // key so a slow response for V1's Stripe doesn't overwrite a
      // new click on current's Stripe.
      const key = l1Key(toolId, input.blueprintId, input.versionId);

      // L1 hit — `success`, `empty`, and `no-cache-for-version` are
      // FROZEN (the first two via L2; the third can't change without
      // a regenerate, which would invalidate the hook instance).
      // `error` falls through so re-clicks retry. `loading` short-
      // circuits so a double-click doesn't fire two requests.
      //
      // We deliberately do NOT touch `latestRequestToolIdRef` here.
      // The ref tracks IN-FLIGHT requests so the slow-response guard
      // can ask "is the latest in-flight request still mine?". A cache
      // hit isn't an in-flight request — updating the ref would
      // wrongly drop a slow earlier fetch's result. Either that result
      // lands in the cache for later (good) or it errors and leaves
      // `error` status that retries on next click (acceptable).
      const existing = entriesByToolRef.current[key];
      if (
        existing?.status === 'success' ||
        existing?.status === 'empty' ||
        existing?.status === 'no-cache-for-version' ||
        // Re-clicking won't change the fact that the viewer is logged out —
        // freeze it like the other terminal states so we don't re-fire a
        // guaranteed 401.
        existing?.status === 'auth-required' ||
        existing?.status === 'loading'
      ) {
        return;
      }

      // Abort the previous in-flight (different tool / retry from error).
      inFlightControllerRef.current?.abort();
      const controller = new AbortController();
      inFlightControllerRef.current = controller;
      latestRequestToolIdRef.current = key;

      setEntriesByTool((p) => ({ ...p, [key]: { status: 'loading' } }));

      // Hoist localStorage reads so each helper is called once per fetch.
      const devAiModel = getDevAiModel();
      const devReasoningEffort = getDevAiReasoningEffort();
      try {
        const res = await fetch('/api/architecture-decisions', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            blueprint_id: input.blueprintId,
            tool_id: toolId,
            // Per-Version Caches: include version_id only when set.
            // Undefined / null = "live current version" and the route
            // skips the past-version branch entirely, identical to
            // pre-Phase-3 behavior.
            ...(input.versionId ? { version_id: input.versionId } : {}),
            // Dev-only model override. Picked up from the same
            // localStorage entry the model-comparison dropdown writes
            // to, so EVERY feature uses the same model on a single
            // dropdown change.
            ...(devAiModel ? { _devAiModel: devAiModel } : {}),
            ...(devReasoningEffort
              ? { _devReasoningEffort: devReasoningEffort }
              : {}),
          }),
          signal: controller.signal,
        });
        // Late-response guard: the user clicked a different tool / past
        // version after we kicked this off. The signal handler will
        // normally throw before we get here, but a slow server can race
        // that — drop the result rather than overwrite the new key's
        // loading state.
        if (latestRequestToolIdRef.current !== key) return;

        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as FetchResponseBody | null;
          // 404 + VERSION_HAS_NO_CACHE = "past version, no Alternatives
          // generated for this tool when it was current." Land as its
          // own L1 status; re-clicks are instant + the panel renders
          // a friendly empty state instead of an error toast.
          if (res.status === 404 && body?.code === 'VERSION_HAS_NO_CACHE') {
            setEntriesByTool((p) => ({
              ...p,
              [key]: { status: 'no-cache-for-version' },
            }));
            return;
          }
          // Anonymous viewer (shared blueprint, logged out) — surface a
          // "create an account" state instead of the raw 401 + retry loop.
          if (res.status === 401) {
            setEntriesByTool((p) => ({
              ...p,
              [key]: { status: 'auth-required' },
            }));
            return;
          }
          throw new Error(body?.error ?? `Request failed with status ${res.status}`);
        }
        const data = (await res.json()) as FetchResponseBody;
        const alternatives = data.alternatives ?? [];

        if (alternatives.length === 0) {
          setEntriesByTool((p) => ({ ...p, [key]: { status: 'empty' } }));
          return;
        }
        setEntriesByTool((p) => ({
          ...p,
          [key]: { status: 'success', alternatives },
        }));
      } catch (err) {
        // Aborted fetches are EXPECTED (user clicked a different tool).
        // Don't capture them as errors — the new key's loading state
        // already replaced the old one's UI, and the aborted result
        // wouldn't render anyway.
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;

        const message =
          err instanceof Error
            ? err.message
            : 'Couldn’t load alternatives. Try again in a moment.';
        console.error('[WorkflowDiagram] arch-decisions fetch failed', err);
        // Late-response guard (paranoid): if the user moved on between
        // the catch firing and now, don't overwrite.
        if (latestRequestToolIdRef.current !== key) return;
        setEntriesByTool((p) => ({
          ...p,
          [key]: { status: 'error', message },
        }));
      } finally {
        // Clear the in-flight ref ONLY if this fetch is still the active
        // one. A faster successor would have already replaced it; we
        // don't want to null out the new controller.
        if (inFlightControllerRef.current === controller) {
          inFlightControllerRef.current = null;
        }
      }
    },
    // entriesByTool NOT in deps — read via entriesByToolRef.
    // Keeps the callback identity stable across cache writes.
    [input],
  );

  // `blueprintId` + `versionId` are per-version-caches metadata that
  // only live on the API source — templates (inline) are versionless,
  // blueprint-less, and use the undefined slot for both. Resolve once
  // here so `getEntry` can pull stable strings without re-narrowing.
  const activeBlueprintId = input?.source === 'api' ? input.blueprintId : undefined;
  const activeVersionId = input?.source === 'api' ? input.versionId : undefined;

  const getEntry = useCallback(
    (toolId: string): ArchDecisionsEntry | undefined =>
      entriesByTool[l1Key(toolId, activeBlueprintId, activeVersionId)],
    [entriesByTool, activeBlueprintId, activeVersionId],
  );

  return { entriesByTool, fetchAlternatives, getEntry };
}

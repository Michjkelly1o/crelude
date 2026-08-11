'use client';

/**
 * useAiPromptsCache — L1 RAM cache + AbortController-aware fetcher
 * for the AI Prompts feature.
 *
 * Mirrors the pattern from `useArchDecisionsCache` and the n8n / DB
 * schema cache hooks: data-only hook, no JSX, no parent knowledge.
 * The modal-open state lives in the parent (`ResultTabs`) so the
 * dropdown / button click handler can read it directly.
 *
 * Differences from ADRs:
 *   - Single-payload cache (not keyed by tool id). The build plan is
 *     one rendered markdown blob per blueprint.
 *   - The cache key is the `blueprintId` itself — switching blueprints
 *     wipes the in-flight state and re-fetches against the new id.
 *   - Same AbortController-on-id-change pattern: a fast user clicking
 *     between two blueprints aborts the previous fetch.
 *
 * State machine per blueprint id:
 *   undefined                                        → never been clicked
 *   { status: 'loading' }
 *   { status: 'success', markdown, matchedLockId, generatedAt }
 *   { status: 'error', message }
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { getDevAiModel } from '@/lib/dev-ai-model';
import { getDevAiReasoningEffort } from '@/lib/dev-ai-reasoning-effort';
import type { AiPromptPackCache } from '@/lib/ai-prompt-pack/schemas';

export type AiPromptsEntry =
  | { status: 'loading' }
  | {
      status: 'success';
      markdown: string;
      matchedLockId: string | null;
      generatedAt: string;
    }
  /**
   * Per-Version Caches (Phase 3) — the past version being previewed
   * never had AI Prompts generated when it was current. Surfaced to
   * the user as a friendly empty state in the modal (not an error
   * toast), with a CTA to promote the version. The L1 cache holds
   * this status so re-clicking the same past version is instant.
   */
  | { status: 'no-cache-for-version' }
  /** Viewer isn't signed in (route 401'd) — renders a sign-in prompt. */
  | { status: 'auth-required' }
  | { status: 'error'; message: string };

export type UseAiPromptsCacheResult = {
  /**
   * L1 cache snapshot keyed by `${blueprintId}:${versionId ?? ''}` —
   * the empty `versionId` string represents the LIVE current version
   * so default (no version) and explicit-current calls share a slot.
   */
  entriesByBlueprint: Record<string, AiPromptsEntry>;
  /**
   * Trigger a fetch (or hydrate from L1) for a (blueprint, version).
   *
   * Omit `versionId` to read the live current version (pre-Phase-3
   * behavior). Pass a past version's id to read from `version_caches`
   * — past versions never invoke the LLM.
   *
   * Idempotent on already-`success` / `no-cache-for-version` entries.
   * On `error` re-clicks the fetch re-runs. On `loading` it short-
   * circuits. Aborts any in-flight fetch for OTHER (blueprint,version)
   * keys so a fast user switching between versions doesn't waste
   * tokens on the first.
   */
  fetchPrompts: (blueprintId: string, versionId?: string) => Promise<void>;
  /** Read the current entry, or `undefined` if never fetched. */
  getEntry: (blueprintId: string, versionId?: string) => AiPromptsEntry | undefined;
  /**
   * Inline-source hydration for templates (Phase 3 of the templates
   * feature). Pre-fills the L1 cache for one blueprint id with a
   * pre-frozen `AiPromptPackCache` shipped inside `Template.body.ai_prompts`.
   *
   * After hydration, `fetchPrompts(blueprintId)` hits the L1 short-
   * circuit and returns instantly — same code path the API success
   * branch lands on, so the modal renders identically with zero
   * network calls.
   *
   * Templates are versionless, so the inline path uses `undefined`
   * versionId (the same slot a generated blueprint's live current
   * version uses, per `l1Key`'s empty-string contract). Existing
   * `success` entries are NOT overwritten — they already contain
   * the correct content for that key by definition.
   *
   * Pattern mirrors `useArchDecisionsCache`'s inline hydration and
   * the inline branches in `useDatabaseSchemaCache` /
   * `useN8nScaffoldCache` so all four template-aware caches behave
   * symmetrically.
   */
  hydrate: (blueprintId: string, pack: AiPromptPackCache) => void;
};

type FetchResponseBody = {
  cached?: boolean;
  markdown?: string;
  matched_convention_lock_id?: string | null;
  generated_at?: string;
  error?: string;
  code?: string;
};

/**
 * Build the L1 cache key from (blueprintId, versionId). The
 * empty-string suffix represents the LIVE current version so a
 * call WITHOUT versionId and a call WITH the current version's id
 * land on the SAME slot — preventing duplicate cache entries for
 * what is effectively the same data. The route mirrors this rule
 * (omitted version_id and current-version's id both fall through to
 * the live-cache path).
 */
function l1Key(blueprintId: string, versionId?: string): string {
  return `${blueprintId}:${versionId ?? ''}`;
}

export function useAiPromptsCache(): UseAiPromptsCacheResult {
  const [entriesByBlueprint, setEntriesByBlueprint] = useState<Record<string, AiPromptsEntry>>({});

  const inFlightControllerRef = useRef<AbortController | null>(null);
  /** Holds the L1 key (not just blueprintId) of the latest request. */
  const latestRequestKeyRef = useRef<string | null>(null);
  /**
   * Mirror of `entriesByBlueprint` for reading inside `fetchPrompts`.
   *
   * Reading state directly from the callback's closure would force
   * `entriesByBlueprint` into the useCallback deps, churning the
   * callback reference on every cache write. Downstream consumers
   * (e.g. `useEffect` that takes `fetchPrompts` as a dep) would then
   * re-fire after every L1 update — a perf footgun, and a small but
   * real source of stale-closure risk if any consumer started binding
   * the callback. Refs sidestep both: `entriesByBlueprint` stays out
   * of the dep array, `fetchPrompts` keeps a stable identity, and the
   * cache-hit check always sees the latest entries.
   */
  const entriesByBlueprintRef = useRef(entriesByBlueprint);
  useEffect(() => {
    entriesByBlueprintRef.current = entriesByBlueprint;
  }, [entriesByBlueprint]);

  // Abort any in-flight controller on unmount.
  useEffect(() => {
    return () => {
      inFlightControllerRef.current?.abort();
      inFlightControllerRef.current = null;
      latestRequestKeyRef.current = null;
    };
  }, []);

  const fetchPrompts = useCallback(
    async (blueprintId: string, versionId?: string) => {
      const key = l1Key(blueprintId, versionId);

      // L1 hit — `success` and `no-cache-for-version` are FROZEN (the
      // first is L2-cached forever per spec § 9.4; the second can't
      // change without a regenerate, which would invalidate the L1 hook
      // instance entirely). `error` falls through so re-clicks retry.
      // `loading` short-circuits so a double-click doesn't fire twice.
      //
      // We deliberately do NOT touch `latestRequestKeyRef` here. The ref
      // tracks IN-FLIGHT requests so the slow-response guard inside the
      // fetch can ask "is the latest in-flight request still mine?". A
      // cache hit isn't an in-flight request, so updating the ref would
      // wrongly cancel a slow earlier fetch — the user clicking a
      // cached blueprint shouldn't discard a different blueprint's
      // result that's still in flight. Either it succeeds and lands in
      // the cache for later (good), or it errors and leaves `error`
      // status that retries on next click (acceptable).
      const existing = entriesByBlueprintRef.current[key];
      if (
        existing?.status === 'success' ||
        existing?.status === 'no-cache-for-version' ||
        existing?.status === 'loading'
      ) {
        return;
      }

      // Abort any in-flight previous fetch.
      inFlightControllerRef.current?.abort();
      const controller = new AbortController();
      inFlightControllerRef.current = controller;
      latestRequestKeyRef.current = key;

      setEntriesByBlueprint((p) => ({ ...p, [key]: { status: 'loading' } }));

      // Hoist localStorage reads to a single call each. Was previously
      // called twice per spread (once in the ternary, once in the value)
      // — harmless because localStorage is synchronous, but cleaner as
      // one read and obviously immune to "what if the helper turned
      // async someday" footguns.
      const devAiModel = getDevAiModel();
      const devReasoningEffort = getDevAiReasoningEffort();
      try {
        const res = await fetch('/api/ai-prompts', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          // Per-Version Caches: include `version_id` when set so the
          // route lands on the past-version branch. Undefined gets
          // serialized as a missing key, which the route treats as
          // "live current version" — identical to pre-Phase-3 behavior.
          body: JSON.stringify({
            blueprint_id: blueprintId,
            ...(versionId ? { version_id: versionId } : {}),
            // Dev-only model override. Helper returns undefined in
            // production / when unset, so this key gets dropped by
            // JSON.stringify and the route reads it as "no override".
            ...(devAiModel ? { _devAiModel: devAiModel } : {}),
            ...(devReasoningEffort
              ? { _devReasoningEffort: devReasoningEffort }
              : {}),
          }),
          signal: controller.signal,
        });

        // Late-response guard.
        if (latestRequestKeyRef.current !== key) return;

        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as FetchResponseBody | null;
          // 404 + VERSION_HAS_NO_CACHE is the explicit "past version
          // had no cache when current" signal. Land it as its own L1
          // status so the modal renders the empty state (not a generic
          // error toast) and re-clicks are instant.
          if (res.status === 404 && body?.code === 'VERSION_HAS_NO_CACHE') {
            setEntriesByBlueprint((p) => ({
              ...p,
              [key]: { status: 'no-cache-for-version' },
            }));
            return;
          }
          // Anonymous viewer (shared blueprint, logged out) — surface a
          // "create an account" state instead of the raw 401 + retry loop.
          if (res.status === 401) {
            setEntriesByBlueprint((p) => ({
              ...p,
              [key]: { status: 'auth-required' },
            }));
            return;
          }
          throw new Error(body?.error ?? `Request failed with status ${res.status}`);
        }
        const data = (await res.json()) as FetchResponseBody;
        if (typeof data.markdown !== 'string' || data.markdown.length === 0) {
          throw new Error("Couldn't load AI prompts. Try again in a moment.");
        }

        setEntriesByBlueprint((p) => ({
          ...p,
          [key]: {
            status: 'success',
            markdown: data.markdown!,
            matchedLockId: data.matched_convention_lock_id ?? null,
            generatedAt: data.generated_at ?? new Date().toISOString(),
          },
        }));
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;

        const message =
          err instanceof Error
            ? err.message
            : "Couldn't load AI prompts. Try again in a moment.";
        console.error('[useAiPromptsCache] fetch failed', err);

        if (latestRequestKeyRef.current !== key) return;
        setEntriesByBlueprint((p) => ({
          ...p,
          [key]: { status: 'error', message },
        }));
      } finally {
        if (inFlightControllerRef.current === controller) {
          inFlightControllerRef.current = null;
        }
      }
    },
    // entriesByBlueprint NOT in deps — read via entriesByBlueprintRef.
    // Keeps the callback identity stable across cache writes.
    [],
  );

  const getEntry = useCallback(
    (blueprintId: string, versionId?: string): AiPromptsEntry | undefined =>
      entriesByBlueprint[l1Key(blueprintId, versionId)],
    [entriesByBlueprint],
  );

  const hydrate = useCallback(
    (blueprintId: string, pack: AiPromptPackCache) => {
      // Templates are versionless — use the live-current slot (empty
      // string suffix), same one a generated blueprint without a
      // preview-version uses.
      const key = l1Key(blueprintId, undefined);
      setEntriesByBlueprint((prev) => {
        // Don't overwrite an existing success entry — by definition the
        // content for this blueprint+version is frozen, so the existing
        // entry is already correct. Avoids a no-op state update too,
        // which would re-render every consumer.
        if (prev[key]?.status === 'success') return prev;
        return {
          ...prev,
          [key]: {
            status: 'success',
            markdown: pack.markdown,
            matchedLockId: pack.matched_convention_lock_id,
            generatedAt: pack.generated_at,
          },
        };
      });
    },
    [],
  );

  return { entriesByBlueprint, fetchPrompts, getEntry, hydrate };
}

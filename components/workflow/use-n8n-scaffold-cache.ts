'use client';

/**
 * Phase 7.8 — `useN8nScaffoldCache`
 *
 * Extracted from WorkflowDiagram.tsx. Owns the L1 RAM cache for both
 * the PARENT scaffold (one per primary node) and SUB-WORKFLOW scaffolds
 * (one per Execute Workflow node id within a parent). The fetch logic
 * routes between inline (template) and API (generated blueprint) sources
 * — same code paths the previous inline implementation had.
 *
 * The hook is data-only — no JSX, no React Flow knowledge. The caller
 * (WorkflowDiagram) keeps the modal open/active-tab state because that
 * state is read by the canvas click handler too.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  executeWorkflowAnchorsFromParent,
  type ExecuteWorkflowAnchor,
} from '@/lib/n8n-scaffold/client-types';
import type { N8nScaffoldEntry } from '@/lib/n8n-scaffold/schemas';
import { getDevAiModel } from '@/lib/dev-ai-model';
import { getDevAiReasoningEffort } from '@/lib/dev-ai-reasoning-effort';

export type N8nParentEntry =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; scaffold: N8nScaffoldEntry }
  /**
   * Per-Version Caches (Phase 4) — past version had no n8n scaffold
   * generated for this primary node. Distinct from `error` so the
   * modal can render a friendly empty state with a "Back to current
   * version" CTA rather than a retry button. The hook leaves
   * `onBackToCurrent` undefined; WorkflowDiagram injects it before
   * passing to the modal so the close-modal-then-clear-version
   * semantics stay co-located with the modal-open state.
   */
  | { status: 'no-cache-for-version'; onBackToCurrent?: () => void };

export type N8nSubEntry = {
  /** Display name from the parent's Execute Workflow node — used as tab label. */
  name: string;
  /** Optional notes from the parent's Execute Workflow node. */
  notes?: string;
  state:
    | { status: 'loading' }
    | { status: 'error'; message: string }
    | { status: 'success'; scaffold: N8nScaffoldEntry }
    | { status: 'no-cache-for-version'; onBackToCurrent?: () => void };
};

/** L1 sub-cache key shape — `${primaryId}::${subId}`. */
export function subKey(primaryId: string, subId: string): string {
  return `${primaryId}::${subId}`;
}

/**
 * Same union as WorkflowDiagram's `n8nScaffoldProps`. The cache routes
 * between inline (templates) and API (generated blueprints) per source.
 */
export type N8nScaffoldSource =
  | {
      source: 'inline';
      scaffolds: Record<
        string,
        {
          parent: N8nScaffoldEntry;
          sub_workflows: Record<string, N8nScaffoldEntry>;
        }
      >;
    }
  | {
      source: 'api';
      blueprintId: string;
      /**
       * Per-Version Caches (Phase 4) — when set, the fetch lands on
       * the route's past-version branch and reads from `version_caches`
       * for that version_id. Null/undefined = live current version.
       */
      versionId?: string | null;
    };

type N8nScaffoldParentResponse = {
  scaffold: N8nScaffoldEntry;
  sub_workflows?: Record<string, N8nScaffoldEntry>;
};

type N8nScaffoldSubWorkflowResponse = {
  scaffold: N8nScaffoldEntry;
};

export type UseN8nScaffoldCacheResult = {
  parentByPrimary: Record<string, N8nParentEntry>;
  subByKey: Record<string, N8nSubEntry>;
  /** Fetch (or hydrate from inline) the parent scaffold for one primary. */
  fetchParent: (primaryId: string) => Promise<void>;
  /** Fetch (or hydrate from inline) one sub-workflow under a primary's Execute Workflow node. */
  fetchSubWorkflow: (
    primaryId: string,
    anchor: ExecuteWorkflowAnchor,
  ) => Promise<void>;
};

export function useN8nScaffoldCache(
  input: N8nScaffoldSource | null | undefined,
): UseN8nScaffoldCacheResult {
  const [parentByPrimary, setParentByPrimary] = useState<
    Record<string, N8nParentEntry>
  >({});
  const [subByKey, setSubByKey] = useState<Record<string, N8nSubEntry>>({});

  /**
   * In-flight AbortControllers — one per active fetch. We abort all on
   * unmount so that late responses don't fire setState on a torn-down
   * component (React 18 tolerates this with a warning; aborting is
   * cleaner) AND so the request bandwidth isn't wasted on a fetch
   * whose result no one will read. The `n8n-scaffold` route runs a
   * reasoning model with 30-90s wall times — orphaned in-flight
   * fetches add up fast.
   *
   * Per-key abort-and-restart is NOT needed because the per-key
   * `alreadyLoading` guard inside each fetch already prevents a
   * concurrent second fetch for the same (primaryId, subId). The
   * Set-based controllers track every fetch the hook started, regardless
   * of which key it's for.
   */
  const controllersRef = useRef<Set<AbortController>>(new Set());

  useEffect(() => {
    const controllers = controllersRef.current;
    return () => {
      for (const ctrl of controllers) ctrl.abort();
      controllers.clear();
    };
  }, []);

  /**
   * Helper — true if `err` is the AbortError DOMException that
   * `fetch()` throws when its signal is aborted. The catch blocks
   * below use this to skip the error-state setState (the abort was
   * an intentional teardown, not a fetch failure the user should
   * see).
   */
  const isAbortError = (err: unknown): boolean =>
    typeof DOMException !== 'undefined' &&
    err instanceof DOMException &&
    err.name === 'AbortError';

  const fetchParent = useCallback(
    async (primaryId: string) => {
      if (!input) return;

      // Inline source — synchronous L1 hydrate, no network.
      if (input.source === 'inline') {
        const inline = input.scaffolds[primaryId];
        if (!inline) {
          setParentByPrimary((p) => ({
            ...p,
            [primaryId]: {
              status: 'error',
              message: 'No scaffold authored for this step in the template.',
            },
          }));
          return;
        }
        setParentByPrimary((p) => ({
          ...p,
          [primaryId]: { status: 'success', scaffold: inline.parent },
        }));
        // Pre-hydrate authored sub-workflows so anchor list shows "Open tab".
        if (Object.keys(inline.sub_workflows).length > 0) {
          const anchors = executeWorkflowAnchorsFromParent(inline.parent.n8n_json);
          const anchorById = new Map(anchors.map((a) => [a.id, a]));
          const updates: Record<string, N8nSubEntry> = {};
          for (const [subId, scaffold] of Object.entries(inline.sub_workflows)) {
            const anchor = anchorById.get(subId);
            if (!anchor) continue;
            updates[subKey(primaryId, subId)] = {
              name: anchor.name,
              notes: anchor.notes,
              state: { status: 'success', scaffold },
            };
          }
          if (Object.keys(updates).length > 0) {
            setSubByKey((p) => ({ ...p, ...updates }));
          }
        }
        return;
      }

      // API source.
      const blueprintId = input.blueprintId;

      // Concurrent-generation guard.
      let alreadyLoading = false;
      setParentByPrimary((p) => {
        if (p[primaryId]?.status === 'loading') {
          alreadyLoading = true;
          return p;
        }
        return { ...p, [primaryId]: { status: 'loading' } };
      });
      if (alreadyLoading) return;
      // Hoist localStorage reads so each helper is called once per fetch.
      const devAiModel = getDevAiModel();
      const devReasoningEffort = getDevAiReasoningEffort();
      const ctrl = new AbortController();
      controllersRef.current.add(ctrl);
      try {
        const res = await fetch('/api/n8n-scaffold', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            blueprint_id: blueprintId,
            primary_node_id: primaryId,
            // Per-Version Caches: include version_id only when set.
            ...(input.versionId ? { version_id: input.versionId } : {}),
            // Dev-only model override (same localStorage key as the
            // DevConfigButton dropdown). Undefined in production.
            ...(devAiModel ? { _devAiModel: devAiModel } : {}),
            ...(devReasoningEffort
              ? { _devReasoningEffort: devReasoningEffort }
              : {}),
          }),
          signal: ctrl.signal,
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            error?: string;
            code?: string;
          } | null;
          // 404 + VERSION_HAS_NO_CACHE = past version, no n8n scaffold
          // generated for this primary. Surface as a distinct status
          // so the modal renders a friendly empty state.
          if (res.status === 404 && body?.code === 'VERSION_HAS_NO_CACHE') {
            setParentByPrimary((p) => ({
              ...p,
              [primaryId]: { status: 'no-cache-for-version' },
            }));
            return;
          }
          throw new Error(body?.error ?? `Request failed with status ${res.status}`);
        }
        const data = (await res.json()) as N8nScaffoldParentResponse;
        setParentByPrimary((p) => ({
          ...p,
          [primaryId]: { status: 'success', scaffold: data.scaffold },
        }));

        // Hydrate previously-cached sub-workflows from the server response.
        if (data.sub_workflows && Object.keys(data.sub_workflows).length > 0) {
          const anchors = executeWorkflowAnchorsFromParent(data.scaffold.n8n_json);
          const anchorById = new Map(anchors.map((a) => [a.id, a]));
          const updates: Record<string, N8nSubEntry> = {};
          for (const [subId, scaffold] of Object.entries(data.sub_workflows)) {
            const anchor = anchorById.get(subId);
            if (!anchor) continue;
            updates[subKey(primaryId, subId)] = {
              name: anchor.name,
              notes: anchor.notes,
              state: { status: 'success', scaffold },
            };
          }
          if (Object.keys(updates).length > 0) {
            setSubByKey((p) => ({ ...p, ...updates }));
          }
        }
      } catch (err) {
        // Aborts are intentional teardowns (unmount) — skip the
        // error-state setState. Without this guard, every torn-down
        // hook would flash an error row into the cache that a re-mount
        // would surface to the user.
        if (isAbortError(err)) return;
        console.error('[WorkflowDiagram] n8n parent fetch failed', err);
        setParentByPrimary((p) => ({
          ...p,
          [primaryId]: {
            status: 'error',
            message: err instanceof Error ? err.message : 'Failed to generate scaffold.',
          },
        }));
      } finally {
        controllersRef.current.delete(ctrl);
      }
    },
    [input],
  );

  const fetchSubWorkflow = useCallback(
    async (primaryId: string, anchor: ExecuteWorkflowAnchor) => {
      if (!input) return;
      const key = subKey(primaryId, anchor.id);

      // Inline source.
      if (input.source === 'inline') {
        const inline = input.scaffolds[primaryId]?.sub_workflows?.[anchor.id];
        if (!inline) {
          setSubByKey((p) => ({
            ...p,
            [key]: {
              name: anchor.name,
              notes: anchor.notes,
              state: {
                status: 'error',
                message: 'No sub-workflow authored for this step in the template.',
              },
            },
          }));
          return;
        }
        setSubByKey((p) => ({
          ...p,
          [key]: {
            name: anchor.name,
            notes: anchor.notes,
            state: { status: 'success', scaffold: inline },
          },
        }));
        return;
      }

      // API source.
      const blueprintId = input.blueprintId;

      let alreadyLoading = false;
      setSubByKey((p) => {
        if (p[key]?.state.status === 'loading') {
          alreadyLoading = true;
          return p;
        }
        return {
          ...p,
          [key]: {
            name: anchor.name,
            notes: anchor.notes,
            state: { status: 'loading' },
          },
        };
      });
      if (alreadyLoading) return;
      // Hoist localStorage reads so each helper is called once per fetch.
      const devAiModel = getDevAiModel();
      const devReasoningEffort = getDevAiReasoningEffort();
      const ctrl = new AbortController();
      controllersRef.current.add(ctrl);
      try {
        const res = await fetch('/api/n8n-scaffold', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            blueprint_id: blueprintId,
            primary_node_id: primaryId,
            sub_workflow_id: anchor.id,
            // Per-Version Caches: include version_id only when set.
            ...(input.versionId ? { version_id: input.versionId } : {}),
            // Dev-only model override.
            ...(devAiModel ? { _devAiModel: devAiModel } : {}),
            ...(devReasoningEffort
              ? { _devReasoningEffort: devReasoningEffort }
              : {}),
          }),
          signal: ctrl.signal,
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            error?: string;
            code?: string;
          } | null;
          if (res.status === 404 && body?.code === 'VERSION_HAS_NO_CACHE') {
            setSubByKey((p) => ({
              ...p,
              [key]: {
                name: anchor.name,
                notes: anchor.notes,
                state: { status: 'no-cache-for-version' },
              },
            }));
            return;
          }
          throw new Error(body?.error ?? `Request failed with status ${res.status}`);
        }
        const data = (await res.json()) as N8nScaffoldSubWorkflowResponse;
        setSubByKey((p) => ({
          ...p,
          [key]: {
            name: anchor.name,
            notes: anchor.notes,
            state: { status: 'success', scaffold: data.scaffold },
          },
        }));
      } catch (err) {
        if (isAbortError(err)) return;
        console.error('[WorkflowDiagram] n8n sub-workflow fetch failed', err);
        setSubByKey((p) => ({
          ...p,
          [key]: {
            name: anchor.name,
            notes: anchor.notes,
            state: {
              status: 'error',
              message: err instanceof Error ? err.message : 'Failed to generate scaffold.',
            },
          },
        }));
      } finally {
        controllersRef.current.delete(ctrl);
      }
    },
    [input],
  );

  return {
    parentByPrimary,
    subByKey,
    fetchParent,
    fetchSubWorkflow,
  };
}

'use client';

/**
 * Phase 7.8 — `useDatabaseSchemaCache`
 *
 * Extracted from WorkflowDiagram.tsx. Owns the L1 per-tool schema cache
 * + the fetch logic that routes between the inline (template) and API
 * (generated blueprint) sources. The caller owns the modal open/close
 * state since that lives next to the canvas click handlers.
 *
 * The hook is data-only — no JSX, no React Flow knowledge. That makes
 * the schema-modal logic independently testable via `renderHook` and
 * keeps `WorkflowDiagram` 100+ lines lighter.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { DatabaseSchemaResponse } from '@/lib/database-schema/schemas';
import type { ResolvedSchemaCapability } from '@/lib/catalog/database-schema-capabilities';
import { getDevAiModel } from '@/lib/dev-ai-model';
import { getDevAiReasoningEffort } from '@/lib/dev-ai-reasoning-effort';

/**
 * The mirrored union of `WorkflowDiagram`'s `databaseSchemaProps` —
 * either inline template schemas baked into the bundle, or an API path
 * keyed by blueprint id. Identical shape on both branches: the cache
 * handler picks the right code path based on `source`.
 */
export type DatabaseSchemaSource =
  | {
      source: 'inline';
      schemas: Record<string, DatabaseSchemaResponse>;
      capabilities: ResolvedSchemaCapability[];
    }
  | {
      source: 'api';
      blueprintId: string;
      capabilities: ResolvedSchemaCapability[];
      /**
       * Per-Version Caches (Phase 4) — when set, the fetch lands on
       * the route's past-version branch and reads from `version_caches`
       * for that version_id. Null/undefined = live current version.
       */
      versionId?: string | null;
    };

export type DatabaseSchemaModalStatusInternal =
  | 'loading'
  | 'error'
  // Viewer isn't signed in (route 401'd) — e.g. a shared blueprint opened in
  // a logged-out browser. Rendered as a "create an account" prompt instead of
  // a raw error + doomed retry.
  | 'auth-required'
  | 'success'
  | 'no-cache-for-version';

export type UseDatabaseSchemaCacheResult = {
  /** Currently-selected catalog tool id (whose schema the picker is showing). */
  selectedToolId: string | null;
  setSelectedToolId: (id: string | null) => void;

  /** Capability + display name + tool id for the active tool. Null when the input is null/empty. */
  activeCapability: ResolvedSchemaCapability | null;

  /** The schema payload for the active tool — null if not yet cached or input absent. */
  activeSchema: DatabaseSchemaResponse | null;

  /** Status of the active tool's fetch (`loading` until first success / error). */
  status: DatabaseSchemaModalStatusInternal;

  /** Last error message — only meaningful when status === 'error'. */
  error: string | null;

  /** Whether the cache cluster is mid-flight on the active tool. */
  isFetching: boolean;

  /**
   * Fire a fetch for the given tool id. Routes between inline / API source
   * automatically. The status and selectedToolId state flip in lockstep so
   * the consumer can render a loading state by combining status + open.
   */
  fetchSchemaForTool: (toolId: string) => Promise<void>;

  /** Convenience — fetch the active tool's schema (uses activeCapability.toolId). */
  fetchActive: () => Promise<void>;
};

export function useDatabaseSchemaCache(
  input: DatabaseSchemaSource | null | undefined,
  options: { modalOpen: boolean },
): UseDatabaseSchemaCacheResult {
  const [cacheByTool, setCacheByTool] = useState<
    Record<string, DatabaseSchemaResponse>
  >({});
  const [status, setStatus] = useState<DatabaseSchemaModalStatusInternal>('loading');
  const [error, setError] = useState<string | null>(null);
  const [selectedToolId, setSelectedToolId] = useState<string | null>(null);

  /**
   * Matches the sibling cache hooks (`use-n8n-scaffold-cache`,
   * `use-arch-decisions-cache`, `use-ai-prompts-cache`): each in-flight
   * fetch gets an `AbortController`; all are aborted on unmount. The
   * `/api/database-schema` route runs a reasoning model with 30-90s wall
   * times — orphaning these requests after a modal close wastes serious
   * bandwidth AND risks the late `setStatus('error')` flashing onto a
   * different tool's view (since `status` is a single shared cell, not
   * per-tool keyed). `isAbortError` filters the abort exception out of
   * the catch so the abort itself never renders as a failure.
   */
  const controllersRef = useRef<Set<AbortController>>(new Set());

  useEffect(() => {
    const controllers = controllersRef.current;
    return () => {
      for (const ctrl of controllers) ctrl.abort();
      controllers.clear();
    };
  }, []);

  const isAbortError = (err: unknown): boolean =>
    typeof DOMException !== 'undefined' &&
    err instanceof DOMException &&
    err.name === 'AbortError';

  // Active capability resolves whenever the input changes or the user
  // flips the picker. Falls back to the first capability so the canvas
  // node and modal start aligned, and so a stale picker value from a
  // previous blueprint can't render the wrong tool.
  const activeCapability = useMemo<ResolvedSchemaCapability | null>(() => {
    if (!input) return null;
    const caps = input.capabilities;
    if (caps.length === 0) return null;
    return caps.find((c) => c.toolId === selectedToolId) ?? caps[0];
  }, [input, selectedToolId]);

  const fetchSchemaForTool = useCallback(
    async (toolId: string) => {
      if (!input) return;

      // Inline source — schemas are baked into the JS bundle (templates).
      if (input.source === 'inline') {
        const inline = input.schemas[toolId];
        if (inline) {
          setCacheByTool((prev) => ({ ...prev, [toolId]: inline }));
          setStatus('success');
          setError(null);
        } else {
          setStatus('error');
          setError(`No template schema authored for ${toolId}.`);
        }
        return;
      }

      // API source — L1 hit (per-tool, key includes versionId so a
      // past-version cache hit doesn't leak into the current view).
      const versionId = input.versionId ?? '';
      const cacheKey = `${versionId}:${toolId}`;
      if (cacheByTool[cacheKey]) {
        setStatus('success');
        setError(null);
        return;
      }

      // Hoist before any await so narrowing survives the boundary.
      const blueprintId = input.blueprintId;
      const targetVersionId = input.versionId;

      setStatus('loading');
      setError(null);
      // Hoist localStorage reads so each helper is called once per fetch.
      const devAiModel = getDevAiModel();
      const devReasoningEffort = getDevAiReasoningEffort();
      const ctrl = new AbortController();
      controllersRef.current.add(ctrl);
      try {
        const res = await fetch('/api/database-schema', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            blueprint_id: blueprintId,
            tool_id: toolId,
            // Per-Version Caches: include version_id only when set.
            ...(targetVersionId ? { version_id: targetVersionId } : {}),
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
          // 404 + VERSION_HAS_NO_CACHE = past version, no DB schema
          // generated. Surface as a distinct status so the modal can
          // render a friendly empty state instead of an error toast.
          if (res.status === 404 && body?.code === 'VERSION_HAS_NO_CACHE') {
            setStatus('no-cache-for-version');
            setError(null);
            return;
          }
          // Anonymous viewer (shared blueprint in a logged-out browser).
          // Surface a friendly "sign in" state, not the raw 401.
          if (res.status === 401) {
            setStatus('auth-required');
            setError(null);
            return;
          }
          throw new Error(body?.error ?? `Request failed with status ${res.status}`);
        }
        const data = (await res.json()) as {
          schema: DatabaseSchemaResponse;
          tool_id?: string;
          toolId?: string;
        };
        const respToolId = data.tool_id ?? data.toolId ?? toolId;
        const respCacheKey = `${versionId}:${respToolId}`;
        setCacheByTool((prev) => ({ ...prev, [respCacheKey]: data.schema }));
        setStatus('success');
      } catch (err) {
        // Aborts are intentional teardowns (unmount) — skip the
        // error-state setState. Without this guard, every torn-down
        // hook would flash an error onto the status cell that a
        // re-mount would surface to the user as a phantom failure.
        if (isAbortError(err)) return;
        console.error('[WorkflowDiagram] schema fetch failed', err);
        setError(err instanceof Error ? err.message : 'Failed to generate schema.');
        setStatus('error');
      } finally {
        controllersRef.current.delete(ctrl);
      }
    },
    [input, cacheByTool],
  );

  const fetchActive = useCallback(async () => {
    if (!activeCapability) return;
    await fetchSchemaForTool(activeCapability.toolId);
  }, [activeCapability, fetchSchemaForTool]);

  // Per-Version Caches: read activeSchema using the compound key for
  // API source (so a past-version cache doesn't leak into current).
  // Inline source still uses the bare toolId because templates aren't
  // versioned.
  const activeSchema = activeCapability
    ? input?.source === 'api'
      ? cacheByTool[`${input.versionId ?? ''}:${activeCapability.toolId}`] ?? null
      : cacheByTool[activeCapability.toolId] ?? null
    : null;
  const isFetching = options.modalOpen && status === 'loading';

  return {
    selectedToolId,
    setSelectedToolId,
    activeCapability,
    activeSchema,
    status,
    error,
    isFetching,
    fetchSchemaForTool,
    fetchActive,
  };
}

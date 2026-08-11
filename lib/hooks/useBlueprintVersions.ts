'use client';

/**
 * Client hook for the per-blueprint version archive.
 *
 * Lifecycle:
 *   - `versions` is null until `load()` is called — keeps egress free until
 *     the user actually opens the version panel.
 *   - `load()` populates it; safe to call repeatedly (idempotent refetch).
 *   - `rename()` and `promote()` mutate the server then update local state.
 *
 * Why a separate hook (not part of useBlueprints): the versions array can be
 * 50KB+ per blueprint; bundling it into the global list cache would fight
 * the egress-conscious design of `/api/blueprints`. This hook owns the
 * lazy-load lifecycle for ONE blueprint at a time.
 */

import { useCallback, useEffect, useState } from 'react';

import { actionToast } from '@/components/ui/alert-banner';
import type { BlueprintVersion } from '@/lib/types';

interface UseBlueprintVersionsResult {
  versions: BlueprintVersion[] | null;
  currentIndex: number;
  isLoading: boolean;
  error: string | null;
  /** Re-fetch the archive. Called on mount when `enabled` is true. */
  load: () => Promise<void>;
  /** Server: PATCH new name; local: mutate the version's `name` field. */
  rename: (versionId: string, name: string | null) => Promise<void>;
  /**
   * Server: POST promote (mirrors version to top-level columns + bumps index);
   * local: shift currentIndex. The consumer should refresh `useBlueprints`
   * after this resolves so the sidebar and detail view pick up the new
   * top-level snapshot.
   *
   * `expectedMutationVersion` (audit § 1.1) — when supplied, the server
   * gates the UPDATE on it. A racing tab whose mutation_version has been
   * superseded triggers a 409 `PROMOTE_RACE_LOST`, which we surface as
   * a "refresh and try again" toast rather than silently overwriting
   * the other tab's promotion. Pass the current blueprint's
   * `mutation_version` from the parent — omit only if the parent doesn't
   * have the field (legacy rows pre-Phase-8.3).
   */
  promote: (versionId: string, expectedMutationVersion?: number | null) => Promise<void>;
}

export function useBlueprintVersions(
  blueprintId: string | null,
  options: { enabled?: boolean } = {},
): UseBlueprintVersionsResult {
  const { enabled = false } = options;

  const [versions, setVersions] = useState<BlueprintVersion[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!blueprintId) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/blueprints/${blueprintId}/versions`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Request failed with status ${res.status}`);
      }
      const data = (await res.json()) as {
        versions: BlueprintVersion[];
        current_version_index: number;
      };
      setVersions(data.versions);
      setCurrentIndex(data.current_version_index);
    } catch (err) {
      console.error('[useBlueprintVersions] load failed:', err);
      setError(err instanceof Error ? err.message : 'Failed to load version history.');
    } finally {
      setIsLoading(false);
    }
  }, [blueprintId]);

  // Auto-load when enabled flips true (e.g. the panel opens). The hook itself
  // doesn't open the panel — the caller decides via `enabled`.
  useEffect(() => {
    if (!enabled || !blueprintId) return;
    void load();
  }, [enabled, blueprintId, load]);

  const rename = useCallback(
    async (versionId: string, name: string | null) => {
      if (!blueprintId) return;
      // Optimistic update: flip the local name first, roll back on failure.
      // Cheap and feels instant even on slow connections.
      const prev = versions;
      setVersions((p) =>
        p ? p.map((v) => (v.id === versionId ? { ...v, name } : v)) : p,
      );
      try {
        const res = await fetch(
          `/api/blueprints/${blueprintId}/versions/${versionId}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name }),
          },
        );
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error ?? `Request failed with status ${res.status}`);
        }
        actionToast.success('Version renamed');
      } catch (err) {
        console.error('[useBlueprintVersions] rename failed:', err);
        setVersions(prev);
        actionToast.error('Rename failed. Try again.');
      }
    },
    [blueprintId, versions],
  );

  const promote = useCallback(
    async (versionId: string, expectedMutationVersion?: number | null) => {
      if (!blueprintId) return;
      try {
        const res = await fetch(
          `/api/blueprints/${blueprintId}/versions/${versionId}/promote`,
          {
            method: 'POST',
            headers:
              typeof expectedMutationVersion === 'number'
                ? { 'Content-Type': 'application/json' }
                : undefined,
            body:
              typeof expectedMutationVersion === 'number'
                ? JSON.stringify({ expected_mutation_version: expectedMutationVersion })
                : undefined,
          },
        );
        // Audit § 1.1 — race-lost path. Distinguish from generic failure so
        // the user gets actionable copy ("refresh and try") and we don't
        // silently re-fire the same write.
        if (res.status === 409) {
          const body = (await res.json().catch(() => null)) as
            | { error?: string; code?: string }
            | null;
          if (body?.code === 'PROMOTE_RACE_LOST') {
            actionToast.error(
              body.error ??
                'Another tab promoted a different version. Refresh and try again.',
            );
            return;
          }
        }
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error ?? `Request failed with status ${res.status}`);
        }
        const data = (await res.json()) as { current_version_index: number };
        setCurrentIndex(data.current_version_index);
        actionToast.success('Version applied', {
          description: 'This version is now the current one.',
        });
      } catch (err) {
        console.error('[useBlueprintVersions] promote failed:', err);
        actionToast.error('Could not apply this version. Try again.');
      }
    },
    [blueprintId],
  );

  return { versions, currentIndex, isLoading, error, load, rename, promote };
}

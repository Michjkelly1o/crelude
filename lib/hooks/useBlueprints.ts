'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import { actionToast } from '@/components/ui/alert-banner';
import type { Blueprint } from '@/lib/types';

function sortBlueprints(list: Blueprint[]): Blueprint[] {
  return [...list].sort((a, b) => {
    if (a.is_starred !== b.is_starred) return Number(b.is_starred) - Number(a.is_starred);
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

/**
 * Module-level cache shared by every `useBlueprints()` instance in this
 * client session. Without it, navigating between pages (home → templates →
 * blueprint detail) re-mounts the sidebar with an empty list while the
 * route's hook re-fetches — the recents column visibly blinks. With the
 * cache, a freshly-mounted hook seeds its initial state from the last
 * known list, and the background fetch refreshes silently. Mutations
 * (add/star/rename/remove) write through the cache so every later mount
 * sees the optimistic update.
 *
 * The cache lives for the page lifecycle: closed on tab close, cleared on
 * reload — which matches the data freshness guarantee we already get from
 * `cache: 'no-store'` on the fetch.
 */
let cachedBlueprints: Blueprint[] | null = null;

/**
 * Single source of truth for the signed-in user's blueprints.
 * All state lives in Supabase via `/api/blueprints*`; this hook keeps a local
 * mirror for optimistic UI and refreshes it from the server on mount + on
 * sign-in changes. There is no anonymous / localStorage fallback by design —
 * `middleware.ts` forces sign-in on every non-public route.
 */
export function useBlueprints() {
  const { isSignedIn, isLoaded } = useAuth();
  // Seed from the module-level cache so a remount during navigation never
  // has to render an empty Recents list. If the cache is empty (very first
  // mount in the session) we keep the original `isLoading=true` so the
  // sidebar shows its skeleton instead of a flash of "0 blueprints".
  const [blueprints, setBlueprints] = useState<Blueprint[]>(cachedBlueprints ?? []);
  const [isLoading, setIsLoading] = useState(cachedBlueprints === null);
  const reqIdRef = useRef(0);

  /** Update local state AND the cross-mount cache in one go. */
  const writeBlueprints = useCallback(
    (next: Blueprint[] | ((prev: Blueprint[]) => Blueprint[])) => {
      setBlueprints((prev) => {
        const value = typeof next === 'function' ? (next as (p: Blueprint[]) => Blueprint[])(prev) : next;
        cachedBlueprints = value;
        return value;
      });
    },
    []
  );

  /**
   * Returns the freshly-fetched list (or an empty array on failure) so
   * callers can synchronously look up "current blueprint" after a server-
   * side mutation that changed its top-level fields (e.g. version promote).
   * The local state update happens in parallel via `writeBlueprints`.
   */
  const fetchAll = useCallback(async (): Promise<Blueprint[]> => {
    const myReq = ++reqIdRef.current;
    // Only flip to loading if we have nothing yet — when we already have a
    // cached list, the refresh is silent and doesn't blank the sidebar.
    if (cachedBlueprints === null) setIsLoading(true);
    try {
      const res = await fetch('/api/blueprints', { method: 'GET', cache: 'no-store' });
      if (!res.ok) {
        // Don't wipe a good cached list on a transient refetch failure.
        // Emptying `blueprints` mid-session briefly made the deep-link
        // effect in app/page.tsx (`/?b=<id>`) find no match and bounce
        // the user back to home — which read as "the modal closed and
        // sent me home" while a heavy secondary LLM call had the server
        // busy. Only clear on the very FIRST load (nothing cached yet).
        if (myReq === reqIdRef.current && cachedBlueprints === null) {
          writeBlueprints([]);
        }
        return cachedBlueprints ?? [];
      }
      const json = (await res.json()) as { blueprints?: Blueprint[] };
      const next = sortBlueprints(json.blueprints ?? []);
      if (myReq === reqIdRef.current) {
        writeBlueprints(next);
      }
      return next;
    } catch (err) {
      console.error('[useBlueprints] fetch failed:', err);
      // Same rule as the !res.ok branch: preserve an existing cached
      // list rather than blanking it on a transient network error.
      if (myReq === reqIdRef.current && cachedBlueprints === null) {
        writeBlueprints([]);
      }
      return cachedBlueprints ?? [];
    } finally {
      if (myReq === reqIdRef.current) setIsLoading(false);
    }
  }, [writeBlueprints]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      // Sign-out wipes the cache — the next signed-in mount starts cold.
      cachedBlueprints = null;
      setBlueprints([]);
      setIsLoading(false);
      return;
    }
    void fetchAll();
  }, [isLoaded, isSignedIn, fetchAll]);

  /** Insert locally — used right after /api/generate returns the freshly persisted row. */
  const add = useCallback((blueprint: Blueprint) => {
    writeBlueprints((prev) => sortBlueprints([blueprint, ...prev]));
  }, [writeBlueprints]);

  const star = useCallback(async (id: string, isStarred: boolean) => {
    writeBlueprints((prev) =>
      sortBlueprints(prev.map((b) => (b.id === id ? { ...b, is_starred: isStarred } : b)))
    );
    try {
      const res = await fetch(`/api/blueprints/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_starred: isStarred }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      console.error('[useBlueprints] star failed:', err);
      actionToast.error('Could not save your change. Refresh and try again.');
      void fetchAll();
    }
  }, [fetchAll]);

  const rename = useCallback(async (id: string, title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    writeBlueprints((prev) => prev.map((b) => (b.id === id ? { ...b, title: trimmed } : b)));
    try {
      const res = await fetch(`/api/blueprints/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: trimmed }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      actionToast.success('Blueprint renamed', {
        description: 'The new blueprint name has been saved to the workspace.',
      });
    } catch (err) {
      console.error('[useBlueprints] rename failed:', err);
      actionToast.error('Rename failed. Refresh and try again.');
      void fetchAll();
    }
  }, [fetchAll]);

  const remove = useCallback(async (id: string) => {
    const snapshot = blueprints;
    writeBlueprints((prev) => prev.filter((b) => b.id !== id));
    try {
      const res = await fetch(`/api/blueprints/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      actionToast.error('Blueprint deleted', {
        description:
          'The blueprint and its associated data have been permanently removed.',
      });
    } catch (err) {
      console.error('[useBlueprints] delete failed:', err);
      writeBlueprints(snapshot);
      actionToast.error('Delete failed. Refresh and try again.');
    }
  }, [blueprints, writeBlueprints]);

  return { blueprints, isLoading, add, star, rename, remove, refresh: fetchAll };
}

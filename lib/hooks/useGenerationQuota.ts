'use client';

/**
 * Reads the signed-in user's current generation budget from
 * `/api/generation-quota`. Returns the raw payload + a `refresh()` so the
 * home page can ping after a successful generation and the sidebar pill
 * reflects the new "remaining" count without a full reload.
 */

import { useCallback, useEffect, useState } from 'react';

export interface GenerationQuotaData {
  unlimited: boolean;
  daily?: {
    used: number;
    limit: number;
    remaining: number;
  };
}

/**
 * Module-level cache + subscriber set. Lets every hook instance share the
 * same payload — so when app/page.tsx calls refresh() after a successful
 * generation, the SidebarProfile pill updates in the same tick.
 */
let cachedQuota: GenerationQuotaData | null = null;
const subscribers = new Set<(data: GenerationQuotaData | null) => void>();

function notifyAll(data: GenerationQuotaData | null) {
  cachedQuota = data;
  subscribers.forEach((fn) => fn(data));
}

export function useGenerationQuota() {
  const [data, setData] = useState<GenerationQuotaData | null>(cachedQuota);
  const [isLoading, setIsLoading] = useState(cachedQuota === null);

  useEffect(() => {
    subscribers.add(setData);
    return () => {
      subscribers.delete(setData);
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/generation-quota', { cache: 'no-store' });
      if (!res.ok) {
        // Silent failure — sidebar pill just shows "—". Don't disrupt the app.
        return;
      }
      const json = (await res.json()) as GenerationQuotaData;
      notifyAll(json);
    } catch (err) {
      console.error('[useGenerationQuota] fetch failed:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // First mount in the session triggers the fetch; later mounts read the cache.
    if (cachedQuota === null) void refresh();
  }, [refresh]);

  return { data, isLoading, refresh };
}

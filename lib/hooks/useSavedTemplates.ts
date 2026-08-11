'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import { actionToast } from '@/components/ui/alert-banner';

type SavedRow = { template_id: string; created_at: string };

/**
 * Single source of truth for the signed-in user's bookmarked templates.
 * Mirrors `useBlueprints` — optimistic UI, server is authoritative.
 */
export function useSavedTemplates() {
  const { isSignedIn, isLoaded } = useAuth();
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const reqIdRef = useRef(0);

  const fetchAll = useCallback(async () => {
    const myReq = ++reqIdRef.current;
    setIsLoading(true);
    try {
      const res = await fetch('/api/saved-templates', { method: 'GET', cache: 'no-store' });
      if (!res.ok) {
        if (myReq === reqIdRef.current) setSavedIds(new Set());
        return;
      }
      const json = (await res.json()) as { saved_templates?: SavedRow[] };
      if (myReq === reqIdRef.current) {
        setSavedIds(new Set((json.saved_templates ?? []).map((r) => r.template_id)));
      }
    } catch (err) {
      console.error('[useSavedTemplates] fetch failed:', err);
      if (myReq === reqIdRef.current) setSavedIds(new Set());
    } finally {
      if (myReq === reqIdRef.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setSavedIds(new Set());
      setIsLoading(false);
      return;
    }
    void fetchAll();
  }, [isLoaded, isSignedIn, fetchAll]);

  const isSaved = useCallback((id: string) => savedIds.has(id), [savedIds]);

  const save = useCallback(
    async (templateId: string) => {
      // Optimistic add — revert on failure.
      const snapshot = savedIds;
      setSavedIds((prev) => new Set(prev).add(templateId));
      try {
        const res = await fetch('/api/saved-templates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ template_id: templateId }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      } catch (err) {
        console.error('[useSavedTemplates] save failed:', err);
        actionToast.error('Could not save the template. Try again in a moment.');
        setSavedIds(snapshot);
      }
    },
    [savedIds]
  );

  const unsave = useCallback(
    async (templateId: string) => {
      const snapshot = savedIds;
      setSavedIds((prev) => {
        const next = new Set(prev);
        next.delete(templateId);
        return next;
      });
      try {
        const res = await fetch(`/api/saved-templates/${templateId}`, { method: 'DELETE' });
        if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
      } catch (err) {
        console.error('[useSavedTemplates] unsave failed:', err);
        actionToast.error('Could not remove the bookmark. Try again in a moment.');
        setSavedIds(snapshot);
      }
    },
    [savedIds]
  );

  const toggle = useCallback(
    (templateId: string) => {
      if (savedIds.has(templateId)) return unsave(templateId);
      return save(templateId);
    },
    [savedIds, save, unsave]
  );

  return { savedIds, isSaved, save, unsave, toggle, isLoading, refresh: fetchAll };
}

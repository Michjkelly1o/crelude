'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import type { Blueprint } from '@/lib/types';

const STORAGE_KEY = 'tba-blueprints';

function sortBlueprints(list: Blueprint[]): Blueprint[] {
  return [...list].sort((a, b) => {
    if (a.is_starred !== b.is_starred) return Number(b.is_starred) - Number(a.is_starred);
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

function loadFromStorage(): Blueprint[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Blueprint[];
    return sortBlueprints(parsed);
  } catch {
    return [];
  }
}

function saveToStorage(blueprints: Blueprint[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(blueprints));
  } catch {
    /* storage full — no-op */
  }
}

export function useBlueprints() {
  const [blueprints, setBlueprints] = useState<Blueprint[]>(() => loadFromStorage());

  // Keep localStorage in sync
  useEffect(() => {
    saveToStorage(blueprints);
  }, [blueprints]);

  const add = useCallback((blueprint: Blueprint) => {
    setBlueprints((prev) => sortBlueprints([blueprint, ...prev]));
  }, []);

  const star = useCallback((id: string, isStarred: boolean) => {
    setBlueprints((prev) =>
      sortBlueprints(prev.map((b) => (b.id === id ? { ...b, is_starred: isStarred } : b)))
    );
  }, []);

  const rename = useCallback((id: string, title: string) => {
    setBlueprints((prev) => prev.map((b) => (b.id === id ? { ...b, title } : b)));
    toast.success('Blueprint renamed');
  }, []);

  const remove = useCallback((id: string) => {
    setBlueprints((prev) => prev.filter((b) => b.id !== id));
    toast.success('Blueprint deleted');
  }, []);

  return { blueprints, add, star, rename, remove };
}

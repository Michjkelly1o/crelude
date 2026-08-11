/**
 * File integrity tests for the convention-lock library
 * (spec § 14 acceptance #10 + #11).
 *
 * Turn catalog drift (a lock pointing at a tool id that was renamed or
 * removed from Supabase via `npm run sync-catalog`) into a CI break
 * instead of silent runtime degradation. The matcher silently drops
 * unknown stack ids at match time; this test asserts that the AUTHORED
 * stack ids ALL exist in the catalog so the silent-drop path never
 * fires in production.
 */
import { describe, expect, it } from 'vitest';

import { getAllLocks } from '@/lib/ai-prompt-pack/convention-loader';
import { ALL_CATALOG_TOOLS } from '@/lib/catalog/lookup-server';

const CATALOG_ID_SET = new Set(ALL_CATALOG_TOOLS.map((t) => t.id));

describe('convention locks — file integrity', () => {
  it('at least one lock is loaded (v1 ships exactly one)', () => {
    expect(getAllLocks().length).toBeGreaterThanOrEqual(1);
  });

  it('every lock has a non-empty id', () => {
    for (const lock of getAllLocks()) {
      expect(lock.id.length).toBeGreaterThan(0);
    }
  });

  it('every lock has a non-empty displayName', () => {
    for (const lock of getAllLocks()) {
      expect(lock.displayName.length).toBeGreaterThan(0);
    }
  });

  it('every lock has a non-empty body', () => {
    for (const lock of getAllLocks()) {
      expect(lock.body.trim().length).toBeGreaterThan(0);
    }
  });

  it('every lock has at least one stack id', () => {
    for (const lock of getAllLocks()) {
      expect(lock.stack.length).toBeGreaterThan(0);
    }
  });

  it('every stack id across all locks resolves to a real catalog tool', () => {
    const orphans: Array<{ lockId: string; stackId: string }> = [];
    for (const lock of getAllLocks()) {
      for (const id of lock.stack) {
        if (!CATALOG_ID_SET.has(id)) orphans.push({ lockId: lock.id, stackId: id });
      }
    }
    expect(orphans).toEqual([]);
  });

  it('no lock has duplicate stack entries', () => {
    const dupes: Array<{ lockId: string; id: string }> = [];
    for (const lock of getAllLocks()) {
      const seen = new Set<string>();
      for (const id of lock.stack) {
        if (seen.has(id)) dupes.push({ lockId: lock.id, id });
        seen.add(id);
      }
    }
    expect(dupes).toEqual([]);
  });

  it('lock ids are unique across the library', () => {
    const ids = getAllLocks().map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every lock has both authored_at + last_reviewed_at as parseable ISO date strings', () => {
    for (const lock of getAllLocks()) {
      expect(Number.isNaN(Date.parse(lock.authoredAt))).toBe(false);
      expect(Number.isNaN(Date.parse(lock.lastReviewedAt))).toBe(false);
    }
  });
});

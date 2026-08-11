/**
 * Regression for Round-2 audit § 2.1 + 2.2.
 *
 * `cacheMergeWithCAS` is the optimistic-concurrency helper both cache
 * routes (`/api/database-schema`, `/api/n8n-scaffold`) drive when
 * persisting a freshly-generated LLM payload. Two failure modes pre-
 * fix:
 *   (a) Cache write failure silently returned 200 + `cached: false`,
 *       making the client re-fire on next click and double-paying LLM
 *       cost.
 *   (b) Two concurrent requests merging different keys both read the
 *       same prior cache, both wrote the merged result, last-write-wins
 *       lost the loser's entry silently.
 *
 * The helper closes both: it returns a discriminated outcome the route
 * can map onto 503 vs 404 vs ok; and it re-reads + retries when a racing
 * transaction bumped `mutation_version`, so the final write includes
 * BOTH entries.
 */
import { describe, expect, it } from 'vitest';

import {
  cacheMergeWithCAS,
  type CacheCASDeps,
  type CacheParentRow,
} from '@/lib/cache-cas';

type Cache = Record<string, { id: string; payload: string }>;

/**
 * Build deps emulating one in-process Postgres row. Calling
 * `.race()` injects a racing UPDATE between our SELECT and our UPDATE,
 * mirroring the production race shape exactly.
 */
function makeFakeRow(initialCache: Cache | null = null, initialMutationVersion = 0) {
  let row: CacheParentRow<Cache> = {
    mutation_version: initialMutationVersion,
    cache: initialCache,
  };
  let selectCount = 0;
  let updateCount = 0;
  let buildCount = 0;

  return {
    get state() {
      return { row, selectCount, updateCount, buildCount };
    },
    /** Simulate `n` racing transactions writing different keys. */
    race(n: number) {
      for (let i = 0; i < n; i++) {
        row = {
          mutation_version: (row.mutation_version ?? 0) + 1,
          cache: {
            ...(row.cache ?? {}),
            [`racing_${i}_v${row.mutation_version}`]: {
              id: `racing_${i}`,
              payload: 'from-race',
            },
          },
        };
      }
    },
    deps: {
      selectParent: () => {
        selectCount++;
        return { ok: true as const, parent: row };
      },
      buildMerged: (existing) => {
        buildCount++;
        return {
          ...(existing ?? {}),
          mine: { id: `mine_call_${buildCount}`, payload: 'from-us' },
        };
      },
      applyUpdate: ({ predicateMutationVersion, mergedCache }) => {
        updateCount++;
        if (
          predicateMutationVersion !== null &&
          predicateMutationVersion !== row.mutation_version
        ) {
          return { ok: true as const, affected: 0 };
        }
        row = {
          mutation_version: (row.mutation_version ?? 0) + 1,
          cache: mergedCache,
        };
        return { ok: true as const, affected: 1 };
      },
    } satisfies CacheCASDeps<Cache>,
  };
}

describe('cacheMergeWithCAS', () => {
  it('writes on the first try when there is no contention', async () => {
    const fake = makeFakeRow({ existing_key: { id: 'existing', payload: 'old' } });
    const result = await cacheMergeWithCAS({ deps: fake.deps });

    expect(result).toEqual({ kind: 'ok', attempts: 1 });
    expect(fake.state.row.cache).toMatchObject({
      existing_key: { id: 'existing' },
      mine: { id: 'mine_call_1' },
    });
    expect(fake.state.selectCount).toBe(1);
    expect(fake.state.updateCount).toBe(1);
  });

  it('THE BUG: when a racing transaction wins between our SELECT and our UPDATE, we retry and BOTH entries persist', async () => {
    const fake = makeFakeRow();

    // Patch selectParent ONCE: after our first SELECT returns, a racing
    // transaction merges its own entry in + bumps mutation_version. Our
    // UPDATE filter no longer matches → 0 affected rows → helper re-
    // SELECTs (now sees the racing entry) → re-runs buildMerged (now
    // includes the racing entry in `existing`) → UPDATE merges BOTH.
    let firstSelect = true;
    const realSelect = fake.deps.selectParent;
    fake.deps.selectParent = () => {
      const out = realSelect();
      if (firstSelect) {
        firstSelect = false;
        fake.race(1);
      }
      return out;
    };

    const result = await cacheMergeWithCAS({ deps: fake.deps });

    expect(result.kind).toBe('ok');
    if (result.kind === 'ok') {
      expect(result.attempts).toBe(2); // first failed; second won
    }
    // BOTH entries on the row — the racer's AND ours. This is the
    // invariant the audit § 2.2 fix guarantees.
    const keys = Object.keys(fake.state.row.cache ?? {});
    expect(keys.some((k) => k.startsWith('racing_'))).toBe(true);
    expect(keys).toContain('mine');
  });

  it('returns race-exhausted after maxAttempts of sustained contention (route surfaces 503)', async () => {
    const fake = makeFakeRow();
    const realSelect = fake.deps.selectParent;
    fake.deps.selectParent = () => {
      const out = realSelect();
      fake.race(1); // race before EVERY update so we never win
      return out;
    };

    const result = await cacheMergeWithCAS({ deps: fake.deps });
    expect(result).toEqual({ kind: 'race-exhausted', attempts: 3 });
    expect(fake.state.selectCount).toBe(3);
    expect(fake.state.updateCount).toBe(3);
    // Our entry was NEVER written. Route maps this to 503 so the client
    // backs off + retries cleanly — no silent overwrite of the winners.
    const keys = Object.keys(fake.state.row.cache ?? {});
    expect(keys).not.toContain('mine');
  });

  it('respects a custom maxAttempts (1 = no retries)', async () => {
    const fake = makeFakeRow();
    const realSelect = fake.deps.selectParent;
    fake.deps.selectParent = () => {
      const out = realSelect();
      fake.race(1);
      return out;
    };

    const result = await cacheMergeWithCAS({ deps: fake.deps, maxAttempts: 1 });
    expect(result).toEqual({ kind: 'race-exhausted', attempts: 1 });
  });

  it('returns parent-missing without writing when the row is gone (route maps to 404)', async () => {
    let updateCalls = 0;
    const deps: CacheCASDeps<Cache> = {
      selectParent: () => ({ ok: true, parent: null }),
      buildMerged: () => ({ mine: { id: 'mine', payload: 'x' } }),
      applyUpdate: () => {
        updateCalls++;
        return { ok: true, affected: 1 };
      },
    };

    const result = await cacheMergeWithCAS({ deps });
    expect(result).toEqual({ kind: 'parent-missing' });
    expect(updateCalls).toBe(0);
  });

  it('returns select-error and stops retrying when the SELECT itself errored (route maps to 503)', async () => {
    let updateCalls = 0;
    const dbErr = new Error('connection reset');
    const deps: CacheCASDeps<Cache> = {
      selectParent: () => ({ ok: false, error: dbErr }),
      buildMerged: () => ({ mine: { id: 'mine', payload: 'x' } }),
      applyUpdate: () => {
        updateCalls++;
        return { ok: true, affected: 1 };
      },
    };

    const result = await cacheMergeWithCAS({ deps });
    expect(result).toEqual({ kind: 'select-error', error: dbErr });
    expect(updateCalls).toBe(0);
  });

  it('returns update-error when the UPDATE itself errored (distinct from race-loss, route maps to 503)', async () => {
    const dbErr = new Error('permission denied');
    const deps: CacheCASDeps<Cache> = {
      selectParent: () => ({
        ok: true,
        parent: { mutation_version: 0, cache: null },
      }),
      buildMerged: () => ({ mine: { id: 'mine', payload: 'x' } }),
      applyUpdate: () => ({ ok: false, error: dbErr }),
    };

    const result = await cacheMergeWithCAS({ deps });
    expect(result).toEqual({ kind: 'update-error', error: dbErr });
  });

  it('treats null/legacy cache as empty (no crash on rows pre-feature-ship)', async () => {
    const fake = makeFakeRow(null);
    const result = await cacheMergeWithCAS({ deps: fake.deps });
    expect(result.kind).toBe('ok');
    expect(fake.state.row.cache).toMatchObject({ mine: {} });
  });

  it('treats null mutation_version as "no lock" — allows the write without filter (legacy rows pre-trigger)', async () => {
    // Simulates a row created before the mutation_version migration
    // shipped. The helper should still write successfully — the gate
    // becomes a no-op rather than a 0-rows lockout.
    const fake = makeFakeRow(null, 0);
    fake.deps.selectParent = () => ({
      ok: true,
      parent: { mutation_version: null, cache: null },
    });
    const result = await cacheMergeWithCAS({ deps: fake.deps });
    expect(result.kind).toBe('ok');
  });

  it('builds the merged cache fresh on every retry (so racing keys land in the final write)', async () => {
    const fake = makeFakeRow();
    let firstSelect = true;
    const realSelect = fake.deps.selectParent;
    fake.deps.selectParent = () => {
      const out = realSelect();
      if (firstSelect) {
        firstSelect = false;
        fake.race(1);
      }
      return out;
    };

    await cacheMergeWithCAS({ deps: fake.deps });
    // buildMerged called once per attempt → two calls total. The
    // production routes count on this so the second build sees the
    // racing entry in `existing` and merges it forward.
    expect(fake.state.buildCount).toBe(2);
  });
});

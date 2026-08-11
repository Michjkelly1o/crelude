/**
 * Regression for Production-Readiness-Audit § 1.3 (concurrent regenerate
 * races silently lose versions).
 *
 * `regenerateBlueprintWithCAS` is the optimistic-concurrency append the
 * `/api/generate` route now drives whenever a regenerate request lands.
 * The route used to lose versions under contention; this suite locks the
 * retry/abort contract so a future refactor can't silently regress us.
 *
 * Strategy: drive the helper with synchronous fakes that simulate (a) a
 * happy path, (b) one lost race + win on retry, (c) sustained contention
 * exhausting the retry budget, (d) DB errors at both stages, (e) parent
 * missing (the "blueprint deleted mid-flight" path).
 */
import { describe, expect, it } from 'vitest';

import {
  regenerateBlueprintWithCAS,
  type RegenerateCASDeps,
  type RegenerateParentRow,
} from '@/lib/blueprint-regenerate';

type NewVersion = { id: string; idx: number };

/**
 * Build a deps object that emulates one in-process "database row":
 *   - `parent.updated_at` is bumped on every successful UPDATE (the
 *     Postgres BEFORE-UPDATE trigger in production).
 *   - `racing` lets the test inject N racing writes BEFORE the helper's
 *     next UPDATE — each one bumps `updated_at` and appends a phantom
 *     version, exactly how a concurrent regenerate from another tab
 *     would behave at the DB level.
 */
function makeFakeRow(initialVersions: unknown[] = [], initialUpdatedAt = 'T0') {
  let row: RegenerateParentRow = {
    updated_at: initialUpdatedAt,
    versions: initialVersions,
  };
  let updateCount = 0;
  let selectCount = 0;
  let buildCount = 0;

  return {
    get state() {
      return { row, updateCount, selectCount, buildCount };
    },
    /** Simulate `n` racing writes between our SELECT and our UPDATE. */
    raceBetween(n: number) {
      for (let i = 0; i < n; i++) {
        row = {
          updated_at: `T_race_${row.updated_at}_${i}`,
          versions: [...(row.versions ?? []), { id: `racing-${row.updated_at}-${i}`, idx: -1 }],
        };
      }
    },
    deps: {
      selectParent: () => {
        selectCount++;
        return { ok: true as const, parent: row };
      },
      buildNewVersion: () => {
        buildCount++;
        return { id: `v-${buildCount}`, idx: buildCount };
      },
      applyUpdate: ({ predicateUpdatedAt, nextVersions }) => {
        updateCount++;
        if (predicateUpdatedAt !== row.updated_at) {
          return { ok: true as const, affected: 0 };
        }
        // Trigger bumps updated_at on every successful write.
        row = {
          updated_at: `T${updateCount}`,
          versions: nextVersions,
        };
        return { ok: true as const, affected: 1 };
      },
    } satisfies RegenerateCASDeps<NewVersion>,
  };
}

describe('regenerateBlueprintWithCAS', () => {
  it('appends on the first try when there is no contention', async () => {
    const fake = makeFakeRow([{ id: 'v0', idx: 0 }]);
    const result = await regenerateBlueprintWithCAS({ deps: fake.deps });

    expect(result).toEqual({ kind: 'ok', attempts: 1, appendedIndex: 1, prunedCount: 0 });
    expect(fake.state.selectCount).toBe(1);
    expect(fake.state.updateCount).toBe(1);
    expect(fake.state.row.versions).toEqual([
      { id: 'v0', idx: 0 },
      { id: 'v-1', idx: 1 },
    ]);
  });

  it('THE BUG: when our SELECT is stale and a concurrent write happened, we retry and BOTH versions persist', async () => {
    const fake = makeFakeRow([{ id: 'v0', idx: 0 }]);

    // Patch selectParent ONCE: after the first SELECT returns, simulate
    // a racing transaction appending its own version before our UPDATE
    // fires. The fake's `applyUpdate` will see predicateUpdatedAt !==
    // row.updated_at and report 0 affected. The helper must retry —
    // re-SELECT (now sees the racing version), recompute nextVersions,
    // and UPDATE. End state: BOTH versions on the row. This is the
    // exact scenario the audit § 1.3 fix is for.
    let firstSelect = true;
    const realSelect = fake.deps.selectParent;
    fake.deps.selectParent = () => {
      const out = realSelect();
      if (firstSelect) {
        firstSelect = false;
        fake.raceBetween(1);
      }
      return out;
    };

    const result = await regenerateBlueprintWithCAS({ deps: fake.deps });

    expect(result.kind).toBe('ok');
    if (result.kind === 'ok') {
      expect(result.attempts).toBe(2); // first attempt lost, second won
    }
    // BOTH versions on the row — the original, the racer's, and ours.
    // (Three versions, NOT two: the bug was that the racer's would be
    // overwritten by our stale-array write.)
    expect(fake.state.row.versions).toHaveLength(3);
    expect(fake.state.row.versions?.[0]).toEqual({ id: 'v0', idx: 0 });
    // Racer's version survived.
    expect((fake.state.row.versions?.[1] as { id: string }).id).toMatch(/^racing-/);
    // Our version landed last; on the retry we got a fresh id (v-2) so
    // the test confirms `buildNewVersion` was called once per attempt.
    expect(fake.state.row.versions?.[2]).toEqual({ id: 'v-2', idx: 2 });
  });

  it('returns race-exhausted after maxAttempts (default 3) of sustained contention', async () => {
    const fake = makeFakeRow([{ id: 'v0', idx: 0 }]);
    // Inject a fresh racer between EVERY select so we never win.
    const realSelect = fake.deps.selectParent;
    fake.deps.selectParent = () => {
      const out = realSelect();
      fake.raceBetween(1);
      return out;
    };

    const result = await regenerateBlueprintWithCAS({ deps: fake.deps });

    expect(result).toEqual({ kind: 'race-exhausted', attempts: 3 });
    expect(fake.state.selectCount).toBe(3);
    expect(fake.state.updateCount).toBe(3);
    // Our version was NEVER written. The racers' all survived; the
    // route logs this to Sentry and falls through to insert-as-new so
    // the user sees a duplicate sidebar entry — never silent loss.
    expect(fake.state.row.versions?.every((v) => (v as { id: string }).id.startsWith('racing-') || (v as { id: string }).id === 'v0')).toBe(true);
  });

  it('respects a custom maxAttempts (1 = no retries)', async () => {
    const fake = makeFakeRow();
    const realSelect = fake.deps.selectParent;
    fake.deps.selectParent = () => {
      const out = realSelect();
      fake.raceBetween(1);
      return out;
    };

    const result = await regenerateBlueprintWithCAS({ deps: fake.deps, maxAttempts: 1 });
    expect(result).toEqual({ kind: 'race-exhausted', attempts: 1 });
    expect(fake.state.updateCount).toBe(1);
  });

  it('returns parent-missing without any UPDATE when the row is gone', async () => {
    let updateCalls = 0;
    const deps: RegenerateCASDeps<NewVersion> = {
      selectParent: () => ({ ok: true, parent: null }),
      buildNewVersion: () => ({ id: 'v', idx: 0 }),
      applyUpdate: () => {
        updateCalls++;
        return { ok: true, affected: 1 };
      },
    };

    const result = await regenerateBlueprintWithCAS({ deps });

    expect(result).toEqual({ kind: 'parent-missing' });
    expect(updateCalls).toBe(0);
  });

  it('returns select-error and stops retrying when the SELECT itself errored', async () => {
    let updateCalls = 0;
    const dbErr = new Error('connection reset');
    const deps: RegenerateCASDeps<NewVersion> = {
      selectParent: () => ({ ok: false, error: dbErr }),
      buildNewVersion: () => ({ id: 'v', idx: 0 }),
      applyUpdate: () => {
        updateCalls++;
        return { ok: true, affected: 1 };
      },
    };

    const result = await regenerateBlueprintWithCAS({ deps });

    expect(result).toEqual({ kind: 'select-error', error: dbErr });
    expect(updateCalls).toBe(0);
  });

  it('returns update-error when the UPDATE itself errored (distinct from race-loss)', async () => {
    const dbErr = new Error('permission denied');
    const deps: RegenerateCASDeps<NewVersion> = {
      selectParent: () => ({ ok: true, parent: { updated_at: 'T0', versions: [] } }),
      buildNewVersion: () => ({ id: 'v', idx: 0 }),
      applyUpdate: () => ({ ok: false, error: dbErr }),
    };

    const result = await regenerateBlueprintWithCAS({ deps });
    expect(result).toEqual({ kind: 'update-error', error: dbErr });
  });

  it('treats null/undefined versions as an empty array (older rows without the column)', async () => {
    const fake = makeFakeRow();
    // Force versions to null to simulate legacy data.
    fake.deps.selectParent = () => ({
      ok: true,
      parent: { updated_at: 'T0', versions: null },
    });
    const result = await regenerateBlueprintWithCAS({ deps: fake.deps });
    expect(result.kind).toBe('ok');
    if (result.kind === 'ok') {
      expect(result.appendedIndex).toBe(0); // first item in a previously-null array
    }
  });

  it('builds a fresh version on every retry (uniqueness invariant)', async () => {
    const fake = makeFakeRow();
    // Lose the first attempt, win the second.
    let firstSelect = true;
    const realSelect = fake.deps.selectParent;
    fake.deps.selectParent = () => {
      const out = realSelect();
      if (firstSelect) {
        firstSelect = false;
        fake.raceBetween(1);
      }
      return out;
    };

    await regenerateBlueprintWithCAS({ deps: fake.deps });
    // buildNewVersion was called once per attempt — that's how each
    // retry got a fresh UUID in production. Two attempts → two calls.
    expect(fake.state.buildCount).toBe(2);
  });

  it('prunes oldest versions past `maxVersions` and reports prunedCount (audit § 3.x)', async () => {
    // Seed with 4 versions; cap at 3. After append (would-be 5), the
    // helper drops 2 oldest entries to keep the array at exactly 3.
    const fake = makeFakeRow([
      { id: 'v0', idx: 0 },
      { id: 'v1', idx: 1 },
      { id: 'v2', idx: 2 },
      { id: 'v3', idx: 3 },
    ]);
    const result = await regenerateBlueprintWithCAS({
      deps: fake.deps,
      maxVersions: 3,
    });

    expect(result.kind).toBe('ok');
    if (result.kind === 'ok') {
      expect(result.prunedCount).toBe(2); // 5 would-be → 3 cap → 2 dropped
      // The new version is at the END of the trimmed array.
      expect(result.appendedIndex).toBe(2);
    }
    // Persisted state: exactly 3 entries, the oldest two GONE, newest at tail.
    expect(fake.state.row.versions).toHaveLength(3);
    expect((fake.state.row.versions?.[0] as { id: string }).id).toBe('v2');
    expect((fake.state.row.versions?.[1] as { id: string }).id).toBe('v3');
    expect((fake.state.row.versions?.[2] as { id: string }).id).toBe('v-1');
  });

  it('does NOT prune when array length is at or below the cap (no spurious drops)', async () => {
    const fake = makeFakeRow([{ id: 'v0', idx: 0 }, { id: 'v1', idx: 1 }]);
    const result = await regenerateBlueprintWithCAS({
      deps: fake.deps,
      maxVersions: 5,
    });
    expect(result.kind).toBe('ok');
    if (result.kind === 'ok') expect(result.prunedCount).toBe(0);
    expect(fake.state.row.versions).toHaveLength(3);
  });

  it('default (no maxVersions) preserves unbounded behaviour', async () => {
    const fake = makeFakeRow(
      Array.from({ length: 50 }, (_, i) => ({ id: `v${i}`, idx: i })),
    );
    const result = await regenerateBlueprintWithCAS({ deps: fake.deps });
    expect(result.kind).toBe('ok');
    if (result.kind === 'ok') expect(result.prunedCount).toBe(0);
    expect(fake.state.row.versions).toHaveLength(51);
  });
});

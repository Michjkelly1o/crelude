/**
 * Optimistic-concurrency append for the blueprint `versions` JSONB array.
 *
 * Audit § 1.3 — Why this exists:
 * The original regenerate path was a non-atomic read-modify-write:
 *   1. SELECT versions
 *   2. nextVersions = [...versions, mine]
 *   3. UPDATE with full nextVersions array
 * Two concurrent regenerates on the same parent both read the same
 * `versions`, both computed `[...existing, mine]`, both wrote — the
 * second write silently overwrote the first, losing one version with
 * no error surface.
 *
 * The schema's `BEFORE UPDATE` trigger sets `updated_at = NOW()` on
 * every UPDATE (see `supabase/schema.sql`), which is the lever we
 * use: filtering UPDATE WHERE `updated_at = $previouslyReadValue` means
 * a racing transaction that beat us to it bumps the timestamp, our
 * filter no longer matches, and Supabase reports 0 rows affected. We
 * then re-read and retry.
 *
 * Why this lives in its own module (vs. inline in the route):
 *   - The retry policy is the load-bearing correctness logic. Keeping
 *     it pure (dependencies injected via callbacks) means we can unit-
 *     test the race scenarios without spinning up a real database or
 *     mocking the Supabase JS client's chained-builder fluent API.
 */

/**
 * Minimal shape of the parent blueprint row needed by the CAS append.
 * Only fields the helper actually touches — keeps the test fakes small.
 */
export type RegenerateParentRow = {
  /**
   * Postgres `updated_at` timestamp. Optimistic-concurrency guard:
   * the UPDATE filters on this value so a racing transaction bumps it
   * via the trigger and our filter no longer matches.
   */
  updated_at: string;
  /**
   * Existing versions array. We append a fresh entry; the helper is
   * tolerant of `null` / missing (treats both as `[]`) so older rows
   * without the column don't blow up.
   */
  versions: unknown[] | null;
};

/**
 * Outcome of one UPDATE round-trip. `affected` is the number of rows
 * Supabase reports as updated — 0 means a racing transaction won.
 */
export type RegenerateUpdateResult =
  | { ok: true; affected: number }
  | { ok: false; error: unknown };

/**
 * Callbacks the helper drives. In production these wrap the Supabase
 * client; in tests they're synchronous fakes that simulate a race.
 */
export type RegenerateCASDeps<V> = {
  /**
   * Read the parent row by id. Returns `null` if the row doesn't exist
   * OR doesn't belong to the user (callers should scope the read).
   * Returns `{ ok: false }` on a DB error so the caller can decide how
   * loud to be — we treat both as "give up; fall through to insert".
   */
  selectParent: () =>
    | Promise<{ ok: true; parent: RegenerateParentRow | null } | { ok: false; error: unknown }>
    | { ok: true; parent: RegenerateParentRow | null }
    | { ok: false; error: unknown };
  /**
   * Build the new version snapshot. Called once per attempt so each
   * retry gets a fresh `id` (UUID) — guarantees uniqueness in the
   * `versions` array even if the user managed to win the same UUID
   * back-to-back (vanishingly unlikely but free to defend against).
   */
  buildNewVersion: () => V;
  /**
   * Execute the UPDATE with the optimistic-concurrency filter
   * (`predicateUpdatedAt`). Must return the number of rows affected.
   */
  applyUpdate: (args: {
    predicateUpdatedAt: string;
    nextVersions: unknown[];
    nextIndex: number;
    newVersion: V;
  }) => Promise<RegenerateUpdateResult> | RegenerateUpdateResult;
};

export type RegenerateOutcome =
  | { kind: 'ok'; attempts: number; appendedIndex: number; prunedCount: number }
  | { kind: 'parent-missing' }
  | { kind: 'select-error'; error: unknown }
  | { kind: 'update-error'; error: unknown }
  | { kind: 'race-exhausted'; attempts: number };

/**
 * Cap on how many versions any single blueprint row can carry. Each
 * version snapshot includes the full `workflow_json`, `text_result`,
 * per-version cache payloads, etc. — easily 10-50 KB. Without a cap a
 * power user could grow the JSONB column past 5 MB and tank the read
 * path. Audit § 3.x.
 *
 * 25 is generous enough to cover real interactive editing sessions
 * (the version-history panel rarely shows more than a handful), while
 * keeping the row size firmly in the < 2 MB range.
 *
 * The route opts in by passing this constant as `maxVersions` to
 * `regenerateBlueprintWithCAS`. The helper itself defaults to no cap
 * so callers (and tests) that don't want pruning still get the
 * unbounded behaviour.
 */
export const MAX_BLUEPRINT_VERSIONS = 25;

/**
 * Append a new version to a blueprint with retry-on-race. Caps at
 * `maxAttempts` total tries so an adversarial / pathological race
 * pattern can't spin forever.
 *
 * The caller decides what to do with each outcome:
 *   - `ok`             → echo parent id back to the client.
 *   - `parent-missing` → fall through to "insert as new row" (same as
 *                        the pre-fix behavior for unknown ids).
 *   - `select-error`,
 *     `update-error`   → log loudly; fall through to insert-as-new.
 *   - `race-exhausted` → log loudly to Sentry (sustained contention is
 *                        a load signal), fall through to insert-as-new
 *                        so the user gets a duplicate sidebar entry
 *                        instead of silent data loss.
 */
export async function regenerateBlueprintWithCAS<V>(opts: {
  deps: RegenerateCASDeps<V>;
  maxAttempts?: number;
  /**
   * Cap on the total versions kept on the row (audit § 3.x). When set
   * and the append would exceed the cap, the OLDEST entries are
   * pruned to keep the array's length === maxVersions. The outcome's
   * `prunedCount` reports how many entries were dropped. Omit (or pass
   * `Infinity`) to disable pruning — historical default behaviour.
   */
  maxVersions?: number;
}): Promise<RegenerateOutcome> {
  const { deps } = opts;
  const maxAttempts = opts.maxAttempts ?? 3;
  const maxVersions = opts.maxVersions ?? Infinity;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const selRes = await deps.selectParent();
    if (!selRes.ok) {
      return { kind: 'select-error', error: selRes.error };
    }
    if (!selRes.parent) {
      return { kind: 'parent-missing' };
    }

    const existing = Array.isArray(selRes.parent.versions) ? selRes.parent.versions : [];
    const newVersion = deps.buildNewVersion();
    let nextVersions = [...existing, newVersion];
    // Prune oldest entries past the cap. Keeps the JSONB row bounded
    // against unbounded power-user editing. The new version is ALWAYS
    // preserved (it's at the tail of `nextVersions`).
    let prunedCount = 0;
    if (Number.isFinite(maxVersions) && nextVersions.length > maxVersions) {
      prunedCount = nextVersions.length - maxVersions;
      nextVersions = nextVersions.slice(prunedCount);
    }
    const nextIndex = nextVersions.length - 1;

    const upRes = await deps.applyUpdate({
      predicateUpdatedAt: selRes.parent.updated_at,
      nextVersions,
      nextIndex,
      newVersion,
    });
    if (!upRes.ok) {
      return { kind: 'update-error', error: upRes.error };
    }
    if (upRes.affected > 0) {
      return { kind: 'ok', attempts: attempt, appendedIndex: nextIndex, prunedCount };
    }
    // 0 rows affected → racing transaction won, re-read and retry.
  }

  return { kind: 'race-exhausted', attempts: maxAttempts };
}

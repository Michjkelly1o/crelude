/**
 * Optimistic-concurrency merge for the per-blueprint JSONB cache columns
 * (`database_schema_cache`, `n8n_workflows_cache`).
 *
 * Audit § 2.1 + 2.2 — Why this exists:
 * Both cache routes used to do a non-atomic read → merge → write on the
 * parent row. Two requests scaffolding different keys on the same
 * blueprint both read the existing cache, each merged its own entry in,
 * both wrote the merged result. Last write wins; the loser's entry
 * disappeared silently. On top of that, when the write itself failed
 * (Supabase network blip, lock timeout) the routes returned `200 OK`
 * with `cached: false` — the client read that as "regenerate on next
 * click" and the user re-paid the LLM cost.
 *
 * The schema's `blueprints_increment_mutation_version` BEFORE-UPDATE
 * trigger (see `supabase/schema.sql`) bumps `mutation_version` on
 * every UPDATE. Filtering the UPDATE on the previously-read value gives
 * us the optimistic-concurrency gate: a racing transaction bumps the
 * version, our filter no longer matches, Supabase reports 0 affected
 * rows. We re-read and retry.
 *
 * Why a separate helper from `regenerateBlueprintWithCAS`:
 * That one is shaped around appending to the `versions` ARRAY. This one
 * MERGES an OBJECT key into a JSONB cache. Sharing the file would
 * couple two different mutation shapes; keeping them parallel lets each
 * helper stay small and self-documenting.
 */

export type CacheParentRow<TCache> = {
  /**
   * Postgres-trigger-managed counter. The CAS gate filters UPDATE on
   * this value; a racing transaction bumps it via the trigger and our
   * filter no longer matches.
   */
  mutation_version: number | null;
  /**
   * Existing cache contents. The helper is tolerant of `null` — treats
   * it as an empty object so legacy rows without the cache populated
   * don't blow up.
   */
  cache: TCache | null;
};

export type CacheUpdateResult =
  | { ok: true; affected: number }
  | { ok: false; error: unknown };

export type CacheCASDeps<TCache> = {
  /**
   * Read the parent row. Returns `null` parent if the row doesn't exist
   * (404). Returns `{ ok: false }` on a DB error so the caller can
   * surface it as 503.
   */
  selectParent: () =>
    | Promise<{ ok: true; parent: CacheParentRow<TCache> | null } | { ok: false; error: unknown }>
    | { ok: true; parent: CacheParentRow<TCache> | null }
    | { ok: false; error: unknown };
  /**
   * Compute the merged cache. Receives the just-read cache (or `null`
   * on legacy rows). Pure — no side effects — so re-running on retry
   * after a race-loss produces the right merged value with the racing
   * key included.
   */
  buildMerged: (existing: TCache | null) => TCache;
  /**
   * Execute the UPDATE with the optimistic-concurrency filter
   * (`predicateMutationVersion`). Implementation must call
   * `.eq('mutation_version', predicateMutationVersion)` when the
   * value is non-null. Returns affected row count.
   */
  applyUpdate: (args: {
    predicateMutationVersion: number | null;
    mergedCache: TCache;
  }) => Promise<CacheUpdateResult> | CacheUpdateResult;
};

export type CacheCASOutcome =
  /** Successful merge. `attempts > 1` ⇒ we lost at least one race. */
  | { kind: 'ok'; attempts: number }
  /** Parent row doesn't exist (or isn't this user's). Caller should 404. */
  | { kind: 'parent-missing' }
  /** SELECT itself errored. Caller should 503. */
  | { kind: 'select-error'; error: unknown }
  /** UPDATE itself errored (distinct from race-loss). Caller should 503. */
  | { kind: 'update-error'; error: unknown }
  /**
   * Sustained contention burned the retry budget. Caller should 503;
   * the user retries cleanly without us silently overwriting whatever
   * racing tab won.
   */
  | { kind: 'race-exhausted'; attempts: number };

export async function cacheMergeWithCAS<TCache>(opts: {
  deps: CacheCASDeps<TCache>;
  maxAttempts?: number;
}): Promise<CacheCASOutcome> {
  const { deps } = opts;
  const maxAttempts = opts.maxAttempts ?? 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const selRes = await deps.selectParent();
    if (!selRes.ok) {
      return { kind: 'select-error', error: selRes.error };
    }
    if (!selRes.parent) {
      return { kind: 'parent-missing' };
    }

    const mergedCache = deps.buildMerged(selRes.parent.cache);

    const upRes = await deps.applyUpdate({
      predicateMutationVersion: selRes.parent.mutation_version,
      mergedCache,
    });
    if (!upRes.ok) {
      return { kind: 'update-error', error: upRes.error };
    }
    if (upRes.affected > 0) {
      return { kind: 'ok', attempts: attempt };
    }
    // 0 rows affected → racing transaction won, re-read and retry.
  }

  return { kind: 'race-exhausted', attempts: maxAttempts };
}

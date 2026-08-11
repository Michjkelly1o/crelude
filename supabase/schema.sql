-- Tech Blueprint Architect: Supabase Database Schema
--
-- Two scenarios:
--   A) FRESH INSTALL — run the entire "FRESH INSTALL" block below.
--   B) EXISTING DB with the older `session_id` schema — DON'T run the
--      fresh-install block; jump to the "EXISTING DB MIGRATION" block
--      at the bottom of this file. Every migration statement is idempotent.

-- ═════════════════════════════════════════════════════════
-- FRESH INSTALL
-- ═════════════════════════════════════════════════════════

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── blueprints table ──────────────────────────────────────
CREATE TABLE blueprints (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id TEXT NOT NULL,                -- Clerk user.id (e.g. "user_2a…")
  title TEXT NOT NULL,
  input_text TEXT NOT NULL,
  comfort_level TEXT NOT NULL,          -- 'visual' | 'scripter'
  primary_goal TEXT NOT NULL,           -- 'personal' | 'saas'
  text_result TEXT NOT NULL,            -- Markdown blueprint from AI
  hero_metrics JSONB,                   -- Structured executive metrics (nullable)
  architect_advisory TEXT,              -- Markdown advisory (nullable)
  workflow_json JSONB NOT NULL,         -- React Flow nodes/edges JSON
  is_starred BOOLEAN DEFAULT false,
  is_valid BOOLEAN DEFAULT true,
  rejection_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── Index for fast per-user reads ────────────────────────
CREATE INDEX idx_blueprints_user_created
  ON blueprints(user_id, created_at DESC);

-- ── Row Level Security ────────────────────────────────────
-- All access happens server-side via the service-role key (bypasses RLS).
-- Enabling RLS with NO policies means the anon and authenticated roles are
-- denied by default — defense in depth if the anon key ever leaks.
ALTER TABLE blueprints ENABLE ROW LEVEL SECURITY;

-- ── Auto-update updated_at ────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS update_blueprints_updated_at ON blueprints;
CREATE TRIGGER update_blueprints_updated_at
  BEFORE UPDATE ON blueprints
  FOR EACH ROW
  EXECUTE PROCEDURE update_updated_at_column();


-- ═════════════════════════════════════════════════════════
-- EXISTING DB MIGRATION (from the older `session_id` schema)
-- Run this block — and ONLY this block — on a DB that already has
-- the older `blueprints` table. Every statement is idempotent.
-- ═════════════════════════════════════════════════════════

ALTER TABLE blueprints
  ADD COLUMN IF NOT EXISTS user_id TEXT,
  ADD COLUMN IF NOT EXISTS hero_metrics JSONB,
  ADD COLUMN IF NOT EXISTS architect_advisory TEXT,
  ADD COLUMN IF NOT EXISTS is_valid BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS rejection_message TEXT;

ALTER TABLE blueprints ALTER COLUMN session_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_blueprints_user_created
  ON blueprints(user_id, created_at DESC);

DROP POLICY IF EXISTS "Users can view own blueprints"   ON blueprints;
DROP POLICY IF EXISTS "Users can insert own blueprints" ON blueprints;
DROP POLICY IF EXISTS "Users can update own blueprints" ON blueprints;
DROP POLICY IF EXISTS "Users can delete own blueprints" ON blueprints;

-- Old rows have NULL user_id and won't surface to any user — delete or backfill
-- if you want them visible:
--   DELETE FROM blueprints WHERE user_id IS NULL;


-- ═════════════════════════════════════════════════════════
-- AI USAGE LOG (added Phase 3 — runtime spend tracking)
-- ═════════════════════════════════════════════════════════
--
-- Every successful or failed `generateStructured()` call in lib/ai/* inserts
-- one row here (fire-and-forget — the AI response is never blocked on this
-- write). Idempotent: rerunning this block on an existing DB is safe.
--
-- Privacy: zero prompt/response text is stored. Only operational metadata
-- (provider, model, attempt count, token counts, status, short error). The
-- userId is the Clerk id — same identifier already on blueprints.
--
-- Run this whole block in the Supabase SQL editor. Until you do, the
-- usage-log code in lib/ai/usage-log.ts logs a single "table missing"
-- warning then silently no-ops; `generateStructured` keeps working.

CREATE TABLE IF NOT EXISTS ai_usage_log (
  id                UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id           TEXT,                                  -- Clerk user id; nullable for unauthenticated paths
  call_site         TEXT         NOT NULL,                 -- pipeline_step_a, db_schema, n8n_parent, …
  provider_id       TEXT         NOT NULL,                 -- openai | deepseek | anthropic
  model_id          TEXT         NOT NULL,                 -- gpt-4o-mini, deepseek-v4-pro, claude-sonnet-4-6, …
  attempts          SMALLINT     NOT NULL,                 -- 1 = first-try success; ≥2 means the retry compensator ran
  truncated         BOOLEAN      NOT NULL DEFAULT false,
  prompt_tokens     INTEGER,
  completion_tokens INTEGER,
  total_tokens      INTEGER,
  status            TEXT         NOT NULL,                 -- 'success' | 'error'
  error_summary     TEXT,                                  -- short validator/parse error; capped at 1500 chars
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Spend rollups by day/provider/model: hits the (created_at DESC) index
CREATE INDEX IF NOT EXISTS idx_ai_usage_log_created_at
  ON ai_usage_log(created_at DESC);

-- "Today's spend by provider" pattern: filter by (provider_id, created_at)
CREATE INDEX IF NOT EXISTS idx_ai_usage_log_provider_created
  ON ai_usage_log(provider_id, created_at DESC);

-- All writes happen via the service-role key (bypasses RLS). Enabling RLS
-- with no policies keeps the anon/authenticated roles locked out so a leaked
-- anon key can't exfil the cost log.
ALTER TABLE ai_usage_log ENABLE ROW LEVEL SECURITY;

-- ── Sample queries (run in Supabase SQL editor) ─────────────────────────
--
-- Today's call count + token totals by provider/model:
--
--   SELECT provider_id, model_id,
--          COUNT(*)                 AS calls,
--          SUM(prompt_tokens)       AS prompt_tokens,
--          SUM(completion_tokens)   AS completion_tokens
--   FROM ai_usage_log
--   WHERE created_at >= now() - interval '24 hours'
--   GROUP BY provider_id, model_id
--   ORDER BY calls DESC;
--
-- Retry-rate canary (high attempts = unhealthy provider OR shifting schema):
--
--   SELECT call_site, provider_id, model_id,
--          AVG(attempts)::numeric(5,2) AS avg_attempts,
--          COUNT(*) FILTER (WHERE status = 'error') AS errors,
--          COUNT(*)                                  AS total
--   FROM ai_usage_log
--   WHERE created_at >= now() - interval '24 hours'
--   GROUP BY 1, 2, 3
--   ORDER BY avg_attempts DESC;


-- ═════════════════════════════════════════════════════════
-- DEFENSIVE CONSTRAINTS (added Phase 6 — defense-in-depth)
-- ═════════════════════════════════════════════════════════
--
-- Two CHECK constraints + one NOT NULL guard. Today these invariants are
-- enforced only in application code (lib/pipeline/* and the API routes).
-- A bug there could leave the DB with `current_version_index = -1` or
-- a NULL `user_id`, both of which would cascade into ugly UI errors.
-- Postgres-level enforcement turns "possibly broken" into "impossible."
--
-- Idempotent: rerunning is a no-op. Wrapped in DO blocks because Postgres
-- doesn't support `IF NOT EXISTS` directly on CHECK constraints (only on
-- columns / tables).
--
-- PREREQUISITE for `SET NOT NULL` on user_id: confirm no rows have a NULL
-- user_id first. Run this and clean up before applying the constraint:
--
--   SELECT count(*) FROM blueprints WHERE user_id IS NULL;
--   -- If > 0, choose ONE of:
--   --   DELETE FROM blueprints WHERE user_id IS NULL;
--   --   UPDATE blueprints SET user_id = '<some_user_id>' WHERE user_id IS NULL;
--
-- Then run this block. The block itself does NOT delete data — it only
-- adds the structural guards.

DO $$
BEGIN
  -- 1. Add `current_version_index` column if absent (idempotent shim
  --    for repos that ran the early fresh-install before versioning).
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'blueprints' AND column_name = 'current_version_index'
  ) THEN
    ALTER TABLE blueprints ADD COLUMN current_version_index INT;
  END IF;

  -- 1b. Phase 8.3 — optimistic-lock column for multi-tab safety.
  --     Default 0 so existing rows accept their first mutation cleanly.
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'blueprints' AND column_name = 'mutation_version'
  ) THEN
    ALTER TABLE blueprints
      ADD COLUMN mutation_version INT NOT NULL DEFAULT 0;
  END IF;

  -- 2. CHECK constraint: current_version_index must be 0 or positive when present.
  --    NULL is allowed — caller code treats NULL as "no versions yet" / 0.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'blueprints_current_version_index_bounds_check'
  ) THEN
    ALTER TABLE blueprints
      ADD CONSTRAINT blueprints_current_version_index_bounds_check
      CHECK (current_version_index IS NULL OR current_version_index >= 0);
  END IF;

  -- 3. NOT NULL on user_id. Skipped automatically when any NULL row would
  --    block it — surface a NOTICE so the maintainer sees the cleanup step.
  IF EXISTS (SELECT 1 FROM blueprints WHERE user_id IS NULL) THEN
    RAISE NOTICE '[blueprints] user_id has NULL rows; clean them up before SET NOT NULL. Constraint NOT applied.';
  ELSE
    ALTER TABLE blueprints ALTER COLUMN user_id SET NOT NULL;
  END IF;
END $$;


-- ═════════════════════════════════════════════════════════
-- PHASE 8.3 — mutation_version auto-increment trigger
-- ═════════════════════════════════════════════════════════
--
-- Every UPDATE bumps `mutation_version` by 1. Clients can READ the
-- value, hold it across a multi-tab edit session, and (optionally)
-- pass it back as `expected_mutation_version` on the next write. The
-- route adds `.eq('mutation_version', expected)` to the update; if
-- zero rows match, the client got a 409 stale-state error.
--
-- The trigger is the SINGLE BUMP POINT — no API route needs to know
-- about the version. Routes that want the optimistic-lock check just
-- add one `.eq()` line. Routes that don't care (delete) keep working.
--
-- Idempotent. Re-running drops + recreates the function + trigger.
-- Skip the bump if the UPDATE itself set `mutation_version` (e.g. a
-- migration script that explicitly resets versions).

CREATE OR REPLACE FUNCTION blueprints_increment_mutation_version()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.mutation_version IS NULL OR NEW.mutation_version = OLD.mutation_version THEN
    NEW.mutation_version = COALESCE(OLD.mutation_version, 0) + 1;
  END IF;
  RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS bump_blueprints_mutation_version ON blueprints;
CREATE TRIGGER bump_blueprints_mutation_version
  BEFORE UPDATE ON blueprints
  FOR EACH ROW
  EXECUTE PROCEDURE blueprints_increment_mutation_version();

-- ── Optimistic-lock recipe (copy into a new mutation route) ───────────
--
-- 1. Client reads `mutation_version` from /api/blueprints or /:id GET.
-- 2. Client passes it back in the PATCH/POST body as
--    `expected_mutation_version: number`.
-- 3. Route validates + spreads into the update like so:
--
--    const { data, error } = await supabase
--      .from('blueprints')
--      .update({ ...fields })
--      .eq('id', id)
--      .eq('user_id', userId)
--      .eq('mutation_version', expected) // ← THE optimistic gate
--      .select('id, mutation_version');
--
--    if (!data || data.length === 0) {
--      // Decide: row missing vs version mismatch via a follow-up SELECT,
--      // or just return 409 and let the client refetch.
--      return NextResponse.json(
--        { error: 'Blueprint was modified in another tab. Please reload.' },
--        { status: 409 },
--      );
--    }
--
-- 4. The trigger fired BEFORE UPDATE bumped mutation_version to N+1 so
--    the returned row's value is fresh and the client knows what to
--    send next time.


-- ═════════════════════════════════════════════════════════
-- ARCHITECTURE DECISION RECORDS — per-blueprint JSONB cache
-- ═════════════════════════════════════════════════════════
--
-- Backs the "Why this, not that?" side-panel feature
-- (see docs/Feature-Specification-Architecture-Decision-Records.md).
--
-- Storage model:
--   Per-blueprint cache, keyed by clicked tool id. Each entry holds
--   the 1-4 alternative picks the LLM produced when the user first
--   clicked that tool, plus a `schema_version` for invalidation when
--   the on-disk shape evolves and a `generated_at` stamp for audit.
--
-- Shape (TypeScript):
--   {
--     [toolId: string]: {
--       schema_version: 1;
--       generated_at: string;  // ISO 8601
--       alternatives: Array<{
--         tool_id: string;
--         display_name: string;
--         tradeoff: string;
--         docs_url: string | null;
--       }>;
--     };
--   }
--
-- Why JSONB (not a separate table):
--   - Per-blueprint write pattern + read pattern — never queried across
--     blueprints. JSONB on the parent row is the simplest fit.
--   - Mirrors the existing database_schema_cache + n8n_workflows_cache
--     layout — same JSONB-per-blueprint pattern, same trust contract.
--   - Cache integrity rule: ONLY write to this column after Zod-validating
--     the LLM output. Half-written entries are never visible.
--
-- Cache invalidation:
--   - On regenerate (new version appended to `versions`): cleared to NULL
--     because the new workflow may use a different stack. The prior
--     version's archive is mirrored into the `versions[].snapshot` per
--     the existing version-archive pattern (mirrors n8n_workflows_cache).
--   - On schema-version bump: code-side reader treats version-mismatched
--     entries as cache misses and regenerates cleanly.
--
-- Idempotent.

ALTER TABLE blueprints
  ADD COLUMN IF NOT EXISTS architecture_decisions_cache JSONB;

-- No index needed: queries always touch this column via the parent row,
-- never by JSONB content. The list endpoint (/api/blueprints) excludes
-- this column from its SELECT to keep payloads small (same pattern the
-- audit § 1.6 catalog-split work established for heavy JSONB columns).


-- ═════════════════════════════════════════════════════════
-- AI PROMPTS — per-blueprint build-plan JSONB cache
-- ═════════════════════════════════════════════════════════
--
-- Backs the "AI Prompts" feature
-- (see docs/Feature-Specification-AI-Prompts.md).
--
-- Storage model:
--   Single object per blueprint (NOT a keyed map like the DB schema or
--   ADR caches). The build plan is one rendered markdown payload — the
--   user clicked the button once, got one plan back. There's no per-tool
--   sub-keying like ADRs because the plan covers ALL tools in one pass.
--
-- Shape (TypeScript):
--   {
--     schema_version: 1;
--     generated_at: string;                        // ISO 8601
--     matched_convention_lock_id: string | null;   // which lock applied, if any
--     markdown: string;                             // fully-rendered build plan
--   }
--
-- Why JSONB (not a separate table):
--   - Per-blueprint write + read pattern; never queried across blueprints.
--   - Mirrors the existing database_schema_cache + n8n_workflows_cache +
--     architecture_decisions_cache layout — same JSONB-per-blueprint
--     pattern, same trust contract.
--   - Cache integrity rule: ONLY write after Zod-validating the LLM output
--     AND passing the spec § 7.4 safety contract. Half-written entries
--     are never visible.
--
-- Cache invalidation:
--   - On regenerate (new version appended to `versions`): cleared to NULL
--     because the new stack / workflow may invalidate the plan. The prior
--     version's archive is mirrored into the `versions[].snapshot` per
--     the existing version-archive pattern.
--   - On schema-version bump: code-side reader treats version-mismatched
--     entries as cache misses and regenerates cleanly.
--   - Convention lock file edits do NOT invalidate (reactive policy per
--     spec § 9.6). Maintainers bump the schema version manually for
--     critical fixes.
--
-- Idempotent.

ALTER TABLE blueprints
  ADD COLUMN IF NOT EXISTS ai_prompt_pack_cache JSONB;

-- No index needed: same pattern as architecture_decisions_cache — queries
-- always touch this column via the parent row. The list endpoint
-- (/api/blueprints) should exclude this column from its SELECT to keep
-- payloads small.


-- ═════════════════════════════════════════════════════════
-- version_caches — per-(blueprint, version) archive of AI Prompts + ADR caches
-- ═════════════════════════════════════════════════════════
--
-- Backs the "Per-Version Caches" feature
-- (see docs/Feature-Specification-Per-Version-Caches.md).
--
-- Storage model:
--   - blueprints.ai_prompt_pack_cache, blueprints.architecture_decisions_cache
--       → "what's live RIGHT NOW for the current version"
--   - version_caches.*
--       → "what was live when version_id was the current version"
--
-- When a blueprint is regenerated (creating a new current version), the
-- OUTGOING current version's AI Prompts + ADR caches are moved into this
-- table keyed by (blueprint_id, version_id). The top-level columns on
-- `blueprints` are atomically cleared in the same UPDATE that appends the
-- new version, so a racing read can never see the old cache attached to
-- the wrong version.
--
-- Why a separate table (not an embedded field on versions[]):
--   - Blueprint row stays light. Loading the list endpoint doesn't transfer
--     N versions × ~50KB of derived markdown per blueprint.
--   - Standard SQL writes — no JSONB array element updates with race
--     hazards.
--   - Clean cascade delete via `ON DELETE CASCADE` on the foreign key.
--
-- RLS: enabled with no policies — matches the rest of the schema, the
-- service-role key bypasses RLS, and authenticated/anon roles get denied
-- by default. The route enforces ownership by joining/scoping on
-- blueprints.user_id before reading.
--
-- Idempotent.

CREATE TABLE IF NOT EXISTS version_caches (
  blueprint_id UUID NOT NULL REFERENCES blueprints(id) ON DELETE CASCADE,
  version_id   TEXT NOT NULL,
  ai_prompt_pack_cache         JSONB,
  architecture_decisions_cache JSONB,
  -- Phase 4 — added so DB Schema + n8n Scaffold caches preserve the
  -- same per-version behavior as AI Prompts + ADR Alternatives. Same
  -- archive-on-regenerate semantics (see generate route). Idempotent.
  database_schema_cache        JSONB,
  n8n_workflows_cache          JSONB,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (blueprint_id, version_id)
);

ALTER TABLE version_caches ENABLE ROW LEVEL SECURITY;

-- Idempotent column-adds for clones that already ran the original
-- Phase 1 migration. Re-running the full CREATE statement above is
-- a no-op (IF NOT EXISTS), but the new columns wouldn't be added —
-- these statements handle the upgrade path.
ALTER TABLE version_caches
  ADD COLUMN IF NOT EXISTS database_schema_cache JSONB,
  ADD COLUMN IF NOT EXISTS n8n_workflows_cache   JSONB;

-- Lookups always start from (blueprint_id, version_id) via the composite PK,
-- so no extra index is needed for the route's read path. The PK covers
-- everything. If a future "list every cached version for blueprint X"
-- query lands, add `idx_version_caches_blueprint ON version_caches(blueprint_id)`.

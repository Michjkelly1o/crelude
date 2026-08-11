-- ═════════════════════════════════════════════════════════
-- Public share migration — audit 2026-07-01
-- ═════════════════════════════════════════════════════════
-- Adds three columns to `blueprints` so an owner can toggle a
-- shareable public URL for any of their blueprints:
--
--   is_public         boolean  — true when the row is share-live
--   share_slug        text     — 12-char URL-safe id; NULL when private
--   share_created_at  timestamptz — audit trail: when share was enabled
--
-- Anonymous visitors read shared blueprints through a public API
-- route (`GET /api/shared/[slug]`) that uses the service-role key to
-- SELECT rows where `is_public = true`. RLS stays enabled with NO
-- policies (defense in depth if the anon key ever leaks) — access
-- is gated at the app layer, not the DB layer.
--
-- Idempotent: every statement uses IF NOT EXISTS, so you can run this
-- more than once safely (e.g. in dev after a DB reset).
--
-- To apply: paste this whole file into the Supabase SQL Editor and
-- run it, or use the Supabase CLI: `supabase db push`.

-- ── Columns ───────────────────────────────────────────────
ALTER TABLE blueprints
  ADD COLUMN IF NOT EXISTS is_public         BOOLEAN DEFAULT false NOT NULL,
  ADD COLUMN IF NOT EXISTS share_slug        TEXT,
  ADD COLUMN IF NOT EXISTS share_created_at  TIMESTAMPTZ;

-- ── Uniqueness on share_slug ─────────────────────────────
-- Two blueprints must not share the same slug. Nulls allowed (private
-- rows), so we can't use a plain UNIQUE constraint over the whole
-- column — a partial UNIQUE INDEX where slug is not null handles
-- both cases cleanly.
CREATE UNIQUE INDEX IF NOT EXISTS idx_blueprints_share_slug_unique
  ON blueprints(share_slug)
  WHERE share_slug IS NOT NULL;

-- ── Fast lookup by slug ──────────────────────────────────
-- The unique index above already covers exact-match lookups, so no
-- additional plain index is required. Comment intentionally left
-- as documentation for future readers.

-- ── Invariant guard (paranoia) ───────────────────────────
-- If is_public is true, share_slug MUST be set. Enforced at the DB
-- layer so an app-side bug that flips is_public without setting the
-- slug can't leak a null-slug row into the public fetch path.
ALTER TABLE blueprints DROP CONSTRAINT IF EXISTS chk_public_needs_slug;
ALTER TABLE blueprints
  ADD CONSTRAINT chk_public_needs_slug
  CHECK (is_public = false OR share_slug IS NOT NULL);

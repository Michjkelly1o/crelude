-- ═════════════════════════════════════════════════════════
-- Article feedback migration — audit 2026-07 (Help Center v2, Phase 8)
-- ═════════════════════════════════════════════════════════
-- Records "Was this article helpful?" thumbs-up/down votes on Help
-- Center articles. One row per submission. Fully anonymous by default
-- (user_id nullable) — a signed-out reader can still submit feedback
-- and we log their vote.
--
-- The public /help/[slug] page mounts a WasThisHelpful component that
-- POSTs to /api/help/feedback → inserts a row here.
--
-- The `article_slug` is a TEXT foreign-key-lite reference to the
-- Payload help-articles slug. We don't FK it (Payload owns that
-- schema, and articles can be renamed) — instead we tolerate orphaned
-- feedback rows if an article is deleted. Aggregations should JOIN
-- by slug + tolerate misses.
--
-- To apply: paste this whole file into the Supabase SQL Editor and
-- run it, or use the Supabase CLI: `supabase db push`.
-- Idempotent — safe to re-run.

CREATE TABLE IF NOT EXISTS article_feedback (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  article_slug TEXT NOT NULL,
  helpful      BOOLEAN NOT NULL,
  -- Clerk user id when signed in; NULL for anonymous feedback.
  -- Anonymous feedback is intentional — the primary use case for
  -- feedback is signal for us, not identifying who submitted.
  user_id      TEXT,
  -- Reserved for a future "why not?" text field on thumbs-down.
  -- Current UI doesn't collect text; the column is here so we don't
  -- have to migrate again when we add it.
  comment      TEXT,
  -- Best-effort deduplication key: we set this in the API route to a
  -- SHA-256 of (article_slug || client_ip || user_agent) so the same
  -- session can't spam-submit. A stale duplicate returns 200 OK
  -- (idempotent) rather than a hard error.
  submission_hash TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Fast per-article aggregation for future analytics dashboards.
CREATE INDEX IF NOT EXISTS idx_article_feedback_slug ON article_feedback(article_slug);

-- Fast dedup lookup for the "already submitted" branch in the API.
CREATE INDEX IF NOT EXISTS idx_article_feedback_dedup
  ON article_feedback(article_slug, submission_hash)
  WHERE submission_hash IS NOT NULL;

-- ── Row-Level Security ────────────────────────────────────
-- Same pattern as blueprints: RLS enabled with NO policies means the
-- anon + authenticated roles are denied by default. The service-role
-- key (used by /api/help/feedback) bypasses RLS. Defense in depth
-- against a leaked anon key.
ALTER TABLE article_feedback ENABLE ROW LEVEL SECURITY;

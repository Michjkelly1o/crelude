import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 11 · AI Lead Enrichment & Scraping Pipeline ──────────────────────────
//
// Round 3 batch (Templates 11-15) — see docs/Templates-Implementation-Plan-2026-06.md
// § 2-ter for the spec.
//
// Architect's note focus: WHY split Firecrawl (cheap static crawl) +
// Browserbase (headless JS render) instead of one tool — different cost
// curves per page type, WHY QStash queue for fan-out with at-least-once
// retries on flaky targets, WHY structured-extraction with response_format
// JSON schema + Zod refinement (catches hallucinations before persisting),
// WHY per-domain rate limit + robots.txt respect (legal + operational),
// WHY deduplication via composite key (domain + canonical-url + content
// hash) so a redirect chain doesn't double-charge the user.
export const AI_LEAD_ENRICHMENT_SCRAPING: Template = {
  template_id: 'ai-lead-enrichment-scraping',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'AI Lead Enrichment & Scraping Pipeline',
    description:
      'B2B sales teams seed a list of company URLs; the pipeline crawls each site, extracts structured fields with AI, deduplicates, and meters usage for billing.',
    category_tags: ['ai', 'b2b', 'growth', 'data', 'saas'],
    canonical_stack: [
      'next-js',
      'supabase',
      'clerk',
      'firecrawl',
      'browserbase',
      'openai-api',
      'upstash-qstash',
      'stripe',
      'resend',
      'sentry',
    ],
    accent: '#d8e0d0',
    icon: 'Crosshair',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$75/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the target-list editor, run dashboard, per-record viewer, and Stripe metered-billing UI.',
      supabase:
        'Postgres + RLS holds targets, scraping jobs, extracted records, dedup keys, usage log, and rate-limit buckets.',
      clerk:
        'Verifies the operator session and exposes the user id used to scope every record under RLS.',
      firecrawl:
        'Cheap static-page crawler; runs first on every target before paying for headless JS render.',
      browserbase:
        'Headless Chromium fallback for JS-rendered targets the static crawl returns empty on.',
      'openai-api':
        'Runs structured extraction with response_format JSON schema; output is validated by Zod before persist.',
      'upstash-qstash':
        'At-least-once queue for the per-target fan-out; idempotency key dedupes retries on flaky pages.',
      stripe:
        'Stripe Billing meters usage per extracted record; usage_log writes are reported on a cron.',
      resend:
        'Sends run-complete summaries, rate-limit-breach alerts, and dunning emails for failed payments.',
      sentry:
        'Captures Zod-refinement failures, robots.txt blocks, Browserbase session crashes, and webhook errors.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · Firecrawl · Browserbase · OpenAI · Upstash QStash · Stripe · Resend · Sentry

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule reached for Resend the moment Stripe Billing entered the stack: every metered-usage run needs run-complete summaries and dunning notices on a failed charge. Splitting Firecrawl for static crawls and Browserbase for JS-rendered fallback keeps the cost curve linear per target instead of paying the headless tax on every page. QStash carries the per-target fan-out with at-least-once delivery so a flaky page retries without blocking the rest of the run. Structured extraction with a response_format JSON schema plus Zod refinement is the second line of defense against hallucinated fields. Deduplication on a composite key of domain plus canonical URL plus content hash means a redirect chain or a tracking-param query string never double-charges the user.

### In short
Firecrawl-then-Browserbase tiering for cost discipline, QStash for resumable fan-out, Zod-after-JSON-schema for extraction trust.`,
    executive_blueprint_md: `## Executive Blueprint

Operators upload a target list; QStash fans out per-target jobs; Firecrawl tries the static crawl first; Browserbase takes over when the static body is empty; OpenAI extracts structured fields validated by Zod; a composite-key dedup gate prevents double-persist; usage is metered per successful record to Stripe.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Robots.txt bypass risk**: target sites may block scrapers; respect robots.txt and honour Retry-After headers.
- ⚠️ **Headless detection**: some targets block headless Chromium; rotate Browserbase contexts and humanize timings.
- ⚠️ **Extraction hallucination**: GPT may fabricate fields that look plausible; Zod refinement is the firewall.
- ⚠️ **Dedup drift**: tracking params and redirects change URLs without changing content; key on canonical + hash.
- ⚠️ **Metered billing race**: a job that retries after a billing report can double-charge; idempotency key wins.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 3 weeks

### Sprint 1: Foundation + Target Model (Week 1)
#### User Authentication, Clerk
- Wire Clerk middleware to gate \`/app/*\` and \`/api/*\` routes.
- Mirror sign-ups into a Supabase \`users\` row on first request via Clerk webhook.
- Build operator dashboard scaffolding with a quota indicator wired to Stripe usage records.
#### Data Model, Supabase
- Provision \`users\`, \`targets\`, \`scraping_jobs\`, \`extracted_records\`, \`enrichment_results\`, \`dedup_keys\`, \`usage_log\`, \`rate_limit_buckets\`, \`processed_webhooks\` tables.
- RLS policies: operators see only their targets, jobs, and records.
- Build the bulk-paste upload route that splits a CSV of URLs into target rows.

### Sprint 2: Scrape + Extract Pipeline (Week 2)
#### Per-Target Fan-Out, Upstash QStash
- Build \`POST /api/runs\` that enqueues one QStash job per target with idempotency key \`run_id:target_id\`.
- Receivers verify signature, dedupe on processed_webhooks, fetch robots.txt + rate-limit bucket.
- Compute rate-limit verdict per target domain; back off with Retry-After when exceeded.
#### Two-Tier Scraper, Firecrawl + Browserbase
- Tier 1: Firecrawl static crawl; persist raw HTML + extracted body text.
- Tier 2: only if the static body is empty or shows JS gate, escalate to Browserbase headless session.
- Persist scraped pages keyed by canonical URL + sha256 content hash.
#### Structured Extraction, OpenAI + Zod
- Call OpenAI with response_format json_schema (strict: true); pass extraction prompt + page body.
- Validate output with Zod refinement; on failure, retry once with the error echoed back; on second failure, mark the job and surface in dashboard.
- Composite-key dedup: \`(domain, canonical_url, content_hash)\` — UPSERT into dedup_keys; skip insert into extracted_records when row exists.

### Sprint 3: Enrichment + Metered Billing + Polish (Week 3)
#### Enrichment Pass, OpenAI
- For each new extracted_record, run a second GPT pass to tag company size, industry, and revenue band.
- Write to enrichment_results with foreign key to extracted_records.
#### Metered Billing, Stripe
- Write one usage_log row per successfully persisted record with \`stripe_subscription_item_id\`.
- Cron reports unmetered usage_log rows to \`POST /v1/subscription_items/{id}/usage_records\` with idempotency key.
- Mark rows as reported on success; failed reports re-fire on the next cron tick.
#### Delivery + Polish
- Send run-complete summary email via Resend with extracted record counts + dedup hits.
- Send rate-limit-breach alerts when a domain bucket is exhausted.
- Add Sentry tags \`run_id\`, \`target_id\`, \`domain\` to every breadcrumb; capture Zod failures with the offending JSON.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (17)
        { id: 'operator_signin', position: { x: 0, y: 0 }, data: { label: 'Operator Sign-In', subtext: 'Operator authenticates with Clerk and lands on the run dashboard.' }, type: 'input', role: 'primary' },
        { id: 'authenticate', position: { x: 0, y: 0 }, data: { label: 'Authenticate', subtext: 'Clerk verifies the session token; server resolves the operator id used by RLS.' }, type: 'process', role: 'primary' },
        { id: 'upload_target_list', position: { x: 0, y: 0 }, data: { label: 'Upload Target List', subtext: 'Operator pastes a CSV of company URLs; server splits into one targets row per URL.' }, type: 'process', role: 'primary' },
        { id: 'enqueue_jobs', position: { x: 0, y: 0 }, data: { label: 'Enqueue per-Target Jobs', subtext: 'Server publishes one QStash job per target with idempotency key for safe retries.' }, type: 'process', role: 'primary' },
        { id: 'fetch_robots', position: { x: 0, y: 0 }, data: { label: 'Fetch robots.txt', subtext: 'Worker reads robots.txt for the target domain and parses crawl-delay + disallow paths.' }, type: 'process', role: 'primary' },
        { id: 'rate_limit_check', position: { x: 0, y: 0 }, data: { label: 'Under Domain Cap?', subtext: 'Server reads rate_limit_buckets; rejects when domain QPS cap is exhausted.' }, type: 'decision', role: 'primary' },
        { id: 'tier_select', position: { x: 0, y: 0 }, data: { label: 'Static or JS-Rendered?', subtext: 'Heuristic on response shape decides whether Firecrawl is enough or Browserbase is needed.' }, type: 'decision', role: 'primary' },
        { id: 'firecrawl_static', position: { x: 0, y: 0 }, data: { label: 'Firecrawl Static Crawl', subtext: 'Firecrawl pulls HTML + body text for static targets; cheap first attempt.' }, type: 'process', role: 'primary' },
        { id: 'browserbase_js', position: { x: 0, y: 0 }, data: { label: 'Browserbase JS Render', subtext: 'Headless Chromium session renders JS-gated pages; falls back from Firecrawl misses.' }, type: 'process', role: 'primary' },
        { id: 'ai_extract', position: { x: 0, y: 0 }, data: { label: 'AI Structured Extract', subtext: 'OpenAI runs response_format JSON schema extraction on the scraped body text.' }, type: 'process', role: 'primary' },
        { id: 'zod_validate', position: { x: 0, y: 0 }, data: { label: 'Zod Passes?', subtext: 'Server validates the LLM output with Zod refinement; retries once on schema mismatch.' }, type: 'decision', role: 'primary' },
        { id: 'dedupe_check', position: { x: 0, y: 0 }, data: { label: 'Dedup by Composite Key', subtext: 'Server checks dedup_keys on (domain, canonical_url, content_hash) before inserting.' }, type: 'process', role: 'primary' },
        { id: 'persist_record', position: { x: 0, y: 0 }, data: { label: 'Persist Record', subtext: 'New record inserted into extracted_records and linked to the originating job row.' }, type: 'process', role: 'primary' },
        { id: 'enrichment_pass', position: { x: 0, y: 0 }, data: { label: 'Enrichment Pass', subtext: 'Second GPT pass tags company size, industry, and revenue band on the new record.' }, type: 'process', role: 'primary' },
        { id: 'usage_log_meter', position: { x: 0, y: 0 }, data: { label: 'Log Metered Usage', subtext: 'Server writes usage_log row tied to the operator stripe_subscription_item_id.' }, type: 'process', role: 'primary' },
        { id: 'delivery_email', position: { x: 0, y: 0 }, data: { label: 'Run-Complete Email', subtext: 'Resend sends the operator a summary with record count, dedup hits, and failed targets.' }, type: 'process', role: 'primary' },
        { id: 'crm_export', position: { x: 0, y: 0 }, data: { label: 'CRM-Ready Output', subtext: 'Dashboard surfaces the run for review; CSV export carries enriched fields downstream.' }, type: 'output', role: 'primary' },
        // TOOL NODES (10)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_firecrawl', position: { x: 0, y: 0 }, data: { label: 'Firecrawl' }, type: 'default', role: 'tool' },
        { id: 'tool_browserbase', position: { x: 0, y: 0 }, data: { label: 'Browserbase' }, type: 'default', role: 'tool' },
        { id: 'tool_openai', position: { x: 0, y: 0 }, data: { label: 'OpenAI' }, type: 'default', role: 'tool' },
        { id: 'tool_qstash', position: { x: 0, y: 0 }, data: { label: 'Upstash QStash' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
        { id: 'tool_sentry', position: { x: 0, y: 0 }, data: { label: 'Sentry' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES
        { id: 'e_signin_auth', source: 'operator_signin', target: 'authenticate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_upload', source: 'authenticate', target: 'upload_target_list', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_upload_enqueue', source: 'upload_target_list', target: 'enqueue_jobs', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_enqueue_robots', source: 'enqueue_jobs', target: 'fetch_robots', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_robots_rate', source: 'fetch_robots', target: 'rate_limit_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_rate_tier', source: 'rate_limit_check', target: 'tier_select', kind: 'flow', animated: true, label: 'Under cap', dependency_slot: null },
        { id: 'e_tier_static', source: 'tier_select', target: 'firecrawl_static', kind: 'flow', animated: true, label: 'Static', dependency_slot: null },
        { id: 'e_tier_js', source: 'tier_select', target: 'browserbase_js', kind: 'flow', animated: true, label: 'JS-rendered', dependency_slot: null },
        { id: 'e_static_extract', source: 'firecrawl_static', target: 'ai_extract', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_js_extract', source: 'browserbase_js', target: 'ai_extract', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_extract_zod', source: 'ai_extract', target: 'zod_validate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_zod_dedupe', source: 'zod_validate', target: 'dedupe_check', kind: 'flow', animated: true, label: 'Valid', dependency_slot: null },
        { id: 'e_dedupe_persist', source: 'dedupe_check', target: 'persist_record', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_persist_enrich', source: 'persist_record', target: 'enrichment_pass', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_enrich_meter', source: 'enrichment_pass', target: 'usage_log_meter', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_meter_email', source: 'usage_log_meter', target: 'delivery_email', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_email_export', source: 'delivery_email', target: 'crm_export', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_operator_signin_0', source: 'tool_next', target: 'operator_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_operator_signin_1', source: 'tool_supabase', target: 'operator_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_operator_signin_2', source: 'tool_clerk', target: 'operator_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_clerk_authenticate_3', source: 'tool_clerk', target: 'authenticate', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_firecrawl_tier_select_4', source: 'tool_firecrawl', target: 'tier_select', kind: 'dependency', animated: false, label: null, dependency_slot: 'tool' },
        { id: 'd_firecrawl_firecrawl_static_5', source: 'tool_firecrawl', target: 'firecrawl_static', kind: 'dependency', animated: false, label: null, dependency_slot: 'tool' },
        { id: 'd_firecrawl_browserbase_js_6', source: 'tool_firecrawl', target: 'browserbase_js', kind: 'dependency', animated: false, label: null, dependency_slot: 'tool' },
        { id: 'd_browserbase_tier_select_7', source: 'tool_browserbase', target: 'tier_select', kind: 'dependency', animated: false, label: null, dependency_slot: 'tool' },
        { id: 'd_browserbase_browserbase_js_8', source: 'tool_browserbase', target: 'browserbase_js', kind: 'dependency', animated: false, label: null, dependency_slot: 'tool' },
        { id: 'd_openai_ai_extract_9', source: 'tool_openai', target: 'ai_extract', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_openai_enrichment_pass_10', source: 'tool_openai', target: 'enrichment_pass', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_qstash_enqueue_jobs_11', source: 'tool_qstash', target: 'enqueue_jobs', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_stripe_operator_signin_12', source: 'tool_stripe', target: 'operator_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_resend_delivery_email_13', source: 'tool_resend', target: 'delivery_email', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_sentry_operator_signin_14', source: 'tool_sentry', target: 'operator_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors Clerk users so foreign keys + RLS work.
CREATE TABLE IF NOT EXISTS users (
  user_id                    TEXT PRIMARY KEY,
  email                      TEXT NOT NULL,
  full_name                  TEXT,
  stripe_customer_id         TEXT UNIQUE,
  stripe_subscription_item_id TEXT,           -- Stripe metered subscription item for usage reporting
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Operator's seed targets uploaded as a CSV; one row per URL.
CREATE TABLE IF NOT EXISTS targets (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  domain       TEXT NOT NULL,
  url          TEXT NOT NULL,
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_targets_user ON targets(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_targets_domain ON targets(domain);

-- Per-target jobs; one row per QStash run; idempotency key = (run_id, target_id).
CREATE TABLE IF NOT EXISTS scraping_jobs (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id           UUID NOT NULL,
  target_id        UUID NOT NULL REFERENCES targets(id) ON DELETE CASCADE,
  user_id          TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  tier_used        TEXT,                                  -- firecrawl | browserbase | both
  status           TEXT NOT NULL DEFAULT 'queued',        -- queued | scraping | extracting | done | failed | dedup_skipped
  attempt_count    INTEGER NOT NULL DEFAULT 0,
  qstash_message_id TEXT UNIQUE,
  error_summary    TEXT,
  started_at       TIMESTAMPTZ,
  finished_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (run_id, target_id)
);
CREATE INDEX IF NOT EXISTS idx_jobs_run ON scraping_jobs(run_id, status);
CREATE INDEX IF NOT EXISTS idx_jobs_user ON scraping_jobs(user_id, created_at DESC);

-- Dedup keys: composite uniqueness so a redirect or tracking-param URL never double-persists.
CREATE TABLE IF NOT EXISTS dedup_keys (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain          TEXT NOT NULL,
  canonical_url   TEXT NOT NULL,
  content_hash    TEXT NOT NULL,                          -- sha256 of normalized body text
  first_seen_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (domain, canonical_url, content_hash)
);
CREATE INDEX IF NOT EXISTS idx_dedup_domain ON dedup_keys(domain);

-- Extracted records: structured fields produced by AI + Zod validation.
CREATE TABLE IF NOT EXISTS extracted_records (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id           UUID NOT NULL REFERENCES scraping_jobs(id) ON DELETE CASCADE,
  user_id          TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  dedup_key_id     UUID NOT NULL REFERENCES dedup_keys(id) ON DELETE RESTRICT,
  company_name     TEXT,
  primary_email    TEXT,
  hq_location      TEXT,
  raw_payload      JSONB NOT NULL,                        -- full LLM output before schema narrowing
  extracted_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_records_user ON extracted_records(user_id, extracted_at DESC);

-- Enrichment results: second GPT pass tags industry, size, revenue band.
CREATE TABLE IF NOT EXISTS enrichment_results (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  record_id     UUID NOT NULL REFERENCES extracted_records(id) ON DELETE CASCADE,
  industry_tag  TEXT,
  size_band     TEXT,                                     -- 1-10 | 11-50 | 51-200 | 201-1k | 1k-5k | 5k+
  revenue_band  TEXT,                                     -- 0-1M | 1-10M | 10-100M | 100M+
  enriched_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_enrich_record ON enrichment_results(record_id);

-- Usage log: one row per successfully persisted record; reported to Stripe on a cron.
CREATE TABLE IF NOT EXISTS usage_log (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                     TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  record_id                   UUID NOT NULL REFERENCES extracted_records(id) ON DELETE CASCADE,
  units                       INTEGER NOT NULL DEFAULT 1,
  stripe_subscription_item_id TEXT NOT NULL,
  stripe_idempotency_key      TEXT NOT NULL UNIQUE,       -- record_id is the key; safe to re-report
  reported_at                 TIMESTAMPTZ,                -- null until the cron has reported
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_usage_unreported ON usage_log(user_id) WHERE reported_at IS NULL;

-- Rate limit buckets: per-domain QPS token-bucket counters; updated by every worker before fetching.
CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  domain        TEXT PRIMARY KEY,
  tokens        INTEGER NOT NULL,
  capacity      INTEGER NOT NULL DEFAULT 10,
  refill_rate   INTEGER NOT NULL DEFAULT 1,               -- tokens per second
  last_refill_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  stripe_event_id TEXT PRIMARY KEY,
  processed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: operators see only their data.
ALTER TABLE targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE scraping_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE extracted_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE enrichment_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_log ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id                     String              @id
  email                       String
  full_name                   String?
  stripe_customer_id          String?             @unique
  stripe_subscription_item_id String?
  created_at                  DateTime            @default(now())
  targets                     Target[]
  scraping_jobs               ScrapingJob[]
  extracted_records           ExtractedRecord[]
  usage_log                   UsageLog[]

  @@map("users")
}

model Target {
  id            String        @id @default(uuid())
  user_id       String
  domain        String
  url           String
  notes         String?
  created_at    DateTime      @default(now())
  user          User          @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  scraping_jobs ScrapingJob[]

  @@index([user_id, created_at(sort: Desc)])
  @@index([domain])
  @@map("targets")
}

model ScrapingJob {
  id                String            @id @default(uuid())
  run_id            String
  target_id         String
  user_id           String
  tier_used         String?
  status            String            @default("queued")
  attempt_count     Int               @default(0)
  qstash_message_id String?           @unique
  error_summary     String?
  started_at        DateTime?
  finished_at       DateTime?
  created_at        DateTime          @default(now())
  target            Target            @relation(fields: [target_id], references: [id], onDelete: Cascade)
  user              User              @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  extracted_records ExtractedRecord[]

  @@unique([run_id, target_id])
  @@index([run_id, status])
  @@index([user_id, created_at(sort: Desc)])
  @@map("scraping_jobs")
}

model DedupKey {
  id                String            @id @default(uuid())
  domain            String
  canonical_url     String
  content_hash      String
  first_seen_at     DateTime          @default(now())
  extracted_records ExtractedRecord[]

  @@unique([domain, canonical_url, content_hash])
  @@index([domain])
  @@map("dedup_keys")
}

model ExtractedRecord {
  id                  String              @id @default(uuid())
  job_id              String
  user_id             String
  dedup_key_id        String
  company_name        String?
  primary_email       String?
  hq_location         String?
  raw_payload         Json
  extracted_at        DateTime            @default(now())
  job                 ScrapingJob         @relation(fields: [job_id], references: [id], onDelete: Cascade)
  user                User                @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  dedup_key           DedupKey            @relation(fields: [dedup_key_id], references: [id])
  enrichment_results  EnrichmentResult[]
  usage_log           UsageLog[]

  @@index([user_id, extracted_at(sort: Desc)])
  @@map("extracted_records")
}

model EnrichmentResult {
  id           String          @id @default(uuid())
  record_id    String
  industry_tag String?
  size_band    String?
  revenue_band String?
  enriched_at  DateTime        @default(now())
  record       ExtractedRecord @relation(fields: [record_id], references: [id], onDelete: Cascade)

  @@index([record_id])
  @@map("enrichment_results")
}

model UsageLog {
  id                          String          @id @default(uuid())
  user_id                     String
  record_id                   String
  units                       Int             @default(1)
  stripe_subscription_item_id String
  stripe_idempotency_key      String          @unique
  reported_at                 DateTime?
  created_at                  DateTime        @default(now())
  user                        User            @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  record                      ExtractedRecord @relation(fields: [record_id], references: [id], onDelete: Cascade)

  @@map("usage_log")
}

model RateLimitBucket {
  domain         String   @id
  tokens         Int
  capacity       Int      @default(10)
  refill_rate    Int      @default(1)
  last_refill_at DateTime @default(now())

  @@map("rate_limit_buckets")
}

model ProcessedWebhook {
  stripe_event_id String   @id
  processed_at    DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
  },
};

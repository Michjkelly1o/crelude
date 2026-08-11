import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 20 · AI Code Review Service via GitHub Webhooks ─────────────────────
//
// Round 4 batch (Templates 16-20) — see docs/Templates-Implementation-Plan-2026-06.md
// § 2-quater for the spec.
//
// Architect's note focus: WHY a GitHub App over an OAuth App (App = per-
// installation token + repo-scoped permissions + webhook signature; OAuth
// = per-user token, breaks the moment the user leaves the org), WHY
// Trigger.dev for the review job (each review is 30-90s of OpenAI
// streaming; running inside the webhook route would burn a serverless
// function per PR + risk timeout; Trigger.dev's idempotency key =
// (installation_id, repo, pr_number, head_sha)), WHY per-repo config DSL
// stored in Postgres + an in-repo .review-config.yml override (in-repo
// wins so config rides with the codebase), WHY AI comment formatting
// with line-level anchoring via GitHub's position field on diff (NOT
// line number — diffs reshuffle), WHY metered billing per
// (installation_id, pr_number, head_sha) tuple (re-pushes are NOT
// re-billed unless 24h apart).
//
// `custom:GitHub` is included as a bare-string custom tool — same pattern
// Template 3 uses for Liveblocks. GitHub is the integration target, not
// a SaaS tool the user can swap out.
export const AI_CODE_REVIEW_GITHUB_SERVICE: Template = {
  template_id: 'ai-code-review-github-service',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'AI Code Review Service via GitHub Webhooks',
    description:
      'Customers install a GitHub App on their repos; every PR triggers an AI review with inline comments + a summary; billing is metered per PR reviewed.',
    category_tags: ['ai', 'developer-tools', 'b2b', 'saas', 'client-tool'],
    canonical_stack: [
      'next-js',
      'supabase',
      'clerk',
      'openai-api',
      'trigger-dev',
      'stripe',
      'resend',
      'sentry',
      'posthog',
      'GitHub',
    ],
    accent: '#d8d0e0',
    icon: 'GitPullRequest',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$80/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the dashboard, GitHub App install + repo-selection UI, webhook receiver, and billing page.',
      supabase:
        'Postgres + RLS holds installations, repositories, per-repo config, pull requests, reviews, comments, usage log.',
      clerk:
        'Verifies the customer identity for the dashboard; GitHub App installation creates the installation row.',
      'openai-api':
        'Runs the code-review pass with structured output for line-level comments + the summary.',
      'trigger-dev':
        'Background job queue for the review run; idempotency on (installation, pr, sha) prevents double-review.',
      stripe:
        'Stripe Billing meters per-PR usage; the cron reports usage records with idempotency key per tuple.',
      resend:
        'Sends review-complete summaries, failed-review notices, and dunning emails on failed charges.',
      sentry:
        'Captures GitHub webhook signature failures, Trigger.dev job errors, and Zod validation failures.',
      posthog:
        'Tracks customer activation: install → first PR reviewed → tenth PR; identifies drop-off in the funnel.',
      GitHub:
        'Integration target — the GitHub App provides per-installation tokens, webhook signature, and PR diff access.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · OpenAI · Trigger.dev · Stripe · Resend · Sentry · PostHog · GitHub

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule reached for Resend the moment Stripe Billing entered the stack: review-complete summaries, failed-review notices, and dunning emails all need transactional delivery. A GitHub App over an OAuth App is the right shape because the App provides per-installation tokens + repo-scoped permissions + webhook signature; an OAuth App carries per-user tokens that break the moment the user leaves the org. Trigger.dev runs the review job in the background because each review is 30-90 seconds of streamed OpenAI output and running inside the webhook route would burn a serverless function per PR + risk a timeout; the idempotency key (installation_id, repo, pr_number, head_sha) blocks the duplicate review when GitHub retries the webhook. Per-repo configuration is a DSL stored in Postgres + an in-repo .review-config.yml override; the in-repo file wins so config rides with the codebase across forks and renames. AI comments anchor on GitHub's diff position field (NOT line number) because diffs reshuffle on rebase and a number-anchored comment lands on the wrong file three days later. Metered billing keys on the (installation, pr, sha) tuple so a force-push within 24 hours does not double-bill.

### In short
GitHub App for repo-scoped install, Trigger.dev for background review, diff-position for stable anchoring, per-tuple metered billing.`,
    executive_blueprint_md: `## Executive Blueprint

A customer installs the GitHub App; selects repos; GitHub fires pull_request webhooks on open + synchronize; the receiver dedupes on (installation, repo, pr, sha), enqueues a Trigger.dev job; the job pulls the PR diff via the GitHub API, calls OpenAI with structured output for line-level comments; posts inline comments + a summary via the GitHub Checks API; writes a usage_log row; metered billing reports usage to Stripe daily.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **GitHub rate limits**: high-volume orgs hit secondary limits; respect Retry-After and back off.
- ⚠️ **Webhook ordering**: opened + synchronize can land out-of-order; key everything on head_sha.
- ⚠️ **Token expiry mid-job**: installation tokens are short-lived; mint inside Trigger.dev step.
- ⚠️ **Force-push fairness**: a force-push within 24h SHOULD reuse the prior review; the tuple key blocks rebill.
- ⚠️ **Config drift**: in-repo .review-config.yml takes priority but the DB UI lies; surface a "merged config" preview.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 3 weeks

### Sprint 1: Foundation + GitHub App Setup (Week 1)
#### Customer Authentication, Clerk
- Wire Clerk middleware to gate \`/app/*\` and \`/api/dashboard/*\`; webhook routes stay public + signature-verified.
- Mirror sign-ups into Supabase \`users\`; the user owns one or more installations.
- Build the dashboard scaffold: installations list, recent PRs, billing page.
#### GitHub App, GitHub
- Create the GitHub App in the dashboard with permissions: Pull requests (read/write), Checks (write), Contents (read).
- Subscribe to webhook events: pull_request, installation, installation_repositories.
- Implement \`/api/github/setup-callback\` to receive the install + persist installations + repositories rows.
#### Data Model, Supabase
- Provision \`users\`, \`installations\`, \`repositories\`, \`repo_config\`, \`pull_requests\`, \`reviews\`, \`review_comments\`, \`usage_log\`, \`processed_webhooks\` tables.
- RLS: customers see only their installation data; admins (us) see everything.

### Sprint 2: Webhook + Trigger.dev Review Job (Week 2)
#### Webhook Receiver, Next.js
- \`/api/github/webhook\` verifies the X-Hub-Signature-256 header against the App webhook secret.
- Dedupe on processed_webhooks by GitHub delivery id.
- On \`pull_request\` events (\`opened\` | \`synchronize\` | \`reopened\`): enqueue a Trigger.dev job with key \`(installation_id, repo_id, pr_number, head_sha)\`.
#### Trigger.dev Review Job
- Step 1: mint a fresh installation token (short-lived).
- Step 2: fetch the PR diff via the GitHub API.
- Step 3: load merged config (DB + in-repo .review-config.yml; in-repo wins).
- Step 4: call OpenAI with response_format json_schema (strict: true): \`{ summary, line_comments: [{ path, position, body }] }\`.
- Step 5: post inline comments + a summary via the Checks API; persist the reviews + review_comments rows.

### Sprint 3: Config DSL + Metered Billing + Polish (Week 3)
#### Per-Repo Config
- Build the per-repo config UI: severity threshold, language pin, ignore globs, focus modes.
- Show a "merged config" preview that diffs the DB defaults vs the in-repo file.
- Cache the merged config per (repo_id, head_sha) for 1 hour.
#### Metered Billing, Stripe
- Write a usage_log row per successful review with idempotency_key = \`(installation_id, pr_number, head_sha)\`.
- Cron reports unmetered usage_log rows to Stripe Subscription Item usage records.
- Force-push within 24h reuses the prior review; tuple-keyed idempotency blocks re-bill.
#### Polish
- Resend sends review-complete summary on first PR; weekly digests after.
- Sentry tags \`installation_id\`, \`repo_id\`, \`pr_number\`, \`head_sha\` on every breadcrumb.
- PostHog tracks the install → first review → tenth review funnel.
- End-to-end test: install on a test org, open a PR with 5 files, review completes in <60s, comments anchored correctly, usage logged.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (18)
        { id: 'customer_signin', position: { x: 0, y: 0 }, data: { label: 'Customer Sign-In', subtext: 'Customer authenticates with Clerk and opens the dashboard.' }, type: 'input', role: 'primary' },
        { id: 'authenticate', position: { x: 0, y: 0 }, data: { label: 'Authenticate', subtext: 'Clerk verifies the session; server resolves the customer id for RLS.' }, type: 'process', role: 'primary' },
        { id: 'install_app', position: { x: 0, y: 0 }, data: { label: 'Install GitHub App', subtext: 'Customer installs the GitHub App on their org; selects repos; redirected back to dashboard.' }, type: 'process', role: 'primary' },
        { id: 'persist_install', position: { x: 0, y: 0 }, data: { label: 'Persist Installation', subtext: 'Server writes installations + repositories rows from the setup callback payload.' }, type: 'process', role: 'primary' },
        { id: 'configure_repo', position: { x: 0, y: 0 }, data: { label: 'Configure Repo', subtext: 'Customer sets per-repo severity, language pin, focus modes via the config DSL editor.' }, type: 'process', role: 'primary' },
        { id: 'pr_webhook', position: { x: 0, y: 0 }, data: { label: 'PR Webhook', subtext: 'GitHub fires pull_request opened or synchronize; receiver verifies signature.' }, type: 'process', role: 'primary' },
        { id: 'dedupe_delivery', position: { x: 0, y: 0 }, data: { label: 'Dedupe Delivery', subtext: 'Server checks processed_webhooks by GitHub X-GitHub-Delivery id; aborts if seen.' }, type: 'process', role: 'primary' },
        { id: 'enqueue_review', position: { x: 0, y: 0 }, data: { label: 'Enqueue Review Job', subtext: 'Trigger.dev job enqueued with key (installation, repo, pr, head_sha) for idempotency.' }, type: 'process', role: 'primary' },
        { id: 'mint_token', position: { x: 0, y: 0 }, data: { label: 'Mint Install Token', subtext: 'Job mints a short-lived installation token from the App private key.' }, type: 'process', role: 'primary' },
        { id: 'fetch_diff', position: { x: 0, y: 0 }, data: { label: 'Fetch PR Diff', subtext: 'Job fetches the PR diff + changed file list via the GitHub API.' }, type: 'process', role: 'primary' },
        { id: 'merge_config', position: { x: 0, y: 0 }, data: { label: 'Merge Config', subtext: 'Job merges DB config + in-repo .review-config.yml; in-repo wins on conflicts.' }, type: 'process', role: 'primary' },
        { id: 'ai_review', position: { x: 0, y: 0 }, data: { label: 'AI Review', subtext: 'Job calls OpenAI with structured output for line comments + summary; Zod validates.' }, type: 'process', role: 'primary' },
        { id: 'post_comments', position: { x: 0, y: 0 }, data: { label: 'Post Inline Comments', subtext: 'Job posts inline comments anchored on diff position + a summary via the Checks API.' }, type: 'process', role: 'primary' },
        { id: 'persist_review', position: { x: 0, y: 0 }, data: { label: 'Persist Review', subtext: 'Server writes reviews + review_comments rows with model + cost + token counts.' }, type: 'process', role: 'primary' },
        { id: 'log_usage', position: { x: 0, y: 0 }, data: { label: 'Log Metered Usage', subtext: 'Server writes usage_log row keyed on (installation, pr, sha) for billing reconciliation.' }, type: 'process', role: 'primary' },
        { id: 'rebill_check', position: { x: 0, y: 0 }, data: { label: 'Re-Bill Window?', subtext: 'Server checks if the same tuple was billed within 24h; force-push reuses prior bill.' }, type: 'decision', role: 'primary' },
        { id: 'stripe_report', position: { x: 0, y: 0 }, data: { label: 'Stripe Usage Report', subtext: 'Cron reports unmetered usage_log rows to Stripe Subscription Item usage records.' }, type: 'process', role: 'primary' },
        { id: 'review_delivered', position: { x: 0, y: 0 }, data: { label: 'Review Delivered', subtext: 'Customer sees the review on the PR; dashboard shows the recent reviews list.' }, type: 'output', role: 'primary' },
        // TOOL NODES (10)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_openai', position: { x: 0, y: 0 }, data: { label: 'OpenAI' }, type: 'default', role: 'tool' },
        { id: 'tool_trigger', position: { x: 0, y: 0 }, data: { label: 'Trigger.dev' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
        { id: 'tool_sentry', position: { x: 0, y: 0 }, data: { label: 'Sentry' }, type: 'default', role: 'tool' },
        { id: 'tool_posthog', position: { x: 0, y: 0 }, data: { label: 'PostHog' }, type: 'default', role: 'tool' },
        { id: 'tool_github', position: { x: 0, y: 0 }, data: { label: 'GitHub' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES
        { id: 'e_signin_auth', source: 'customer_signin', target: 'authenticate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_install', source: 'authenticate', target: 'install_app', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_install_persist', source: 'install_app', target: 'persist_install', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_persist_config', source: 'persist_install', target: 'configure_repo', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_config_webhook', source: 'configure_repo', target: 'pr_webhook', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_webhook_dedupe', source: 'pr_webhook', target: 'dedupe_delivery', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_dedupe_enqueue', source: 'dedupe_delivery', target: 'enqueue_review', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_enqueue_token', source: 'enqueue_review', target: 'mint_token', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_token_diff', source: 'mint_token', target: 'fetch_diff', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_diff_merge', source: 'fetch_diff', target: 'merge_config', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_merge_review', source: 'merge_config', target: 'ai_review', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_review_post', source: 'ai_review', target: 'post_comments', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_post_persist', source: 'post_comments', target: 'persist_review', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_persist_usage', source: 'persist_review', target: 'log_usage', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_usage_rebill', source: 'log_usage', target: 'rebill_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_rebill_report', source: 'rebill_check', target: 'stripe_report', kind: 'flow', animated: true, label: 'New tuple', dependency_slot: null },
        { id: 'e_report_delivered', source: 'stripe_report', target: 'review_delivered', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_customer_signin_0', source: 'tool_next', target: 'customer_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_customer_signin_1', source: 'tool_supabase', target: 'customer_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_customer_signin_2', source: 'tool_clerk', target: 'customer_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_clerk_authenticate_3', source: 'tool_clerk', target: 'authenticate', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_openai_ai_review_4', source: 'tool_openai', target: 'ai_review', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_trigger_enqueue_review_5', source: 'tool_trigger', target: 'enqueue_review', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_stripe_stripe_report_6', source: 'tool_stripe', target: 'stripe_report', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_resend_customer_signin_7', source: 'tool_resend', target: 'customer_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_sentry_customer_signin_8', source: 'tool_sentry', target: 'customer_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_posthog_customer_signin_9', source: 'tool_posthog', target: 'customer_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_github_install_app_10', source: 'tool_github', target: 'install_app', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_github_pr_webhook_11', source: 'tool_github', target: 'pr_webhook', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_github_dedupe_delivery_12', source: 'tool_github', target: 'dedupe_delivery', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_github_fetch_diff_13', source: 'tool_github', target: 'fetch_diff', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors Clerk users so foreign keys + RLS work.
CREATE TABLE IF NOT EXISTS users (
  user_id            TEXT PRIMARY KEY,
  email              TEXT NOT NULL,
  full_name          TEXT,
  stripe_customer_id TEXT UNIQUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- GitHub App installations: one row per (user, org or user namespace).
CREATE TABLE IF NOT EXISTS installations (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                     TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  github_installation_id      BIGINT NOT NULL UNIQUE,
  account_login               TEXT NOT NULL,                 -- org or username
  account_type                TEXT NOT NULL,                 -- User | Organization
  webhook_secret              TEXT NOT NULL,                 -- per-install secret
  stripe_subscription_item_id TEXT,
  installed_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  uninstalled_at              TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_installations_user ON installations(user_id);

-- Repositories: one row per repo selected during install.
CREATE TABLE IF NOT EXISTS repositories (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  installation_id       UUID NOT NULL REFERENCES installations(id) ON DELETE CASCADE,
  github_repo_id        BIGINT NOT NULL UNIQUE,
  full_name             TEXT NOT NULL,                       -- org/repo
  default_branch        TEXT NOT NULL DEFAULT 'main',
  added_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_repos_install ON repositories(installation_id);

-- Per-repo config (DSL stored as JSON); in-repo .review-config.yml overrides at job time.
CREATE TABLE IF NOT EXISTS repo_config (
  repo_id           UUID PRIMARY KEY REFERENCES repositories(id) ON DELETE CASCADE,
  severity_floor    TEXT NOT NULL DEFAULT 'medium',          -- low | medium | high
  language_pin      TEXT,
  ignore_globs      TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  focus_modes       JSONB NOT NULL DEFAULT '{}'::jsonb,      -- { "security": true, "performance": false, ... }
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Pull requests: one row per PR seen via webhook.
CREATE TABLE IF NOT EXISTS pull_requests (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  repo_id             UUID NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  github_pr_number    INTEGER NOT NULL,
  github_pr_node_id   TEXT NOT NULL UNIQUE,
  head_sha            TEXT NOT NULL,
  title               TEXT NOT NULL,
  author_login        TEXT NOT NULL,
  state               TEXT NOT NULL,                         -- open | closed | merged
  opened_at           TIMESTAMPTZ NOT NULL,
  first_seen_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (repo_id, github_pr_number)
);
CREATE INDEX IF NOT EXISTS idx_prs_repo ON pull_requests(repo_id, first_seen_at DESC);

-- Reviews: one row per (pr, head_sha); the unique tuple keys metered billing.
CREATE TABLE IF NOT EXISTS reviews (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pull_request_id          UUID NOT NULL REFERENCES pull_requests(id) ON DELETE CASCADE,
  head_sha                 TEXT NOT NULL,
  model_used               TEXT NOT NULL,
  tokens_in                INTEGER NOT NULL,
  tokens_out               INTEGER NOT NULL,
  cost_cents               NUMERIC(12, 4) NOT NULL,
  summary_md               TEXT NOT NULL,
  comments_count           INTEGER NOT NULL DEFAULT 0,
  trigger_run_id           TEXT UNIQUE,
  reviewed_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (pull_request_id, head_sha)
);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewed ON reviews(reviewed_at DESC);

-- Review comments: line-anchored via diff position.
CREATE TABLE IF NOT EXISTS review_comments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id       UUID NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  file_path       TEXT NOT NULL,
  diff_position   INTEGER NOT NULL,                          -- GitHub position field, not line number
  severity        TEXT NOT NULL,
  body            TEXT NOT NULL,
  github_comment_id BIGINT
);
CREATE INDEX IF NOT EXISTS idx_comments_review ON review_comments(review_id);

-- Metered usage log: keyed on the (installation, pr, sha) tuple to block re-bill on force-push.
CREATE TABLE IF NOT EXISTS usage_log (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  installation_id             UUID NOT NULL REFERENCES installations(id) ON DELETE CASCADE,
  pull_request_id             UUID NOT NULL REFERENCES pull_requests(id) ON DELETE CASCADE,
  head_sha                    TEXT NOT NULL,
  units                       INTEGER NOT NULL DEFAULT 1,
  stripe_subscription_item_id TEXT NOT NULL,
  stripe_idempotency_key      TEXT NOT NULL UNIQUE,         -- "${'${installation}_${pr}_${sha}'}"
  reported_at                 TIMESTAMPTZ,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (installation_id, pull_request_id, head_sha)
);
CREATE INDEX IF NOT EXISTS idx_usage_unreported ON usage_log(installation_id) WHERE reported_at IS NULL;

-- Webhook idempotency: GitHub delivery id + Stripe event id share this table.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  event_id        TEXT PRIMARY KEY,
  source          TEXT NOT NULL,                              -- github | stripe
  processed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: customers see only their installation data.
ALTER TABLE installations ENABLE ROW LEVEL SECURITY;
ALTER TABLE repositories ENABLE ROW LEVEL SECURITY;
ALTER TABLE repo_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE pull_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE review_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_log ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id            String         @id
  email              String
  full_name          String?
  stripe_customer_id String?        @unique
  created_at         DateTime       @default(now())
  installations      Installation[]

  @@map("users")
}

model Installation {
  id                          String         @id @default(uuid())
  user_id                     String
  github_installation_id      BigInt         @unique
  account_login               String
  account_type                String
  webhook_secret              String
  stripe_subscription_item_id String?
  installed_at                DateTime       @default(now())
  uninstalled_at              DateTime?
  user                        User           @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  repositories                Repository[]
  usage_log                   UsageLog[]

  @@index([user_id])
  @@map("installations")
}

model Repository {
  id                String        @id @default(uuid())
  installation_id   String
  github_repo_id    BigInt        @unique
  full_name         String
  default_branch    String        @default("main")
  added_at          DateTime      @default(now())
  installation      Installation  @relation(fields: [installation_id], references: [id], onDelete: Cascade)
  repo_config       RepoConfig?
  pull_requests     PullRequest[]

  @@index([installation_id])
  @@map("repositories")
}

model RepoConfig {
  repo_id        String     @id
  severity_floor String     @default("medium")
  language_pin   String?
  ignore_globs   String[]
  focus_modes    Json       @default("{}")
  updated_at     DateTime   @default(now())
  repository     Repository @relation(fields: [repo_id], references: [id], onDelete: Cascade)

  @@map("repo_config")
}

model PullRequest {
  id                String     @id @default(uuid())
  repo_id           String
  github_pr_number  Int
  github_pr_node_id String     @unique
  head_sha          String
  title             String
  author_login      String
  state             String
  opened_at         DateTime
  first_seen_at     DateTime   @default(now())
  repository        Repository @relation(fields: [repo_id], references: [id], onDelete: Cascade)
  reviews           Review[]
  usage_log         UsageLog[]

  @@unique([repo_id, github_pr_number])
  @@index([repo_id, first_seen_at(sort: Desc)])
  @@map("pull_requests")
}

model Review {
  id              String          @id @default(uuid())
  pull_request_id String
  head_sha        String
  model_used      String
  tokens_in       Int
  tokens_out      Int
  cost_cents      Decimal         @db.Decimal(12, 4)
  summary_md      String
  comments_count  Int             @default(0)
  trigger_run_id  String?         @unique
  reviewed_at     DateTime        @default(now())
  pull_request    PullRequest     @relation(fields: [pull_request_id], references: [id], onDelete: Cascade)
  comments        ReviewComment[]

  @@unique([pull_request_id, head_sha])
  @@index([reviewed_at(sort: Desc)])
  @@map("reviews")
}

model ReviewComment {
  id                String  @id @default(uuid())
  review_id         String
  file_path         String
  diff_position     Int
  severity          String
  body              String
  github_comment_id BigInt?
  review            Review  @relation(fields: [review_id], references: [id], onDelete: Cascade)

  @@index([review_id])
  @@map("review_comments")
}

model UsageLog {
  id                          String       @id @default(uuid())
  installation_id             String
  pull_request_id             String
  head_sha                    String
  units                       Int          @default(1)
  stripe_subscription_item_id String
  stripe_idempotency_key      String       @unique
  reported_at                 DateTime?
  created_at                  DateTime     @default(now())
  installation                Installation @relation(fields: [installation_id], references: [id], onDelete: Cascade)
  pull_request                PullRequest  @relation(fields: [pull_request_id], references: [id], onDelete: Cascade)

  @@unique([installation_id, pull_request_id, head_sha])
  @@map("usage_log")
}

model ProcessedWebhook {
  event_id     String   @id
  source       String
  processed_at DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
  },
};

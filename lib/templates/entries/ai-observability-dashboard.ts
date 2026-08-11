import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 15 · AI Observability Dashboard for LLM Apps ────────────────────────
//
// Round 3 batch (Templates 11-15) — see docs/Templates-Implementation-Plan-2026-06.md
// § 2-ter for the spec.
//
// Architect's note focus: WHY Supabase Postgres + materialized views over a
// separate time-series DB at MVP (writes happen at LLM-call rate, not click
// rate; pg_partman partitioning + a 7-day rollup view handles percentile
// queries fine), WHY PostHog ON TOP of LLM event capture (separate concerns:
// PostHog = user-action analytics; our pipeline = LLM-call telemetry), WHY
// cost attribution per tenant via tenant_id on every event + the OpenAI
// usage field, WHY quality score backfilled via async eval runs (LLM judges
// LLM, async, separate cost line), WHY AI-summarized anomalies (the dogfood:
// our own OpenAI call summarizes the past hour's outliers for the user).
export const AI_OBSERVABILITY_DASHBOARD: Template = {
  template_id: 'ai-observability-dashboard',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'AI Observability Dashboard for LLM Apps',
    description:
      'Teams building AI products ingest LLM events via SDK; the dashboard aggregates latency percentiles, cost per tenant, and quality from evals, then summarizes anomalies with AI.',
    category_tags: ['ai', 'observability', 'saas', 'b2b', 'developer-tools'],
    canonical_stack: [
      'next-js',
      'supabase',
      'clerk',
      'openai-api',
      'posthog',
      'stripe',
      'resend',
      'sentry',
    ],
    accent: '#d0e0d8',
    icon: 'Activity',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$70/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the dashboard UI, ingest SDK endpoint, eval-config editor, and alert-rule builder.',
      supabase:
        'Postgres + RLS holds projects, llm_events (partitioned daily), traces, evaluations, anomalies, alerts, and the usage log.',
      clerk:
        'Verifies team-member identity; each team is the tenant scoping every event row under RLS.',
      'openai-api':
        'Powers the AI-summarized anomaly report (LLM-on-LLM) and the eval judge runs.',
      posthog:
        'Captures user-action analytics for the dashboard itself (separate from the LLM telemetry pipeline).',
      stripe:
        'Stripe Billing meters ingest volume per tenant; usage records report via a cron.',
      resend:
        'Sends anomaly alert emails, weekly reports, and dunning notices on failed charges.',
      sentry:
        'Captures ingest schema failures, eval judge errors, and webhook signature failures.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · OpenAI · PostHog · Stripe · Resend · Sentry

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule reached for Resend the moment Stripe Billing entered the stack: anomaly alerts, weekly reports, and dunning notices all need transactional delivery. Supabase Postgres + materialized views beats a separate time-series database at MVP scale because writes happen at LLM-call rate (not click rate) and pg_partman partitioning plus a 7-day rollup view handles percentile queries without operational overhead. PostHog sits on top of the LLM event capture (NOT in place of it) because the two concerns are different: PostHog tracks user action events on the dashboard itself, our pipeline tracks LLM-call telemetry from the customer's app. Cost attribution per tenant via tenant_id on every event row plus the OpenAI usage field eliminates spreadsheet rituals. Quality scores backfill via async eval runs (LLM judges LLM) on a separate cost line. The anomaly report is dogfood: our own OpenAI call summarizes the past hour's outliers for the user, demonstrating the product on the product.

### In short
Postgres with materialized rollups for time series, PostHog on top for user analytics, dogfood AI for anomaly summaries.`,
    executive_blueprint_md: `## Executive Blueprint

Customer apps emit LLM events via SDK; ingest writes into a partitioned llm_events table; materialized rollups serve percentile latency + per-tenant cost; async eval runs backfill quality scores; an AI-summarized anomaly report fires when outliers cross threshold; teams open the dashboard to drill from anomaly → trace → individual event payload.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Ingest schema drift**: SDK ships old fields; reject unknown columns at ingest with a clear error.
- ⚠️ **Rollup lag**: refresh cadence trades freshness for cost; document the SLA on the dashboard.
- ⚠️ **Cost attribution gaps**: OpenAI usage field is occasionally null; do not double-charge from approximations.
- ⚠️ **Eval-judge drift**: the judge model upgrades shift scores; pin a version + log the model name with every run.
- ⚠️ **Alert fatigue**: noisy thresholds train users to ignore; ship sensible defaults + per-team mute.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 3 weeks

### Sprint 1: Ingest + Partitioning (Week 1)
#### Authentication, Clerk
- Wire Clerk middleware to gate \`/app/*\` and the \`/api/projects/*\` write routes.
- Mirror sign-ups into Supabase \`users\`; users belong to a single project (team) for MVP.
- Build the project creation flow + the per-project ingest key for the SDK.
#### Data Model, Supabase + pg_partman
- Provision \`users\`, \`projects\`, \`llm_events\` (partitioned by day), \`traces\`, \`evaluations\`, \`anomalies\`, \`alerts\`, \`usage_log\`, \`processed_webhooks\` tables.
- RLS keyed on tenant_id (project id); the ingest key resolves to a tenant_id server-side.
- Set up pg_partman with a 90-day retention policy + daily new-partition creation.
#### Ingest SDK + Route
- Build the \`POST /api/ingest\` route: validate against Zod schema; reject unknown fields; insert into the current day's partition.
- Publish an npm package \`@your-app/sdk\` with a single \`logLLMCall({ tenantApiKey, model, latencyMs, inputTokens, outputTokens, costCents, traceId, parentId })\`.

### Sprint 2: Aggregation + Dashboard (Week 2)
#### Materialized Rollups
- Create materialized views \`mv_latency_p50_p95_p99\` and \`mv_cost_per_tenant_daily\`; refresh every 5 minutes via a cron.
- Build the dashboard timeseries panels reading the materialized views; sparkline + percentile callouts.
- Drill-down: clicking a latency spike opens the trace view; trace view shows the full parent-child event chain.
#### Quality Eval
- Eval-config editor lets the team write a prompt that grades the LLM output (1-5).
- A cron picks 100 random events per hour and runs the judge; writes to \`evaluations\` tied to the original event.
- Surface quality trend on the dashboard alongside latency + cost.

### Sprint 3: Anomalies + Alerts + Polish (Week 3)
#### Anomaly Detection
- A cron computes per-tenant rolling z-score on latency and cost over the past 24h.
- Outliers above threshold land in \`anomalies\` with a snapshot of the relevant events.
- The detector emits an OpenAI summarization call: "Here are 12 anomalous events; tell the user what changed in 100 words."
#### Alerts
- Per-project alert rules: latency threshold, error rate threshold, eval-score floor.
- Rule evaluator runs on every materialized refresh; on trip, fires Resend email + writes to \`alerts\`.
- Snooze + acknowledge UI on the dashboard.
#### Metered Billing, Stripe
- Write one usage_log row per N ingested events; cron reports to Stripe Subscription Item usage records.
- Stripe webhook handles dunning on failed charges; Resend sends the warning cadence.
- Add Sentry tags \`tenant_id\`, \`event_id\`, \`trace_id\` to every breadcrumb.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (17)
        { id: 'team_signin', position: { x: 0, y: 0 }, data: { label: 'Team Sign-In', subtext: 'Team member authenticates with Clerk and lands on the dashboard.' }, type: 'input', role: 'primary' },
        { id: 'authenticate', position: { x: 0, y: 0 }, data: { label: 'Authenticate', subtext: 'Clerk verifies the session; server resolves the project id for RLS.' }, type: 'process', role: 'primary' },
        { id: 'create_project', position: { x: 0, y: 0 }, data: { label: 'Create Project', subtext: 'User creates a project; server mints an ingest API key bound to the tenant id.' }, type: 'process', role: 'primary' },
        { id: 'sdk_emit', position: { x: 0, y: 0 }, data: { label: 'SDK Emits Event', subtext: 'Customer app calls logLLMCall via SDK; payload signed by the project ingest key.' }, type: 'process', role: 'primary' },
        { id: 'ingest_validate', position: { x: 0, y: 0 }, data: { label: 'Validate + Persist', subtext: 'Server validates the Zod schema and inserts into the current day partition.' }, type: 'process', role: 'primary' },
        { id: 'rollup_refresh', position: { x: 0, y: 0 }, data: { label: 'Refresh Rollups', subtext: 'Cron refreshes the materialized views every 5 minutes for percentile + cost panels.' }, type: 'process', role: 'primary' },
        { id: 'eval_sample', position: { x: 0, y: 0 }, data: { label: 'Sample for Eval', subtext: 'Cron picks 100 random events per hour to send to the AI judge.' }, type: 'process', role: 'primary' },
        { id: 'judge_run', position: { x: 0, y: 0 }, data: { label: 'AI Judge Scores', subtext: 'OpenAI judge model runs the eval prompt and returns a 1-5 quality score.' }, type: 'process', role: 'primary' },
        { id: 'anomaly_detect', position: { x: 0, y: 0 }, data: { label: 'Detect Anomalies', subtext: 'Rolling z-score over latency + cost flags outliers; writes anomalies row.' }, type: 'process', role: 'primary' },
        { id: 'threshold_check', position: { x: 0, y: 0 }, data: { label: 'Above Threshold?', subtext: 'Server compares per-project alert thresholds against the latest rollup snapshot.' }, type: 'decision', role: 'primary' },
        { id: 'ai_summarize', position: { x: 0, y: 0 }, data: { label: 'AI Summarize Anomaly', subtext: 'OpenAI summarizes the anomalous events into a 100-word user-facing report.' }, type: 'process', role: 'primary' },
        { id: 'send_alert', position: { x: 0, y: 0 }, data: { label: 'Send Alert', subtext: 'Resend delivers the alert email; alerts row records the send + ack state.' }, type: 'process', role: 'primary' },
        { id: 'dashboard_view', position: { x: 0, y: 0 }, data: { label: 'Open Dashboard', subtext: 'User opens the dashboard; panels read from the materialized views.' }, type: 'process', role: 'primary' },
        { id: 'drill_trace', position: { x: 0, y: 0 }, data: { label: 'Drill Into Trace', subtext: 'User clicks a spike; trace view shows the full parent-child event chain.' }, type: 'process', role: 'primary' },
        { id: 'usage_meter', position: { x: 0, y: 0 }, data: { label: 'Log Metered Usage', subtext: 'Server writes a usage_log row tied to the tenant Stripe subscription item.' }, type: 'process', role: 'primary' },
        { id: 'analytics_event', position: { x: 0, y: 0 }, data: { label: 'PostHog Track', subtext: 'Server emits a project-grouped event for dashboard adoption analytics.' }, type: 'process', role: 'primary' },
        { id: 'incident_resolved', position: { x: 0, y: 0 }, data: { label: 'Incident Resolved', subtext: 'User acknowledges the alert and resolves the underlying issue in their app.' }, type: 'output', role: 'primary' },
        // TOOL NODES (8)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_openai', position: { x: 0, y: 0 }, data: { label: 'OpenAI' }, type: 'default', role: 'tool' },
        { id: 'tool_posthog', position: { x: 0, y: 0 }, data: { label: 'PostHog' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
        { id: 'tool_sentry', position: { x: 0, y: 0 }, data: { label: 'Sentry' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES
        { id: 'e_signin_auth', source: 'team_signin', target: 'authenticate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_project', source: 'authenticate', target: 'create_project', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_project_emit', source: 'create_project', target: 'sdk_emit', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_emit_ingest', source: 'sdk_emit', target: 'ingest_validate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_ingest_rollup', source: 'ingest_validate', target: 'rollup_refresh', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_rollup_eval', source: 'rollup_refresh', target: 'eval_sample', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_eval_judge', source: 'eval_sample', target: 'judge_run', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_judge_anomaly', source: 'judge_run', target: 'anomaly_detect', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_anomaly_threshold', source: 'anomaly_detect', target: 'threshold_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_threshold_summarize', source: 'threshold_check', target: 'ai_summarize', kind: 'flow', animated: true, label: 'Above', dependency_slot: null },
        { id: 'e_summarize_alert', source: 'ai_summarize', target: 'send_alert', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_alert_dashboard', source: 'send_alert', target: 'dashboard_view', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_dashboard_trace', source: 'dashboard_view', target: 'drill_trace', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_trace_meter', source: 'drill_trace', target: 'usage_meter', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_meter_analytics', source: 'usage_meter', target: 'analytics_event', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_analytics_resolved', source: 'analytics_event', target: 'incident_resolved', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_team_signin_0', source: 'tool_next', target: 'team_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_team_signin_1', source: 'tool_supabase', target: 'team_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_team_signin_2', source: 'tool_clerk', target: 'team_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_clerk_authenticate_3', source: 'tool_clerk', target: 'authenticate', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_openai_judge_run_4', source: 'tool_openai', target: 'judge_run', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_openai_ai_summarize_5', source: 'tool_openai', target: 'ai_summarize', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_posthog_analytics_event_6', source: 'tool_posthog', target: 'analytics_event', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_stripe_usage_meter_7', source: 'tool_stripe', target: 'usage_meter', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_resend_send_alert_8', source: 'tool_resend', target: 'send_alert', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_sentry_team_signin_9', source: 'tool_sentry', target: 'team_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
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

-- Projects are tenants; each project carries its own ingest API key + Stripe subscription item.
CREATE TABLE IF NOT EXISTS projects (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id               TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  name                        TEXT NOT NULL,
  ingest_api_key_hash         TEXT NOT NULL UNIQUE,
  stripe_subscription_item_id TEXT,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner_user_id);

-- LLM events: partitioned by day via pg_partman; 90-day retention.
CREATE TABLE IF NOT EXISTS llm_events (
  id              UUID NOT NULL DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL,                          -- = projects.id
  trace_id        UUID,
  parent_event_id UUID,
  model           TEXT NOT NULL,
  input_tokens    INTEGER NOT NULL,
  output_tokens   INTEGER NOT NULL,
  cost_cents      NUMERIC(12, 4) NOT NULL,
  latency_ms      INTEGER NOT NULL,
  status          TEXT NOT NULL DEFAULT 'ok',             -- ok | error | timeout
  payload         JSONB NOT NULL,                          -- prompt + completion preview, capped
  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (id, occurred_at)                            -- partition key must be in PK
) PARTITION BY RANGE (occurred_at);
CREATE INDEX IF NOT EXISTS idx_events_tenant_time ON llm_events(tenant_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_trace ON llm_events(trace_id);

-- Traces: parent record per trace_id (one row per business-action trace).
CREATE TABLE IF NOT EXISTS traces (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  total_cost_cents NUMERIC(12, 4) NOT NULL DEFAULT 0,
  event_count  INTEGER NOT NULL DEFAULT 0,
  started_at   TIMESTAMPTZ NOT NULL,
  finished_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_traces_tenant_started ON traces(tenant_id, started_at DESC);

-- Evaluations: async eval-judge runs.
CREATE TABLE IF NOT EXISTS evaluations (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id          UUID NOT NULL,
  event_occurred_at TIMESTAMPTZ NOT NULL,
  tenant_id         UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  judge_model       TEXT NOT NULL,
  score             INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
  reasoning         TEXT NOT NULL,
  evaluated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (event_id, event_occurred_at) REFERENCES llm_events(id, occurred_at) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_evaluations_tenant ON evaluations(tenant_id, evaluated_at DESC);

-- Anomalies: rolling z-score outliers.
CREATE TABLE IF NOT EXISTS anomalies (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  detected_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  metric              TEXT NOT NULL,                       -- latency_ms | cost_cents | error_rate | eval_score
  z_score             NUMERIC(10, 4) NOT NULL,
  sample_event_ids    UUID[] NOT NULL,
  ai_summary          TEXT,
  ai_summary_model    TEXT,
  acknowledged_at     TIMESTAMPTZ,
  acknowledged_by     TEXT REFERENCES users(user_id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_anomalies_tenant_detected ON anomalies(tenant_id, detected_at DESC);

-- Alerts: per-project rule configs + send log.
CREATE TABLE IF NOT EXISTS alerts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  rule_name       TEXT NOT NULL,
  metric          TEXT NOT NULL,
  threshold       NUMERIC(12, 4) NOT NULL,
  channel         TEXT NOT NULL DEFAULT 'email',           -- email | webhook
  last_fired_at   TIMESTAMPTZ,
  muted_until     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_alerts_tenant ON alerts(tenant_id);

-- Metered usage log: one row per N ingested events; reported to Stripe on a cron.
CREATE TABLE IF NOT EXISTS usage_log (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                   UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  units                       INTEGER NOT NULL DEFAULT 1,
  stripe_subscription_item_id TEXT NOT NULL,
  stripe_idempotency_key      TEXT NOT NULL UNIQUE,
  reported_at                 TIMESTAMPTZ,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_usage_unreported ON usage_log(tenant_id) WHERE reported_at IS NULL;

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  stripe_event_id TEXT PRIMARY KEY,
  processed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: every table reads tenant_id from the active membership.
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE llm_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE traces ENABLE ROW LEVEL SECURITY;
ALTER TABLE evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE anomalies ENABLE ROW LEVEL SECURITY;
ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_log ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id            String     @id
  email              String
  full_name          String?
  stripe_customer_id String?    @unique
  created_at         DateTime   @default(now())
  projects           Project[]
  acknowledged       Anomaly[]

  @@map("users")
}

model Project {
  id                          String        @id @default(uuid())
  owner_user_id               String
  name                        String
  ingest_api_key_hash         String        @unique
  stripe_subscription_item_id String?
  created_at                  DateTime      @default(now())
  owner                       User          @relation(fields: [owner_user_id], references: [user_id], onDelete: Cascade)
  traces                      Trace[]
  evaluations                 Evaluation[]
  anomalies                   Anomaly[]
  alerts                      Alert[]
  usage_log                   UsageLog[]

  @@index([owner_user_id])
  @@map("projects")
}

model LlmEvent {
  id              String       @default(uuid())
  tenant_id       String
  trace_id        String?
  parent_event_id String?
  model           String
  input_tokens    Int
  output_tokens   Int
  cost_cents      Decimal      @db.Decimal(12, 4)
  latency_ms      Int
  status          String       @default("ok")
  payload         Json
  occurred_at     DateTime     @default(now())
  evaluations     Evaluation[]

  @@id([id, occurred_at])
  @@index([tenant_id, occurred_at(sort: Desc)])
  @@index([trace_id])
  @@map("llm_events")
}

model Trace {
  id                String   @id @default(uuid())
  tenant_id         String
  name              String
  total_cost_cents  Decimal  @default(0) @db.Decimal(12, 4)
  event_count       Int      @default(0)
  started_at        DateTime
  finished_at       DateTime?
  project           Project  @relation(fields: [tenant_id], references: [id], onDelete: Cascade)

  @@index([tenant_id, started_at(sort: Desc)])
  @@map("traces")
}

model Evaluation {
  id                String   @id @default(uuid())
  event_id          String
  event_occurred_at DateTime
  tenant_id         String
  judge_model       String
  score             Int
  reasoning         String
  evaluated_at      DateTime @default(now())
  event             LlmEvent @relation(fields: [event_id, event_occurred_at], references: [id, occurred_at], onDelete: Cascade)
  project           Project  @relation(fields: [tenant_id], references: [id], onDelete: Cascade)

  @@index([tenant_id, evaluated_at(sort: Desc)])
  @@map("evaluations")
}

model Anomaly {
  id               String   @id @default(uuid())
  tenant_id        String
  detected_at      DateTime @default(now())
  metric           String
  z_score          Decimal  @db.Decimal(10, 4)
  sample_event_ids String[]
  ai_summary       String?
  ai_summary_model String?
  acknowledged_at  DateTime?
  acknowledged_by  String?
  project          Project  @relation(fields: [tenant_id], references: [id], onDelete: Cascade)
  ack_user         User?    @relation(fields: [acknowledged_by], references: [user_id], onDelete: SetNull)

  @@index([tenant_id, detected_at(sort: Desc)])
  @@map("anomalies")
}

model Alert {
  id            String    @id @default(uuid())
  tenant_id     String
  rule_name     String
  metric        String
  threshold     Decimal   @db.Decimal(12, 4)
  channel       String    @default("email")
  last_fired_at DateTime?
  muted_until   DateTime?
  created_at    DateTime  @default(now())
  project       Project   @relation(fields: [tenant_id], references: [id], onDelete: Cascade)

  @@index([tenant_id])
  @@map("alerts")
}

model UsageLog {
  id                          String    @id @default(uuid())
  tenant_id                   String
  units                       Int       @default(1)
  stripe_subscription_item_id String
  stripe_idempotency_key      String    @unique
  reported_at                 DateTime?
  created_at                  DateTime  @default(now())
  project                     Project   @relation(fields: [tenant_id], references: [id], onDelete: Cascade)

  @@map("usage_log")
}

model ProcessedWebhook {
  stripe_event_id String   @id
  processed_at    DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
  },
};

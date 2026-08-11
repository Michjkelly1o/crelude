import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 6 · Webhook Orchestration Platform (Zapier-lite) ──────────────────────
//
// 2026-06 template refresh — Template 6 of the extended 10.
// See docs/Templates-Implementation-Plan-2026-06.md § 2-bis for the spec.
//
// Architect's note focus: WHY Cloudflare Workers for sandboxed user code
// (V8 isolate + instant cold-start vs container overhead), WHY Upstash
// QStash for at-least-once delivery (no self-hosted queue infra), WHY
// idempotency keys at every step (QStash retries WILL double-fire).
export const WEBHOOK_ORCHESTRATION_PLATFORM: Template = {
  template_id: 'webhook-orchestration-platform',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'Webhook Orchestration Platform',
    description:
      'Zapier-lite where users build trigger-to-action automations; we run their workflows in a Workers sandbox with retry queue.',
    category_tags: ['automation', 'saas', 'developer-tools', 'b2b'],
    canonical_stack: ['next-js', 'supabase', 'clerk', 'cloudflare-workers', 'upstash-qstash', 'stripe', 'resend', 'sentry'],
    accent: '#f5edd5',
    icon: 'Webhook',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$45/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the workflow builder UI, dashboard, webhook receivers, and billing routes in one project.',
      'supabase':
        'Postgres + RLS holds workflows, executions, log entries, and per-customer usage counters.',
      'clerk':
        'Verifies workspace identity; user id scopes every workflow and execution row.',
      'cloudflare-workers':
        'Runs user-defined transform code in a V8 isolate sandbox with instant cold-start.',
      'upstash-qstash':
        'At-least-once HTTP queue with exponential backoff retries and a built-in dead-letter queue.',
      'stripe':
        'Subscription Checkout meters plan tier and execution count per billing period.',
      'resend':
        'Daily quota alerts and dead-letter notification emails to workspace owners.',
      'sentry':
        'Captures workflow errors, QStash retry failures, and Workers crashes with user tags.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · Cloudflare Workers · Upstash QStash · Stripe · Resend · Sentry

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule attached Resend the moment Stripe entered the stack: invoice receipts, plan upgrades, and quota-overage notices all want a transactional sender separate from the platform's own queue traffic, so Resend ships from day one. Cloudflare Workers over containers for sandboxed user code with fast cold-start. Upstash QStash over self-hosted Redis for at-least-once retries. Idempotency keys block double-fires.

### In short
Workers for sandboxed user logic, QStash for retries without infra, idempotency keys for at-least-once safety, Resend so billing emails leave Stripe's lifecycle auditable.`,
    executive_blueprint_md: `## Executive Blueprint

Zapier-lite where users build trigger-to-action automations. Inbound webhooks fire user-defined logic in Cloudflare Workers sandboxes; QStash queues retries and dead-letter failures; Stripe meters usage per plan.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Sandbox escape**: Workers isolate V8 but HTTP reaches your APIs; allowlist domains per flow.
- ⚠️ **At-least-once delivery**: QStash retries can double-fire; every step needs an idempotency key.
- ⚠️ **Webhook signature**: inbound third-party webhooks MUST verify HMAC; reject unsigned payloads.
- ⚠️ **Workers CPU cap**: 50ms free / 30s paid; long workflows time out; chunk via QStash steps.
- ⚠️ **DLQ pileup**: dead-letter entries don't auto-purge; add a TTL or manual drain UI.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 4 weeks

### Sprint 1: Foundation + Workflow Model (Week 1)
#### User Authentication, Clerk
- Wire Clerk middleware to gate \`/dashboard/*\` and \`/api/workflows/*\` routes.
- Mirror new sign-ups into a Supabase \`users\` row on first request.
- Mirror new orgs into a \`workspaces\` row via Clerk's organization webhook.
#### Data Model, Supabase
- Provision \`users\`, \`workspaces\`, \`workflows\`, \`workflow_steps\`, \`webhook_endpoints\`, \`executions\`, \`execution_log\`, \`dead_letter_queue\`, \`usage_log\`, \`processed_webhooks\` tables.
- RLS policies scoped by \`workspace_id\` from the Clerk session JWT.
- Build the workflow builder UI: drag-and-drop step graph, JSON config per step.

### Sprint 2: Workers Runtime + QStash Queue (Week 2)
#### Workers Sandbox, Cloudflare
- Stand up a Cloudflare Worker that accepts \`{ workflow_id, step_id, input }\` and runs user code in a V8 isolate.
- Lock down the sandbox: no \`fetch()\` outside an allowlist, no \`eval\`, capped CPU + memory.
- Compile user code on save: lint, AST-check forbidden globals, store as compiled JS in Supabase.
#### Retry Queue, Upstash QStash
- For every workflow step, publish to QStash with an idempotency key (\`event_id + step_id\`).
- QStash POSTs back to a Next.js Route Handler that runs the step in Workers.
- Configure exponential backoff: 1m, 5m, 25m, then dead-letter.

### Sprint 3: Dashboard + Execution Log (Week 3)
#### Execution Log + Dashboard
- Append every step start/end to \`execution_log\` with input, output, duration_ms, error.
- Build the \`/dashboard/executions\` page; subscribe to Supabase Realtime for live updates.
- Build the dead-letter inspector: replay one or many; manual drain UI.
#### Webhook Receivers
- Per-workspace endpoint slug at \`/wh/[workspace_id]/[endpoint_slug]\`.
- HMAC signature verify on every inbound webhook; reject unsigned payloads.
- Map endpoint slug to workflow id; enqueue first step to QStash.

### Sprint 4: Stripe Metering + Polish (Week 4)
#### Metered Billing, Stripe
- Create plan tiers (free: 100 / starter: 5K / pro: 50K / scale: usage-based).
- Build the \`/api/stripe/webhook\` handler with idempotency dedupe; update \`workspaces.plan_tier\`.
- Increment \`usage_log\` per execution; block workflows when monthly cap is hit.
#### Launch Polish
- Add Sentry breadcrumbs on every step; tag \`workspace_id\` + \`workflow_id\`.
- Build the public docs site: webhook signature spec, step reference, recipe gallery.
- Run an end-to-end load test: 1000 concurrent webhooks across 50 workspaces; verify no DLQ flood.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (17) - end-to-end webhook execution with metered billing
        { id: 'webhook_receive', position: { x: 0, y: 0 }, data: { label: 'Webhook Received', subtext: 'Inbound webhook lands on a Next.js Route Handler at the workspace-specific endpoint URL.' }, type: 'input', role: 'primary' },
        { id: 'webhook_verify', position: { x: 0, y: 0 }, data: { label: 'Verify HMAC', subtext: 'Server checks the HMAC signature using the workspace shared secret; rejects unsigned payloads.' }, type: 'process', role: 'primary' },
        { id: 'lookup_workflow', position: { x: 0, y: 0 }, data: { label: 'Lookup Workflow', subtext: 'Endpoint slug maps to a workflow id; pulls the active version and step graph from Supabase.' }, type: 'process', role: 'primary' },
        { id: 'subscription_check', position: { x: 0, y: 0 }, data: { label: 'Subscription Check', subtext: 'Server reads current period usage; blocks if monthly execution cap is hit per plan tier.' }, type: 'decision', role: 'primary' },
        { id: 'enqueue_qstash', position: { x: 0, y: 0 }, data: { label: 'Enqueue First Step', subtext: 'Payload is pushed to QStash with an idempotency key built from event id + workflow id.' }, type: 'process', role: 'primary' },
        { id: 'dequeue_qstash', position: { x: 0, y: 0 }, data: { label: 'QStash Delivers', subtext: 'QStash delivers the job to the Workers endpoint with exponential backoff on failures.' }, type: 'process', role: 'primary' },
        { id: 'idempotency_check', position: { x: 0, y: 0 }, data: { label: 'Idempotency Check', subtext: 'Server checks Supabase log by idempotency key; short-circuits if already processed.' }, type: 'process', role: 'primary' },
        { id: 'fetch_user_code', position: { x: 0, y: 0 }, data: { label: 'Fetch User Code', subtext: 'Workflow code is pulled from Supabase as compiled JavaScript ready for the V8 isolate.' }, type: 'process', role: 'primary' },
        { id: 'workers_execute', position: { x: 0, y: 0 }, data: { label: 'Workers Execute', subtext: 'Cloudflare Workers runs the user code in a V8 isolate with bound input and safe globals only.' }, type: 'process', role: 'primary' },
        { id: 'capture_output', position: { x: 0, y: 0 }, data: { label: 'Capture Output', subtext: 'Server saves the step output JSON to Supabase keyed by execution id and step number.' }, type: 'process', role: 'primary' },
        { id: 'trigger_actions', position: { x: 0, y: 0 }, data: { label: 'Trigger Next Actions', subtext: 'Workflow plan iterates each action step; each call is queued as a separate QStash job.' }, type: 'process', role: 'primary' },
        { id: 'execute_action', position: { x: 0, y: 0 }, data: { label: 'Execute Action HTTP', subtext: 'HTTP call goes out to the action endpoint with the configured headers and payload.' }, type: 'process', role: 'primary' },
        { id: 'log_execution', position: { x: 0, y: 0 }, data: { label: 'Append Execution Log', subtext: 'Append-only row records every step start, end, output bytes, duration, and status.' }, type: 'process', role: 'primary' },
        { id: 'update_usage', position: { x: 0, y: 0 }, data: { label: 'Update Usage Counter', subtext: 'Atomically increments the workspace usage counter for the current billing period.' }, type: 'process', role: 'primary' },
        { id: 'error_capture', position: { x: 0, y: 0 }, data: { label: 'Error Capture', subtext: 'Sentry captures step errors with workspace_id, workflow_id, and step_id tags.' }, type: 'process', role: 'primary' },
        { id: 'notify_owner', position: { x: 0, y: 0 }, data: { label: 'Notify Owner', subtext: 'Resend dispatches the dead-letter or quota-exceeded email to the workspace owner.' }, type: 'process', role: 'primary' },
        { id: 'execution_complete', position: { x: 0, y: 0 }, data: { label: 'Execution Complete', subtext: 'Dashboard shows the execution status, output, and duration per step in real time.' }, type: 'output', role: 'primary' },
        // TOOL NODES (8)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_workers', position: { x: 0, y: 0 }, data: { label: 'Cloudflare Workers' }, type: 'default', role: 'tool' },
        { id: 'tool_qstash', position: { x: 0, y: 0 }, data: { label: 'Upstash QStash' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
        { id: 'tool_sentry', position: { x: 0, y: 0 }, data: { label: 'Sentry' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES — single chain through receive → verify → enqueue → execute → log → notify → complete
        { id: 'e_receive_verify', source: 'webhook_receive', target: 'webhook_verify', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_verify_lookup', source: 'webhook_verify', target: 'lookup_workflow', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_lookup_sub', source: 'lookup_workflow', target: 'subscription_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_sub_enqueue', source: 'subscription_check', target: 'enqueue_qstash', kind: 'flow', animated: true, label: 'Under cap', dependency_slot: null },
        { id: 'e_enqueue_dequeue', source: 'enqueue_qstash', target: 'dequeue_qstash', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_dequeue_idem', source: 'dequeue_qstash', target: 'idempotency_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_idem_fetch', source: 'idempotency_check', target: 'fetch_user_code', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_fetch_exec', source: 'fetch_user_code', target: 'workers_execute', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_exec_capture', source: 'workers_execute', target: 'capture_output', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_capture_trigger', source: 'capture_output', target: 'trigger_actions', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_trigger_action', source: 'trigger_actions', target: 'execute_action', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_action_log', source: 'execute_action', target: 'log_execution', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_log_usage', source: 'log_execution', target: 'update_usage', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_usage_err', source: 'update_usage', target: 'error_capture', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_err_notify', source: 'error_capture', target: 'notify_owner', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_notify_done', source: 'notify_owner', target: 'execution_complete', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_webhook_receive_0', source: 'tool_next', target: 'webhook_receive', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_lookup_workflow_1', source: 'tool_supabase', target: 'lookup_workflow', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_supabase_idempotency_check_2', source: 'tool_supabase', target: 'idempotency_check', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_supabase_fetch_user_code_3', source: 'tool_supabase', target: 'fetch_user_code', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_supabase_capture_output_4', source: 'tool_supabase', target: 'capture_output', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_webhook_receive_5', source: 'tool_clerk', target: 'webhook_receive', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_workers_dequeue_qstash_6', source: 'tool_workers', target: 'dequeue_qstash', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_workers_workers_execute_7', source: 'tool_workers', target: 'workers_execute', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_qstash_enqueue_qstash_8', source: 'tool_qstash', target: 'enqueue_qstash', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_qstash_dequeue_qstash_9', source: 'tool_qstash', target: 'dequeue_qstash', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_qstash_trigger_actions_10', source: 'tool_qstash', target: 'trigger_actions', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_stripe_webhook_receive_11', source: 'tool_stripe', target: 'webhook_receive', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_resend_notify_owner_12', source: 'tool_resend', target: 'notify_owner', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_sentry_error_capture_13', source: 'tool_sentry', target: 'error_capture', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors Clerk users so foreign keys + RLS work.
CREATE TABLE IF NOT EXISTS users (
  user_id    TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Workspaces mirror Clerk Organizations; plan tier controls execution cap.
CREATE TABLE IF NOT EXISTS workspaces (
  workspace_id           TEXT PRIMARY KEY,        -- Clerk org_... id
  name                   TEXT NOT NULL,
  plan_tier              TEXT NOT NULL DEFAULT 'free',   -- free | starter | pro | scale
  monthly_execution_cap  INTEGER NOT NULL DEFAULT 100,
  stripe_subscription_id TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Workflows: a versioned automation owned by a workspace.
CREATE TABLE IF NOT EXISTS workflows (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    TEXT NOT NULL REFERENCES workspaces(workspace_id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  active_version  INTEGER NOT NULL DEFAULT 1,
  status          TEXT NOT NULL DEFAULT 'draft',   -- draft | active | paused | archived
  compiled_code   TEXT,                            -- user JS, AST-checked + compiled
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_workflows_ws ON workflows(workspace_id, status);

-- Workflow steps: ordered transform + action steps per workflow.
CREATE TABLE IF NOT EXISTS workflow_steps (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  step_index  INTEGER NOT NULL,
  kind        TEXT NOT NULL,                    -- trigger | transform | action | condition
  config      JSONB NOT NULL DEFAULT '{}',
  UNIQUE (workflow_id, step_index)
);
CREATE INDEX IF NOT EXISTS idx_steps_workflow ON workflow_steps(workflow_id, step_index);

-- Webhook endpoints: one slug per workflow trigger.
CREATE TABLE IF NOT EXISTS webhook_endpoints (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  TEXT NOT NULL REFERENCES workspaces(workspace_id) ON DELETE CASCADE,
  workflow_id   UUID NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  url_slug      TEXT NOT NULL UNIQUE,
  hmac_secret   TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Executions: one row per webhook firing.
CREATE TABLE IF NOT EXISTS executions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id       UUID NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  event_id          TEXT NOT NULL,                 -- third-party event id (idempotency anchor)
  status            TEXT NOT NULL DEFAULT 'running', -- running | succeeded | failed | dead_letter
  started_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at      TIMESTAMPTZ,
  UNIQUE (workflow_id, event_id)
);
CREATE INDEX IF NOT EXISTS idx_executions_wf ON executions(workflow_id, started_at DESC);

-- Execution log: append-only per-step record.
CREATE TABLE IF NOT EXISTS execution_log (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id   UUID NOT NULL REFERENCES executions(id) ON DELETE CASCADE,
  step_id        UUID REFERENCES workflow_steps(id) ON DELETE SET NULL,
  idempotency_key TEXT NOT NULL,
  output_json    JSONB,
  duration_ms    INTEGER,
  error_message  TEXT,
  recorded_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_log_exec ON execution_log(execution_id, recorded_at);
CREATE INDEX IF NOT EXISTS idx_log_idem ON execution_log(idempotency_key);

-- Dead letter queue: failed executions after exhausted QStash retries.
CREATE TABLE IF NOT EXISTS dead_letter_queue (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id   UUID NOT NULL REFERENCES executions(id) ON DELETE CASCADE,
  payload        JSONB NOT NULL,
  last_error     TEXT NOT NULL,
  retry_count    INTEGER NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_dlq_exec ON dead_letter_queue(execution_id);

-- Usage log: per-workspace per-period execution counter for metered billing.
CREATE TABLE IF NOT EXISTS usage_log (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id        TEXT NOT NULL REFERENCES workspaces(workspace_id) ON DELETE CASCADE,
  period_start        TIMESTAMPTZ NOT NULL,
  period_end          TIMESTAMPTZ NOT NULL,
  executions_count    INTEGER NOT NULL DEFAULT 0,
  plan_cap_at_period  INTEGER NOT NULL,
  UNIQUE (workspace_id, period_start)
);
CREATE INDEX IF NOT EXISTS idx_usage_ws ON usage_log(workspace_id, period_start DESC);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  event_id     TEXT PRIMARY KEY,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: every read/write scoped by workspace_id from Clerk session.
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_endpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE execution_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE dead_letter_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_log ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id    String   @id
  email      String
  created_at DateTime @default(now())

  @@map("users")
}

model Workspace {
  workspace_id           String             @id
  name                   String
  plan_tier              String             @default("free")
  monthly_execution_cap  Int                @default(100)
  stripe_subscription_id String?
  created_at             DateTime           @default(now())
  workflows              Workflow[]
  endpoints              WebhookEndpoint[]
  usage_log              UsageLog[]

  @@map("workspaces")
}

model Workflow {
  id             String            @id @default(uuid())
  workspace_id   String
  name           String
  active_version Int               @default(1)
  status         String            @default("draft")
  compiled_code  String?
  created_at     DateTime          @default(now())
  updated_at     DateTime          @default(now())
  workspace      Workspace         @relation(fields: [workspace_id], references: [workspace_id], onDelete: Cascade)
  steps          WorkflowStep[]
  endpoints      WebhookEndpoint[]
  executions     Execution[]

  @@index([workspace_id, status])
  @@map("workflows")
}

model WorkflowStep {
  id          String   @id @default(uuid())
  workflow_id String
  step_index  Int
  kind        String
  config      Json     @default("{}")
  workflow    Workflow @relation(fields: [workflow_id], references: [id], onDelete: Cascade)
  log_entries ExecutionLog[]

  @@unique([workflow_id, step_index])
  @@index([workflow_id, step_index])
  @@map("workflow_steps")
}

model WebhookEndpoint {
  id           String    @id @default(uuid())
  workspace_id String
  workflow_id  String
  url_slug     String    @unique
  hmac_secret  String
  created_at   DateTime  @default(now())
  workspace    Workspace @relation(fields: [workspace_id], references: [workspace_id], onDelete: Cascade)
  workflow     Workflow  @relation(fields: [workflow_id], references: [id], onDelete: Cascade)

  @@map("webhook_endpoints")
}

model Execution {
  id             String            @id @default(uuid())
  workflow_id    String
  event_id       String
  status         String            @default("running")
  started_at     DateTime          @default(now())
  completed_at   DateTime?
  workflow       Workflow          @relation(fields: [workflow_id], references: [id], onDelete: Cascade)
  log            ExecutionLog[]
  dead_letter    DeadLetterQueue[]

  @@unique([workflow_id, event_id])
  @@index([workflow_id, started_at(sort: Desc)])
  @@map("executions")
}

model ExecutionLog {
  id              String        @id @default(uuid())
  execution_id    String
  step_id         String?
  idempotency_key String
  output_json     Json?
  duration_ms     Int?
  error_message   String?
  recorded_at     DateTime      @default(now())
  execution       Execution     @relation(fields: [execution_id], references: [id], onDelete: Cascade)
  step            WorkflowStep? @relation(fields: [step_id], references: [id], onDelete: SetNull)

  @@index([execution_id, recorded_at])
  @@index([idempotency_key])
  @@map("execution_log")
}

model DeadLetterQueue {
  id           String    @id @default(uuid())
  execution_id String
  payload      Json
  last_error   String
  retry_count  Int
  created_at   DateTime  @default(now())
  execution    Execution @relation(fields: [execution_id], references: [id], onDelete: Cascade)

  @@index([execution_id])
  @@map("dead_letter_queue")
}

model UsageLog {
  id                 String    @id @default(uuid())
  workspace_id       String
  period_start       DateTime
  period_end         DateTime
  executions_count   Int       @default(0)
  plan_cap_at_period Int
  workspace          Workspace @relation(fields: [workspace_id], references: [workspace_id], onDelete: Cascade)

  @@unique([workspace_id, period_start])
  @@index([workspace_id, period_start(sort: Desc)])
  @@map("usage_log")
}

model ProcessedWebhook {
  event_id     String   @id
  processed_at DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
  },
};


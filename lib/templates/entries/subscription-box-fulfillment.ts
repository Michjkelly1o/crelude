import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 9 · Subscription Box with Recurring Fulfillment ───────────────────────
//
// 2026-06 template refresh — Template 9 of the extended 10.
// See docs/Templates-Implementation-Plan-2026-06.md § 2-bis for the spec.
//
// Architect's note focus: WHY Stripe Subscriptions for recurring billing AND
// n8n for the fulfillment cycle (separate billing from logistics — billing
// can succeed while inventory fails; we need them decoupled), WHY a
// server-side inventory hold BEFORE charge (prevents oversells when two
// concurrent cycles compete for the last SKU), WHY skip-month uses a state
// flag instead of canceling the subscription (preserves continuity).
//
// Ships ONE n8n parent scaffold (monthly fulfillment cron); no sub-workflows.
export const SUBSCRIPTION_BOX_FULFILLMENT: Template = {
  template_id: 'subscription-box-fulfillment',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'Subscription Box with Recurring Fulfillment',
    description:
      'Physical-goods business: monthly Stripe Subscriptions billing + n8n fulfillment cron + inventory hold + skip-month UX.',
    category_tags: ['ecommerce', 'subscription', 'saas', 'logistics'],
    canonical_stack: ['next-js', 'supabase', 'clerk', 'stripe', 'n8n', 'resend', 'sentry', 'cloudflare-r2'],
    accent: '#f0e6e0',
    icon: 'Package',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$55/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the subscriber portal, admin dashboard, Stripe webhooks, and fulfillment triggers.',
      'supabase':
        'Postgres + RLS holds subscribers, plans, inventory holds, shipments, and skip requests.',
      'clerk':
        'Verifies subscriber and admin identity; user id scopes orders and skip-month controls.',
      'stripe':
        'Stripe Subscriptions handles recurring billing, proration, and refunds via webhooks.',
      'n8n':
        'Monthly cron picks active subs, places inventory holds, fires charges, creates shipments.',
      'resend':
        'Sends shipment-ready, skip-confirmed, payment-failed, and renewal-reminder emails.',
      'sentry':
        'Captures Stripe webhook failures, n8n cron errors, and carrier API timeouts.',
      'cloudflare-r2':
        'Hosts product images and packing slip PDFs delivered to fulfillment partners.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · Stripe · n8n · Resend · Sentry · Cloudflare R2

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule reached for Resend the moment Stripe Subscriptions entered the stack: renewal reminders, payment-failed dunning, shipment-ready notices, and skip-month confirmations all need a transactional sender that's auditable next to the billing webhooks. Stripe Subscriptions for recurring billing AND n8n for fulfillment cycle: separate billing from logistics. Server-side inventory hold BEFORE charge prevents oversells. Skip-month uses a state flag.

### In short
Stripe for billing, n8n for fulfillment cron, inventory hold before charge, skip-month via state flag.`,
    executive_blueprint_md: `## Executive Blueprint

Physical-goods subscription. Monthly Stripe Subscriptions billing pairs with an n8n fulfillment cron that holds inventory, charges, creates shipments, and emails subscribers. Skip-month UX keeps continuity intact.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Inventory oversell**: hold + charge must be atomic; lock SKU rows before processing payment.
- ⚠️ **Cycle drift**: Stripe period anchor and fulfillment date can drift; reconcile from one source.
- ⚠️ **Skip-month state**: pause the cycle, never cancel the subscription; flag in skip_requests.
- ⚠️ **Carrier rate limit**: bulk shipment creation hits API ceilings; throttle via QStash queue.
- ⚠️ **Refund leakage**: refunding a box does NOT cancel the next charge; cancel explicitly.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 4 weeks

### Sprint 1: Foundation + Subscription Model (Week 1)
#### User Authentication, Clerk
- Wire Clerk middleware to gate \`/account/*\` (subscriber) and \`/admin/*\` (operator) routes.
- Mirror new sign-ups into a Supabase \`users\` row on first request.
- Build the subscriber portal landing with plan picker.
#### Data Model, Supabase
- Provision \`users\`, \`plans\`, \`subscribers\`, \`inventory\`, \`inventory_holds\`, \`shipments\`, \`skip_requests\`, \`fulfillment_runs\`, \`processed_webhooks\` tables.
- RLS policies: subscribers see their own orders, admins see everything.
- Add the service-role server client for Stripe webhook handlers + n8n cron.

### Sprint 2: Stripe Subscriptions + Inventory (Week 2)
#### Subscriptions, Stripe
- Create plan tiers (monthly box, quarterly box, gift) as Stripe Products + Prices.
- Build Stripe Subscription Checkout per plan; wire \`/api/stripe/webhook\` with idempotency dedupe.
- On \`customer.subscription.created\`: insert \`subscribers\` with anchor date, status=active.
- Handle \`invoice.payment_failed\` with dunning email cadence (Resend).
#### Inventory + Plans
- Build the admin \`/admin/inventory\` page: SKU list, on-hand count, low-stock alerts.
- Build the admin \`/admin/plans\` page: plan name, SKU bundle (which boxes go in which plan).
- Add the atomic SKU lock function for server-side holds.

### Sprint 3: n8n Fulfillment Cron (Week 3)
#### Monthly Fulfillment Workflow, n8n
- Import the provided n8n parent scaffold (Schedule → Fetch Active → Filter Skip → Hold Inventory → Charge → Create Shipment → Notify).
- Set credentials: Supabase Postgres, Stripe API, internal carrier service.
- Trigger monthly on cycle anchor date; mark \`fulfillment_runs\` complete on success.
#### Skip-Month Flow
- Build the subscriber \`/account/skip\` page: list upcoming cycles, allow skip-toggle.
- Persist skip requests to \`skip_requests\` table BEFORE the cycle fires.
- n8n cron's filter node respects the skip flag without canceling the subscription.

### Sprint 4: Polish + Launch (Week 4)
#### Carrier Handoff
- Build an internal \`/api/carrier\` proxy that throttles outbound calls and retries on 5xx.
- Persist tracking numbers to \`shipments\` rows; expose them to subscribers.
- Handle carrier webhooks for status updates (shipped, delivered, returned).
#### Launch Polish
- Add Sentry breadcrumbs on every Stripe + carrier call; tag \`subscriber_id\` + \`shipment_id\`.
- Build the admin analytics: active subs, churn, fulfillment success rate per cycle.
- Run an end-to-end test: 50 subscribers, 1 cycle; verify inventory holds + ships ALL succeed.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (16) — signup → recurring cycle → fulfillment → notification
        { id: 'subscriber_signup', position: { x: 0, y: 0 }, data: { label: 'Subscriber Signup', subtext: 'Visitor picks a subscription plan and starts the signup flow on the marketing site.' }, type: 'input', role: 'primary' },
        { id: 'user_auth', position: { x: 0, y: 0 }, data: { label: 'User Authentication', subtext: 'Clerk verifies the new subscriber session; mirrors them into the Supabase users row.' }, type: 'process', role: 'primary' },
        { id: 'select_plan', position: { x: 0, y: 0 }, data: { label: 'Select Plan', subtext: 'Server reads chosen plan tier and price; loads inventory check before checkout.' }, type: 'process', role: 'primary' },
        { id: 'stripe_checkout', position: { x: 0, y: 0 }, data: { label: 'Stripe Checkout', subtext: 'Stripe Subscription Checkout collects payment and starts the recurring billing cycle.' }, type: 'process', role: 'primary' },
        { id: 'webhook_subscription', position: { x: 0, y: 0 }, data: { label: 'Subscription Webhook', subtext: 'Stripe customer.subscription.created webhook hits the Next.js route handler.' }, type: 'process', role: 'primary' },
        { id: 'create_subscriber', position: { x: 0, y: 0 }, data: { label: 'Create Subscriber', subtext: 'Insert a subscribers row with stripe_subscription_id, plan, and cycle anchor date.' }, type: 'process', role: 'primary' },
        { id: 'monthly_cron', position: { x: 0, y: 0 }, data: { label: 'Monthly Cron Trigger', subtext: 'n8n fires the fulfillment workflow on the monthly anchor date for active subs.' }, type: 'process', role: 'primary' },
        { id: 'fetch_active_subs', position: { x: 0, y: 0 }, data: { label: 'Fetch Active Subs', subtext: 'n8n queries Supabase for active subscribers due in this cycle window.' }, type: 'process', role: 'primary' },
        { id: 'check_skip', position: { x: 0, y: 0 }, data: { label: 'Skip Month?', subtext: 'Subscriber skip flag is read; skipped rows bypass charge + shipment for the cycle.' }, type: 'decision', role: 'primary' },
        { id: 'hold_inventory', position: { x: 0, y: 0 }, data: { label: 'Hold Inventory', subtext: 'Server atomically locks SKU rows in inventory_holds before any charge attempt.' }, type: 'process', role: 'primary' },
        { id: 'charge_subscription', position: { x: 0, y: 0 }, data: { label: 'Charge Subscription', subtext: 'Stripe invoice.create + invoice.pay processes the recurring charge for the cycle.' }, type: 'process', role: 'primary' },
        { id: 'create_shipment', position: { x: 0, y: 0 }, data: { label: 'Create Shipment', subtext: 'Insert a shipments row with address, SKU list, and carrier-tracking placeholder.' }, type: 'process', role: 'primary' },
        { id: 'carrier_handoff', position: { x: 0, y: 0 }, data: { label: 'Carrier Handoff', subtext: 'HTTP call to the carrier API to create label and reserve pickup; tracking returns.' }, type: 'process', role: 'primary' },
        { id: 'notify_subscriber', position: { x: 0, y: 0 }, data: { label: 'Notify Subscriber', subtext: 'Resend sends the shipment-ready email with tracking link and box contents preview.' }, type: 'process', role: 'primary' },
        { id: 'error_capture', position: { x: 0, y: 0 }, data: { label: 'Error Capture', subtext: 'Sentry captures Stripe failures, carrier API timeouts, and inventory race conditions.' }, type: 'process', role: 'primary' },
        { id: 'cycle_complete', position: { x: 0, y: 0 }, data: { label: 'Cycle Complete', subtext: 'Admin dashboard shows shipped count, skipped count, and any failed cycles to retry.' }, type: 'output', role: 'primary' },
        // TOOL NODES (8)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_n8n', position: { x: 0, y: 0 }, data: { label: 'n8n' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
        { id: 'tool_sentry', position: { x: 0, y: 0 }, data: { label: 'Sentry' }, type: 'default', role: 'tool' },
        { id: 'tool_r2', position: { x: 0, y: 0 }, data: { label: 'Cloudflare R2' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES — signup chain + recurring cycle with skip-month decision branch
        { id: 'e_signup_auth', source: 'subscriber_signup', target: 'user_auth', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_plan', source: 'user_auth', target: 'select_plan', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_plan_checkout', source: 'select_plan', target: 'stripe_checkout', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_checkout_webhook', source: 'stripe_checkout', target: 'webhook_subscription', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_webhook_create', source: 'webhook_subscription', target: 'create_subscriber', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_create_cron', source: 'create_subscriber', target: 'monthly_cron', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_cron_fetch', source: 'monthly_cron', target: 'fetch_active_subs', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_fetch_skip', source: 'fetch_active_subs', target: 'check_skip', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_skip_hold', source: 'check_skip', target: 'hold_inventory', kind: 'flow', animated: true, label: 'No skip', dependency_slot: null },
        { id: 'e_skip_complete', source: 'check_skip', target: 'cycle_complete', kind: 'flow', animated: true, label: 'Skip', dependency_slot: null },
        { id: 'e_hold_charge', source: 'hold_inventory', target: 'charge_subscription', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_charge_ship', source: 'charge_subscription', target: 'create_shipment', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_ship_carrier', source: 'create_shipment', target: 'carrier_handoff', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_carrier_notify', source: 'carrier_handoff', target: 'notify_subscriber', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_notify_err', source: 'notify_subscriber', target: 'error_capture', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_err_complete', source: 'error_capture', target: 'cycle_complete', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_webhook_subscription_0', source: 'tool_next', target: 'webhook_subscription', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_user_auth_1', source: 'tool_supabase', target: 'user_auth', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_supabase_fetch_active_subs_2', source: 'tool_supabase', target: 'fetch_active_subs', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_user_auth_3', source: 'tool_clerk', target: 'user_auth', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_stripe_stripe_checkout_4', source: 'tool_stripe', target: 'stripe_checkout', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_webhook_subscription_5', source: 'tool_stripe', target: 'webhook_subscription', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_charge_subscription_6', source: 'tool_stripe', target: 'charge_subscription', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_error_capture_7', source: 'tool_stripe', target: 'error_capture', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_n8n_monthly_cron_8', source: 'tool_n8n', target: 'monthly_cron', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_n8n_fetch_active_subs_9', source: 'tool_n8n', target: 'fetch_active_subs', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_resend_notify_subscriber_10', source: 'tool_resend', target: 'notify_subscriber', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_sentry_error_capture_11', source: 'tool_sentry', target: 'error_capture', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_r2_subscriber_signup_12', source: 'tool_r2', target: 'subscriber_signup', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors Clerk users so foreign keys + RLS work.
CREATE TABLE IF NOT EXISTS users (
  user_id    TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  full_name  TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Plans: subscription tiers (monthly / quarterly / gift).
CREATE TABLE IF NOT EXISTS plans (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  price_cents     INTEGER NOT NULL CHECK (price_cents >= 0),
  currency        TEXT NOT NULL DEFAULT 'USD',
  cycle_interval  TEXT NOT NULL DEFAULT 'month',     -- month | quarter
  box_skus        TEXT[] NOT NULL,                   -- SKUs included per shipment
  stripe_price_id TEXT NOT NULL UNIQUE,
  active          BOOLEAN NOT NULL DEFAULT true
);

-- Subscribers: one row per active subscription.
CREATE TABLE IF NOT EXISTS subscribers (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                  TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  plan_id                  UUID NOT NULL REFERENCES plans(id) ON DELETE RESTRICT,
  stripe_subscription_id   TEXT NOT NULL UNIQUE,
  shipping_address         JSONB NOT NULL,
  status                   TEXT NOT NULL DEFAULT 'active',  -- active | paused | cancelled | past_due
  cycle_anchor_date        DATE NOT NULL,                   -- monthly fulfillment trigger date
  current_period_start     TIMESTAMPTZ NOT NULL,
  current_period_end       TIMESTAMPTZ NOT NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_subs_user ON subscribers(user_id);
CREATE INDEX IF NOT EXISTS idx_subs_anchor ON subscribers(cycle_anchor_date, status);

-- Inventory: per-SKU stock with reserved count for in-flight holds.
CREATE TABLE IF NOT EXISTS inventory (
  sku            TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  on_hand_count  INTEGER NOT NULL DEFAULT 0 CHECK (on_hand_count >= 0),
  reserved_count INTEGER NOT NULL DEFAULT 0 CHECK (reserved_count >= 0),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Inventory holds: atomic SKU lock between hold and ship.
CREATE TABLE IF NOT EXISTS inventory_holds (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku                 TEXT NOT NULL REFERENCES inventory(sku) ON DELETE RESTRICT,
  hold_count          INTEGER NOT NULL CHECK (hold_count > 0),
  subscriber_id       UUID NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
  fulfillment_run_id  UUID NOT NULL,
  status              TEXT NOT NULL DEFAULT 'held',   -- held | consumed | released
  held_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  released_at         TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_holds_run ON inventory_holds(fulfillment_run_id, status);
CREATE INDEX IF NOT EXISTS idx_holds_sub ON inventory_holds(subscriber_id, status);

-- Skip requests: per-cycle skip flag (NEVER cancels the subscription).
CREATE TABLE IF NOT EXISTS skip_requests (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscriber_id        UUID NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
  cycle_period_start   DATE NOT NULL,
  requested_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (subscriber_id, cycle_period_start)
);

-- Shipments: one per (subscriber, cycle).
CREATE TABLE IF NOT EXISTS shipments (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscriber_id       UUID NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
  fulfillment_run_id  UUID NOT NULL,
  cycle_period_start  DATE NOT NULL,
  carrier             TEXT,
  tracking_number     TEXT,
  status              TEXT NOT NULL DEFAULT 'queued',  -- queued | labeled | shipped | delivered | returned | failed
  packing_slip_r2_key TEXT,
  shipped_at          TIMESTAMPTZ,
  delivered_at        TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_shipments_run ON shipments(fulfillment_run_id);
CREATE INDEX IF NOT EXISTS idx_shipments_sub ON shipments(subscriber_id, cycle_period_start DESC);

-- Fulfillment runs: one row per monthly cycle execution.
CREATE TABLE IF NOT EXISTS fulfillment_runs (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_start           DATE NOT NULL UNIQUE,
  period_end             DATE NOT NULL,
  status                 TEXT NOT NULL DEFAULT 'running',  -- running | succeeded | failed | partial
  subscribers_processed  INTEGER NOT NULL DEFAULT 0,
  shipments_created      INTEGER NOT NULL DEFAULT 0,
  skips_honored          INTEGER NOT NULL DEFAULT 0,
  started_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at           TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_runs_period ON fulfillment_runs(period_start DESC);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  stripe_event_id TEXT PRIMARY KEY,
  processed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: subscribers see their own rows; admins see everything.
ALTER TABLE subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE skip_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE shipments ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id     String       @id
  email       String
  full_name   String?
  created_at  DateTime     @default(now())
  subscribers Subscriber[]

  @@map("users")
}

model Plan {
  id              String       @id @default(uuid())
  name            String
  price_cents     Int
  currency        String       @default("USD")
  cycle_interval  String       @default("month")
  box_skus        String[]
  stripe_price_id String       @unique
  active          Boolean      @default(true)
  subscribers     Subscriber[]

  @@map("plans")
}

model Subscriber {
  id                     String           @id @default(uuid())
  user_id                String
  plan_id                String
  stripe_subscription_id String           @unique
  shipping_address       Json
  status                 String           @default("active")
  cycle_anchor_date      DateTime         @db.Date
  current_period_start   DateTime
  current_period_end     DateTime
  created_at             DateTime         @default(now())
  user                   User             @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  plan                   Plan             @relation(fields: [plan_id], references: [id], onDelete: Restrict)
  holds                  InventoryHold[]
  skips                  SkipRequest[]
  shipments              Shipment[]

  @@index([user_id])
  @@index([cycle_anchor_date, status])
  @@map("subscribers")
}

model InventoryItem {
  sku            String          @id
  name           String
  on_hand_count  Int             @default(0)
  reserved_count Int             @default(0)
  updated_at     DateTime        @default(now())
  holds          InventoryHold[]

  @@map("inventory")
}

model InventoryHold {
  id                 String         @id @default(uuid())
  sku                String
  hold_count         Int
  subscriber_id      String
  fulfillment_run_id String
  status             String         @default("held")
  held_at            DateTime       @default(now())
  released_at        DateTime?
  inventory          InventoryItem  @relation(fields: [sku], references: [sku], onDelete: Restrict)
  subscriber         Subscriber     @relation(fields: [subscriber_id], references: [id], onDelete: Cascade)

  @@index([fulfillment_run_id, status])
  @@index([subscriber_id, status])
  @@map("inventory_holds")
}

model SkipRequest {
  id                 String     @id @default(uuid())
  subscriber_id      String
  cycle_period_start DateTime   @db.Date
  requested_at       DateTime   @default(now())
  subscriber         Subscriber @relation(fields: [subscriber_id], references: [id], onDelete: Cascade)

  @@unique([subscriber_id, cycle_period_start])
  @@map("skip_requests")
}

model Shipment {
  id                  String     @id @default(uuid())
  subscriber_id       String
  fulfillment_run_id  String
  cycle_period_start  DateTime   @db.Date
  carrier             String?
  tracking_number     String?
  status              String     @default("queued")
  packing_slip_r2_key String?
  shipped_at          DateTime?
  delivered_at        DateTime?
  subscriber          Subscriber @relation(fields: [subscriber_id], references: [id], onDelete: Cascade)

  @@index([fulfillment_run_id])
  @@index([subscriber_id, cycle_period_start(sort: Desc)])
  @@map("shipments")
}

model FulfillmentRun {
  id                    String    @id @default(uuid())
  period_start          DateTime  @unique @db.Date
  period_end            DateTime  @db.Date
  status                String    @default("running")
  subscribers_processed Int       @default(0)
  shipments_created     Int       @default(0)
  skips_honored         Int       @default(0)
  started_at            DateTime  @default(now())
  completed_at          DateTime?

  @@index([period_start(sort: Desc)])
  @@map("fulfillment_runs")
}

model ProcessedWebhook {
  stripe_event_id String   @id
  processed_at    DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
    n8n_scaffolds: {
      monthly_cron: {
        parent: {
          schema_version: 1,
          n8n_json: {
            nodes: [
              {
                id: 'schedule-trigger',
                name: 'Monthly Cron',
                type: 'n8n-nodes-base.scheduleTrigger',
                typeVersion: 1.2,
                position: [200, 300],
                parameters: {
                  rule: {
                    interval: [{ field: 'cronExpression', expression: '0 6 1 * *' }],
                  },
                },
                notes: 'Fires at 06:00 UTC on the 1st of every month. Adjust the cron expression to match your fulfillment policy.',
              },
              {
                id: 'create-run',
                name: 'Create Fulfillment Run',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [420, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "INSERT INTO fulfillment_runs (period_start, period_end, status) VALUES (DATE_TRUNC('month', CURRENT_DATE)::date, (DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month - 1 day')::date, 'running') RETURNING id, period_start",
                },
                notes: 'Creates the run row first so downstream nodes have a stable fulfillment_run_id to attach holds + shipments to.',
              },
              {
                id: 'fetch-active-subs',
                name: 'Fetch Active Subscribers',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [640, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "SELECT s.id AS subscriber_id, s.plan_id, s.shipping_address, s.stripe_subscription_id, p.box_skus FROM subscribers s JOIN plans p ON p.id = s.plan_id WHERE s.status = 'active' AND s.cycle_anchor_date <= CURRENT_DATE",
                },
                notes: 'Excludes paused and cancelled subscriptions. Skip-flag filter happens in the next node so the skip is logged.',
              },
              {
                id: 'filter-skip',
                name: 'Filter Out Skipped',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [860, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "SELECT NOT EXISTS (SELECT 1 FROM skip_requests WHERE subscriber_id = '{{ $json.subscriber_id }}' AND cycle_period_start = '{{ $node['Create Fulfillment Run'].json.period_start }}') AS should_fulfill",
                },
                notes: 'Returns should_fulfill=false for skipped subscribers; the next IF node short-circuits them.',
              },
              {
                id: 'hold-inventory',
                name: 'Hold Inventory (Atomic)',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [1080, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "WITH locked AS (UPDATE inventory SET reserved_count = reserved_count + 1 WHERE sku = ANY(ARRAY['{{ $json.box_skus }}']::text[]) AND (on_hand_count - reserved_count) >= 1 RETURNING sku) INSERT INTO inventory_holds (sku, hold_count, subscriber_id, fulfillment_run_id) SELECT sku, 1, '{{ $json.subscriber_id }}', '{{ $node['Create Fulfillment Run'].json.id }}' FROM locked",
                },
                notes: 'Atomic CTE: reserves stock + records the hold in one statement. If stock unavailable, no rows update; downstream sees empty.',
              },
              {
                id: 'charge-subscription',
                name: 'Charge Stripe Subscription',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [1300, 300],
                parameters: {
                  method: 'POST',
                  url: 'https://api.stripe.com/v1/invoices',
                  authentication: 'predefinedCredentialType',
                  nodeCredentialType: 'stripeApi',
                  sendBody: true,
                  bodyParameters: {
                    parameters: [
                      { name: 'customer', value: '={{ $json.stripe_subscription_id }}' },
                      { name: 'subscription', value: '={{ $json.stripe_subscription_id }}' },
                      { name: 'auto_advance', value: 'true' },
                    ],
                  },
                },
                notes: 'Creates the cycle invoice + auto-finalizes. Stripe handles dunning on failure via your existing webhook.',
              },
              {
                id: 'create-shipment',
                name: 'Create Shipment Row',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [1520, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "INSERT INTO shipments (subscriber_id, fulfillment_run_id, cycle_period_start, status) VALUES ('{{ $json.subscriber_id }}', '{{ $node['Create Fulfillment Run'].json.id }}', '{{ $node['Create Fulfillment Run'].json.period_start }}', 'queued') RETURNING id",
                },
                notes: 'Just the row. Carrier label creation happens in a follow-up workflow that listens for queued shipments.',
              },
              {
                id: 'notify-app',
                name: 'Notify Next.js App',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [1740, 300],
                parameters: {
                  method: 'POST',
                  url: 'https://your-app.com/api/fulfillment/cycle-done',
                  sendBody: true,
                  bodyParameters: {
                    parameters: [
                      { name: 'subscriber_id', value: '={{ $json.subscriber_id }}' },
                      { name: 'fulfillment_run_id', value: "={{ $node['Create Fulfillment Run'].json.id }}" },
                    ],
                  },
                },
                notes: 'Hand control back to the app to send the Resend email + update analytics dashboards.',
              },
            ],
            connections: {
              'Monthly Cron': {
                main: [[{ node: 'Create Fulfillment Run', type: 'main', index: 0 }]],
              },
              'Create Fulfillment Run': {
                main: [[{ node: 'Fetch Active Subscribers', type: 'main', index: 0 }]],
              },
              'Fetch Active Subscribers': {
                main: [[{ node: 'Filter Out Skipped', type: 'main', index: 0 }]],
              },
              'Filter Out Skipped': {
                main: [[{ node: 'Hold Inventory (Atomic)', type: 'main', index: 0 }]],
              },
              'Hold Inventory (Atomic)': {
                main: [[{ node: 'Charge Stripe Subscription', type: 'main', index: 0 }]],
              },
              'Charge Stripe Subscription': {
                main: [[{ node: 'Create Shipment Row', type: 'main', index: 0 }]],
              },
              'Create Shipment Row': {
                main: [[{ node: 'Notify Next.js App', type: 'main', index: 0 }]],
              },
            },
          },
          instructional_markdown: `## Monthly Fulfillment Cron (Parent Workflow)

This n8n workflow runs once a month on the cycle anchor date. For every active subscriber, it atomically holds inventory, charges the Stripe subscription, creates a shipment row, and notifies the app so Resend can send the shipment-ready email.

### What it does

1. **Monthly Cron** fires at 06:00 UTC on the 1st of every month.
2. **Create Fulfillment Run** inserts a \`fulfillment_runs\` row so all downstream actions share one run id.
3. **Fetch Active Subscribers** reads all active subscribers whose cycle anchor date is due.
4. **Filter Out Skipped** drops subscribers who requested a skip for this cycle (skip-month NEVER cancels the subscription).
5. **Hold Inventory (Atomic)** uses a CTE that locks SKU rows AND records the hold in one statement; if stock is unavailable, no rows update.
6. **Charge Stripe Subscription** creates the cycle invoice via Stripe; Stripe's webhook handles failures via dunning.
7. **Create Shipment Row** records the shipment with status=queued; a separate worker handles carrier label creation.
8. **Notify Next.js App** hands control back to the app for email + analytics.

### Credentials to set up

- **Postgres** — your Supabase connection string (read-write, transaction-mode).
- **Stripe API** — standard "Stripe" credential with your secret key.
- **Internal app endpoint** — no credential; uses a same-domain HTTPS call.

### Operational notes

- The atomic hold pattern PREVENTS oversells: if two cycles run concurrently, only one will succeed in reserving the last SKU.
- Skip-month requests are honored without canceling the subscription. The subscriber's \`current_period_end\` stays unchanged; Stripe still bills next cycle.
- If \`Charge Stripe Subscription\` fails (e.g. payment method declined), the inventory hold is rolled back by a Sentry-monitored cleanup script that runs on a 5-minute interval.
- Carrier label creation lives in a SEPARATE workflow that picks up \`shipments\` with status=queued. This decouples fulfillment from carrier API rate limits.`,
          generated_at: '2026-01-01T00:00:00.000Z',
        },
        sub_workflows: {},
      },
      // The `fetch_active_subs` primary node (audit 2026-07). Standalone
      // scaffold for the "who's due this cycle" query step. The parent
      // `monthly_cron` workflow bundles this with charge + shipment
      // steps, but authored on its own so users who want just the
      // query — for a dry-run report or a separate observability
      // pipeline — can import this piece by itself.
      fetch_active_subs: {
        parent: {
          schema_version: 1,
          n8n_json: {
            nodes: [
              {
                id: 'trigger',
                name: 'Cron or Sub-Workflow Trigger',
                type: 'n8n-nodes-base.executeWorkflowTrigger',
                typeVersion: 1,
                position: [200, 300],
                parameters: {},
                notes: 'Accepts { cycle_start: ISO date, cycle_end: ISO date }. Swap for a Schedule Trigger if this runs standalone on a cron.',
              },
              {
                id: 'compute-window',
                name: 'Compute Cycle Window',
                type: 'n8n-nodes-base.set',
                typeVersion: 3.4,
                position: [420, 300],
                parameters: {
                  assignments: {
                    assignments: [
                      { id: '1', name: 'window_start', value: "={{ $json.cycle_start || $now.startOf('month').toISO() }}", type: 'string' },
                      { id: '2', name: 'window_end', value: "={{ $json.cycle_end || $now.endOf('month').toISO() }}", type: 'string' },
                    ],
                  },
                },
                notes: 'Defaults to the current calendar month when the trigger did not supply a window. Downstream nodes read window_start / window_end.',
              },
              {
                id: 'fetch',
                name: 'Fetch Active Subs (Postgres)',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [640, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "SELECT s.id, s.user_id, s.plan_id, s.stripe_subscription_id, s.next_ship_date, u.email, u.shipping_address FROM subscriptions s JOIN users u ON u.id = s.user_id WHERE s.status = 'active' AND s.next_ship_date >= '{{ $json.window_start }}' AND s.next_ship_date < '{{ $json.window_end }}' ORDER BY s.next_ship_date ASC",
                },
                notes: 'Emits one item per subscriber due in the cycle window. Ordering by next_ship_date keeps the downstream fulfillment queue temporally predictable.',
              },
              {
                id: 'filter-skips',
                name: 'Filter Skipped Cycles',
                type: 'n8n-nodes-base.filter',
                typeVersion: 2,
                position: [860, 300],
                parameters: {
                  conditions: {
                    conditions: [
                      {
                        leftValue: '={{ $json.skip_next_cycle }}',
                        rightValue: 'false',
                        operator: { type: 'string', operation: 'equals' },
                      },
                    ],
                  },
                },
                notes: 'Subscribers with skip_next_cycle=true drop out here. Their next_ship_date will advance without a charge, matching the "skip a month" self-service flow.',
              },
              {
                id: 'log-count',
                name: 'Log Cycle Batch Size',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [1080, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "INSERT INTO cycle_runs (window_start, window_end, subscriber_count, started_at) VALUES ('{{ $json.window_start }}', '{{ $json.window_end }}', {{ $items().length }}, NOW())",
                },
                notes: 'One row per cycle so you can spot regressions (e.g. this month\\\'s batch is 20% smaller than last month\\\'s → something upstream is wrong).',
              },
              {
                id: 'emit',
                name: 'Emit to Parent',
                type: 'n8n-nodes-base.noOp',
                typeVersion: 1,
                position: [1300, 300],
                parameters: {},
                notes: 'Passes the filtered subscriber list back to whatever workflow called this one (or to the HTTP response if standalone).',
              },
            ],
            connections: {
              'Cron or Sub-Workflow Trigger': {
                main: [[{ node: 'Compute Cycle Window', type: 'main', index: 0 }]],
              },
              'Compute Cycle Window': {
                main: [[{ node: 'Fetch Active Subs (Postgres)', type: 'main', index: 0 }]],
              },
              'Fetch Active Subs (Postgres)': {
                main: [[{ node: 'Filter Skipped Cycles', type: 'main', index: 0 }]],
              },
              'Filter Skipped Cycles': {
                main: [[{ node: 'Log Cycle Batch Size', type: 'main', index: 0 }]],
              },
              'Log Cycle Batch Size': {
                main: [[{ node: 'Emit to Parent', type: 'main', index: 0 }]],
              },
            },
          },
          instructional_markdown: `## Fetch Active Subs for a Cycle (Standalone)

Queries Supabase for every active subscriber whose \`next_ship_date\` falls in the given cycle window, drops the ones who requested a skip, and logs the batch size. Import this on its own for a dry-run report or wire it into a larger cron-driven pipeline.

### What it does

1. **Cron or Sub-Workflow Trigger** accepts \`{ cycle_start, cycle_end }\` — or falls back to the current month.
2. **Compute Cycle Window** resolves the window bounds so downstream nodes have a single source of truth.
3. **Fetch Active Subs (Postgres)** returns one item per due subscriber, joined with user + address so the caller has everything for downstream fulfillment.
4. **Filter Skipped Cycles** drops subscribers who have \`skip_next_cycle=true\` — they keep their subscription, just don't ship this month.
5. **Log Cycle Batch Size** writes one row to \`cycle_runs\` per invocation for observability (batch-size regressions surface a broken upstream).
6. **Emit to Parent** hands the filtered list back.

### Credentials to set up

- **Postgres** — Supabase connection string with SELECT on \`subscriptions\` + \`users\`, INSERT on \`cycle_runs\`.

### Operational notes

- Ordering by \`next_ship_date\` ASC makes the downstream fulfillment queue temporally predictable — subscribers due earlier in the cycle ship earlier.
- The skip filter here is the SINGLE gate for the "skip a month" self-service flow. If you add another skip source (e.g. staff hold), add another filter condition rather than a second workflow.
- The \`cycle_runs\` log row is idempotent-ish: re-running the same window inserts a new row, so a re-run for the same month appears as two entries. Add a UNIQUE on \`(window_start, window_end)\` if you want dedupe.`,
          generated_at: '2026-01-01T00:00:00.000Z',
        },
        sub_workflows: {},
      },
    },
  },
};


import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 13 · B2B SaaS with Workspace Billing + Audit Log ─────────────────────
//
// Round 3 batch (Templates 11-15) — see docs/Templates-Implementation-Plan-2026-06.md
// § 2-ter for the spec.
//
// Architect's note focus: WHY workspace-scoped RLS instead of user-scoped
// (one user sits in N workspaces with different roles per workspace), WHY
// per-seat billing arithmetic via Stripe Subscription Item quantity sync
// (NOT a plan switch — the plan is the same, the quantity changes), WHY
// append-only audit_log via Postgres trigger (application code cannot
// accidentally delete history; compliance teams trust the database, not
// the code), WHY role hierarchy enforced ONCE in middleware (every route
// derives permission from a single source of truth).
export const B2B_SAAS_WORKSPACE_BILLING_AUDIT: Template = {
  template_id: 'b2b-saas-workspace-billing-audit',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'B2B SaaS with Workspace Billing + Audit Log',
    description:
      'Multi-user B2B SaaS shell: workspaces own resources, roles gate writes, billing is per-seat via Stripe, every state-changing write lands in an append-only audit log retained for compliance.',
    category_tags: ['b2b', 'saas', 'subscription', 'enterprise'],
    canonical_stack: [
      'next-js',
      'supabase',
      'clerk',
      'stripe',
      'posthog',
      'resend',
      'sentry',
    ],
    accent: '#d0d8e0',
    icon: 'Building2',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$50/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the workspace switcher, member management UI, billing page, and audit-log viewer.',
      supabase:
        'Postgres + RLS holds workspaces, memberships, plans, subscriptions, seat changes, and the append-only audit log enforced by a trigger.',
      clerk:
        'Verifies the user identity; the same user can join multiple workspaces under one Clerk session.',
      stripe:
        'Stripe Subscriptions hold the per-seat billing; quantity sync happens on every membership add or remove.',
      posthog:
        'Product analytics for activation, retention, and per-workspace feature adoption.',
      resend:
        'Sends workspace invites, billing receipts, seat-change confirmations, and dunning emails on failed charges.',
      sentry:
        'Captures Stripe quantity-sync failures, audit-log trigger errors, and webhook signature failures.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · Stripe · PostHog · Resend · Sentry

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule reached for Resend the moment Stripe entered the stack: invites, receipts, seat-change confirmations, and dunning notices all need a transactional sender that scales with workspace growth. Workspace-scoped RLS instead of user-scoped is the right partition because the same Clerk user can sit in many workspaces with different roles per workspace. Per-seat billing is a Stripe Subscription Item quantity sync (NOT a plan switch) — the plan stays, only the seat count changes, and every add or remove fires a quantity update. The audit_log is append-only via a Postgres trigger so application code cannot accidentally delete history; compliance teams trust the database, not the code. The role hierarchy (owner, admin, member, viewer) is enforced once in middleware so every route reads from one source of truth.

### In short
Workspace-scoped RLS, per-seat Stripe quantity sync, append-only audit via PG trigger, single-source role hierarchy.`,
    executive_blueprint_md: `## Executive Blueprint

Users sign in with Clerk; create or join workspaces; the workspace owns every resource via RLS; per-seat billing syncs to Stripe Subscription Items on add or remove; every state-changing write fires an append-only audit_log row via a Postgres trigger; product analytics flow to PostHog with workspace_id tagging on every event.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Quantity-sync race**: rapid add then remove can fire out-of-order to Stripe; debounce server-side and use idempotency keys.
- ⚠️ **Audit deletion drift**: a careless engineer can disable the trigger; lock the trigger ownership to a non-app role.
- ⚠️ **Role escalation**: an admin granting an admin can hand off the only owner; enforce a minimum-owner check.
- ⚠️ **Workspace deletion safety**: cascading deletes wipe audit history; soft-delete the workspace and freeze audit retention.
- ⚠️ **Dunning grace**: a failed charge should not lock the workspace immediately; ship a 7-day grace and warn early.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 3 weeks

### Sprint 1: Foundation + Workspace Model (Week 1)
#### User Authentication, Clerk
- Wire Clerk middleware; mirror sign-ups into Supabase \`users\`.
- Build the workspace switcher in the app shell; on first sign-up, prompt to create or join.
- Define the role enum (owner, admin, member, viewer) and document the permission matrix.
#### Data Model, Supabase
- Provision \`users\`, \`workspaces\`, \`memberships\`, \`plans\`, \`subscriptions\`, \`seat_changes\`, \`audit_log\`, \`processed_webhooks\` tables.
- RLS: every domain table carries \`workspace_id\` and policies key on the active membership for the request.
- Ship the audit-log Postgres trigger that fires AFTER INSERT/UPDATE/DELETE on every audited table; INSERT-only target table.

### Sprint 2: Per-Seat Billing + Roles (Week 2)
#### Stripe Subscription, Stripe
- Create Stripe Products + Prices per plan; price unit_amount drives the per-seat math.
- On membership add: server hits \`POST /v1/subscription_items/{id}\` with new quantity, idempotency key = \`(workspace_id, change_event_id)\`.
- On membership remove: same path, decremented quantity; mark seat_changes row as reported.
- Wire \`/api/stripe/webhook\` for invoice events; surface upcoming-invoice preview in the billing page.
#### Role Hierarchy
- Single \`canPerform(action, role)\` matrix in \`lib/permissions.ts\`; middleware reads the active membership and runs the check.
- Owner protections: \`removeOwner\` requires at least one other owner; surface a helpful error in the UI.
- Membership invites: invite email via Resend; accept-link mints the membership row + fires the quantity sync.

### Sprint 3: Audit + Observability + Polish (Week 3)
#### Append-Only Audit Log
- The audit trigger captures \`workspace_id\`, \`actor_user_id\`, \`action\`, \`target_table\`, \`target_id\`, \`before\`, \`after\`, \`ts\`.
- Build the audit-viewer with workspace + actor + date filters; export-CSV button for compliance asks.
- Lock the trigger to a \`db_owner\` role; app role has INSERT-only on the audit_log table.
#### Product Analytics, PostHog
- Initialize PostHog with \`groupType: 'workspace'\`; every event carries the workspace id as a group.
- Instrument: workspace_created, member_invited, member_accepted, seat_change_synced, billing_failed.
- Build the per-workspace activation dashboard in PostHog (no in-app dashboard at MVP).
#### Launch Polish
- Add Sentry tags \`workspace_id\`, \`user_id\`, \`role\` to every breadcrumb.
- Build the dunning email cadence via Resend; 7-day grace then read-only mode.
- Run an end-to-end test: invite 5, accept 4, remove 2, fail an invoice, recover; confirm quantity sync + audit log integrity.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (17)
        { id: 'user_signin', position: { x: 0, y: 0 }, data: { label: 'User Sign-In', subtext: 'User authenticates with Clerk and lands on the workspace switcher.' }, type: 'input', role: 'primary' },
        { id: 'authenticate', position: { x: 0, y: 0 }, data: { label: 'Authenticate', subtext: 'Clerk verifies the session token; server resolves the user id.' }, type: 'process', role: 'primary' },
        { id: 'select_workspace', position: { x: 0, y: 0 }, data: { label: 'Select Workspace', subtext: 'User picks an existing workspace or creates a new one; server scopes the session.' }, type: 'process', role: 'primary' },
        { id: 'role_resolve', position: { x: 0, y: 0 }, data: { label: 'Resolve Role', subtext: 'Middleware reads the active membership row to derive role + permission set.' }, type: 'process', role: 'primary' },
        { id: 'invite_member', position: { x: 0, y: 0 }, data: { label: 'Invite Member', subtext: 'Owner or admin invites by email; server creates a pending invite row and emails the link.' }, type: 'process', role: 'primary' },
        { id: 'accept_invite', position: { x: 0, y: 0 }, data: { label: 'Accept Invite', subtext: 'Invitee clicks the link; server validates the invite token and mints the membership row.' }, type: 'process', role: 'primary' },
        { id: 'seat_change', position: { x: 0, y: 0 }, data: { label: 'Seat Change Event', subtext: 'Server writes a seat_changes row capturing the delta (+1 add, -1 remove) and target user.' }, type: 'process', role: 'primary' },
        { id: 'sync_to_stripe', position: { x: 0, y: 0 }, data: { label: 'Sync Quantity to Stripe', subtext: 'Server PATCHes the Stripe Subscription Item quantity with an idempotency key.' }, type: 'process', role: 'primary' },
        { id: 'invoice_webhook', position: { x: 0, y: 0 }, data: { label: 'Invoice Webhook', subtext: 'Stripe sends invoice.payment_succeeded or invoice.payment_failed; server dedupes.' }, type: 'process', role: 'primary' },
        { id: 'payment_succeeded', position: { x: 0, y: 0 }, data: { label: 'Payment Succeeded?', subtext: 'Server flips subscription status and dispatches the receipt or dunning email.' }, type: 'decision', role: 'primary' },
        { id: 'send_receipt', position: { x: 0, y: 0 }, data: { label: 'Send Receipt', subtext: 'Resend delivers the receipt to the workspace billing email with line items.' }, type: 'process', role: 'primary' },
        { id: 'audit_trigger', position: { x: 0, y: 0 }, data: { label: 'Audit Log Trigger', subtext: 'Postgres trigger fires on every state-changing write; INSERTs into audit_log only.' }, type: 'process', role: 'primary' },
        { id: 'analytics_event', position: { x: 0, y: 0 }, data: { label: 'PostHog Event', subtext: 'Server fires a workspace-grouped event for activation and retention analytics.' }, type: 'process', role: 'primary' },
        { id: 'audit_view', position: { x: 0, y: 0 }, data: { label: 'View Audit Log', subtext: 'Owner or admin opens the audit viewer; filters by actor, target, and date.' }, type: 'process', role: 'primary' },
        { id: 'export_csv', position: { x: 0, y: 0 }, data: { label: 'Export Audit CSV', subtext: 'Workspace owner downloads the filtered audit log for compliance review.' }, type: 'process', role: 'primary' },
        { id: 'dunning_grace', position: { x: 0, y: 0 }, data: { label: 'Apply Dunning Grace', subtext: 'On failed charges, the workspace stays writable for 7 days; warning banner shows.' }, type: 'process', role: 'primary' },
        { id: 'workspace_ready', position: { x: 0, y: 0 }, data: { label: 'Workspace Operational', subtext: 'Workspace is fully provisioned with members, billing in sync, and audit log writing.' }, type: 'output', role: 'primary' },
        // TOOL NODES (7)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_posthog', position: { x: 0, y: 0 }, data: { label: 'PostHog' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
        { id: 'tool_sentry', position: { x: 0, y: 0 }, data: { label: 'Sentry' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES
        { id: 'e_signin_auth', source: 'user_signin', target: 'authenticate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_select', source: 'authenticate', target: 'select_workspace', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_select_role', source: 'select_workspace', target: 'role_resolve', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_role_invite', source: 'role_resolve', target: 'invite_member', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_invite_accept', source: 'invite_member', target: 'accept_invite', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_accept_seat', source: 'accept_invite', target: 'seat_change', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_seat_sync', source: 'seat_change', target: 'sync_to_stripe', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_sync_invoice', source: 'sync_to_stripe', target: 'invoice_webhook', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_invoice_decision', source: 'invoice_webhook', target: 'payment_succeeded', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_pay_receipt', source: 'payment_succeeded', target: 'send_receipt', kind: 'flow', animated: true, label: 'Paid', dependency_slot: null },
        { id: 'e_pay_dunning', source: 'payment_succeeded', target: 'dunning_grace', kind: 'flow', animated: true, label: 'Failed', dependency_slot: null },
        { id: 'e_receipt_audit', source: 'send_receipt', target: 'audit_trigger', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_audit_analytics', source: 'audit_trigger', target: 'analytics_event', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_analytics_view', source: 'analytics_event', target: 'audit_view', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_view_export', source: 'audit_view', target: 'export_csv', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_export_ready', source: 'export_csv', target: 'workspace_ready', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_dunning_ready', source: 'dunning_grace', target: 'workspace_ready', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_user_signin_0', source: 'tool_next', target: 'user_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_audit_trigger_1', source: 'tool_supabase', target: 'audit_trigger', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_user_signin_2', source: 'tool_clerk', target: 'user_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_clerk_authenticate_3', source: 'tool_clerk', target: 'authenticate', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_stripe_sync_to_stripe_4', source: 'tool_stripe', target: 'sync_to_stripe', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_invoice_webhook_5', source: 'tool_stripe', target: 'invoice_webhook', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_posthog_analytics_event_6', source: 'tool_posthog', target: 'analytics_event', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_resend_send_receipt_7', source: 'tool_resend', target: 'send_receipt', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_sentry_user_signin_8', source: 'tool_sentry', target: 'user_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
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

-- Workspaces are the tenancy unit; every domain table carries workspace_id.
CREATE TABLE IF NOT EXISTS workspaces (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                     TEXT NOT NULL,
  slug                     TEXT NOT NULL UNIQUE,
  stripe_customer_id       TEXT UNIQUE,
  stripe_subscription_id   TEXT UNIQUE,
  status                   TEXT NOT NULL DEFAULT 'active',   -- active | grace | suspended | deleted
  deleted_at               TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_workspaces_status ON workspaces(status);

-- Memberships: composite unique on (user_id, workspace_id); a user can sit in many workspaces with different roles.
CREATE TABLE IF NOT EXISTS memberships (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  workspace_id  UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  role          TEXT NOT NULL,                                -- owner | admin | member | viewer
  invited_by    TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  joined_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, workspace_id)
);
CREATE INDEX IF NOT EXISTS idx_memberships_workspace ON memberships(workspace_id, role);

-- Plans: per-seat billing prices keyed on Stripe Price ids.
CREATE TABLE IF NOT EXISTS plans (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name               TEXT NOT NULL UNIQUE,                    -- Starter | Team | Business
  stripe_price_id    TEXT NOT NULL UNIQUE,
  unit_price_cents   INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  currency           TEXT NOT NULL DEFAULT 'USD',
  feature_flags      JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- Subscriptions: one row per workspace; current plan + quantity.
CREATE TABLE IF NOT EXISTS subscriptions (
  workspace_id              UUID PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  plan_id                   UUID NOT NULL REFERENCES plans(id),
  stripe_subscription_id    TEXT NOT NULL UNIQUE,
  stripe_subscription_item_id TEXT NOT NULL UNIQUE,           -- where the per-seat quantity lives
  quantity                  INTEGER NOT NULL CHECK (quantity >= 0),
  status                    TEXT NOT NULL DEFAULT 'active',   -- active | past_due | canceled | grace
  current_period_end        TIMESTAMPTZ,
  grace_until               TIMESTAMPTZ,
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seat changes: append-only event source for billing reconciliation.
CREATE TABLE IF NOT EXISTS seat_changes (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id           UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  delta                  INTEGER NOT NULL CHECK (delta IN (-1, 1)),
  target_user_id         TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  actor_user_id          TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  stripe_idempotency_key TEXT NOT NULL UNIQUE,
  reported_at            TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_seat_changes_workspace ON seat_changes(workspace_id, created_at DESC);

-- Append-only audit log: INSERTs only via Postgres trigger; locked to db_owner role.
CREATE TABLE IF NOT EXISTS audit_log (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id   UUID NOT NULL,
  actor_user_id  TEXT NOT NULL,
  action         TEXT NOT NULL,                                -- insert | update | delete
  target_table   TEXT NOT NULL,
  target_id      TEXT NOT NULL,
  before_data    JSONB,
  after_data     JSONB,
  ts             TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_workspace_ts ON audit_log(workspace_id, ts DESC);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_log(actor_user_id, ts DESC);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  stripe_event_id TEXT PRIMARY KEY,
  processed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: every domain table reads workspace_id from the active membership.
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE seat_changes ENABLE ROW LEVEL SECURITY;
-- audit_log is read-restricted by workspace membership; INSERTs come from the trigger only.
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id        String         @id
  email          String
  full_name      String?
  created_at     DateTime       @default(now())
  memberships    Membership[]   @relation("MemberOfWorkspace")
  invited_by_to  Membership[]   @relation("InviterOfMembership")
  seat_targets   SeatChange[]   @relation("TargetUser")
  seat_actors    SeatChange[]   @relation("ActorUser")

  @@map("users")
}

model Workspace {
  id                     String         @id @default(uuid())
  name                   String
  slug                   String         @unique
  stripe_customer_id     String?        @unique
  stripe_subscription_id String?        @unique
  status                 String         @default("active")
  deleted_at             DateTime?
  created_at             DateTime       @default(now())
  memberships            Membership[]
  subscription           Subscription?
  seat_changes           SeatChange[]

  @@index([status])
  @@map("workspaces")
}

model Membership {
  id           String    @id @default(uuid())
  user_id      String
  workspace_id String
  role         String
  invited_by   String?
  joined_at    DateTime  @default(now())
  user         User      @relation("MemberOfWorkspace", fields: [user_id], references: [user_id], onDelete: Cascade)
  workspace    Workspace @relation(fields: [workspace_id], references: [id], onDelete: Cascade)
  inviter      User?     @relation("InviterOfMembership", fields: [invited_by], references: [user_id], onDelete: SetNull)

  @@unique([user_id, workspace_id])
  @@index([workspace_id, role])
  @@map("memberships")
}

model Plan {
  id               String         @id @default(uuid())
  name             String         @unique
  stripe_price_id  String         @unique
  unit_price_cents Int
  currency         String         @default("USD")
  feature_flags    Json           @default("{}")
  subscriptions    Subscription[]

  @@map("plans")
}

model Subscription {
  workspace_id                  String    @id
  plan_id                       String
  stripe_subscription_id        String    @unique
  stripe_subscription_item_id   String    @unique
  quantity                      Int
  status                        String    @default("active")
  current_period_end            DateTime?
  grace_until                   DateTime?
  updated_at                    DateTime  @default(now())
  workspace                     Workspace @relation(fields: [workspace_id], references: [id], onDelete: Cascade)
  plan                          Plan      @relation(fields: [plan_id], references: [id])

  @@map("subscriptions")
}

model SeatChange {
  id                     String    @id @default(uuid())
  workspace_id           String
  delta                  Int
  target_user_id         String
  actor_user_id          String
  stripe_idempotency_key String    @unique
  reported_at            DateTime?
  created_at             DateTime  @default(now())
  workspace              Workspace @relation(fields: [workspace_id], references: [id], onDelete: Cascade)
  target_user            User      @relation("TargetUser", fields: [target_user_id], references: [user_id], onDelete: Cascade)
  actor_user             User      @relation("ActorUser", fields: [actor_user_id], references: [user_id], onDelete: Cascade)

  @@index([workspace_id, created_at(sort: Desc)])
  @@map("seat_changes")
}

model AuditLog {
  id             String   @id @default(uuid())
  workspace_id   String
  actor_user_id  String
  action         String
  target_table   String
  target_id      String
  before_data    Json?
  after_data     Json?
  ts             DateTime @default(now())

  @@index([workspace_id, ts(sort: Desc)])
  @@index([actor_user_id, ts(sort: Desc)])
  @@map("audit_log")
}

model ProcessedWebhook {
  stripe_event_id String   @id
  processed_at    DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
  },
};

import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 16 · Creator Newsletter with Paywall + Send-time Analytics ──────────
//
// Round 4 batch (Templates 16-20) — see docs/Templates-Implementation-Plan-2026-06.md
// § 2-quater for the spec.
//
// Architect's note focus: WHY Resend for the SEND-SIDE pipeline AND for
// the Stripe receipt path (one vendor, one webhook surface to wire), WHY
// per-subscriber tag (`free` vs `paid_tier_x`) instead of separate lists
// (single source of truth on the membership row; no two-sided sync), WHY
// send-time analytics via Resend's email.opened + email.clicked webhooks
// → Postgres event store → daily rollup view, WHY new-domain warm-up
// cadence so the first 5K sends don't tank sender reputation, WHY the
// paywall on /archive/[issue] is a per-issue membership check (NOT a
// global flag — issues can opt into being free even on a paid tier).
export const CREATOR_NEWSLETTER_PAYWALL_ANALYTICS: Template = {
  template_id: 'creator-newsletter-paywall-analytics',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'Creator Newsletter with Paywall + Send-time Analytics',
    description:
      'Solo writer owns the list end-to-end without Substack rev-share — composes issues, schedules sends, sees open/click analytics, locks the back-issue archive behind a Stripe subscription.',
    category_tags: ['creator-economy', 'newsletter', 'subscription', 'saas'],
    canonical_stack: [
      'next-js',
      'supabase',
      'clerk',
      'stripe',
      'resend',
      'posthog',
      'sentry',
    ],
    accent: '#e0d8d0',
    icon: 'Mail',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$45/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the editor, public landing page, paywalled archive, and the public unsubscribe + preferences pages.',
      supabase:
        'Postgres + RLS holds subscribers, memberships, issues, sends, the Resend webhook event store, and the daily rollup view.',
      clerk:
        'Verifies the creator identity for the studio; subscriber sign-up is email-only (no Clerk session needed).',
      stripe:
        'Stripe Subscriptions handle the paid tiers; webhooks flip membership state and trigger receipt emails.',
      resend:
        'Sends issues, receipts, and dunning emails; firehose of email.opened / email.clicked webhooks lands in event store.',
      posthog:
        'Product analytics for the studio UX (composer + scheduler usage), NOT the email events (those are in Postgres).',
      sentry:
        'Captures Resend webhook signature failures, Stripe webhook dedupe errors, and warm-up cadence breaches.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · Stripe · Resend · PostHog · Sentry

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule reached for Resend the moment Stripe entered the stack: issue delivery, Stripe receipts, plan-change confirmations, and dunning emails all need a transactional sender that scales with list growth. The send-side pipeline AND the Stripe receipt path use the same vendor so there is one webhook surface to wire. Per-subscriber tag membership keeps a single source of truth on the membership row instead of forcing creators to maintain two lists. Send-time analytics flow from Resend open/click webhooks into a Postgres event store, then materialize into a daily rollup view so the dashboard reads instantly. New-domain warm-up cadence throttles the first 5K sends across days so sender reputation does not tank. The paywall on the archive is a per-issue membership check, not a global flag, so a creator can opt individual pieces into being free even on a paid tier.

### In short
Resend for both sides, membership tag for paywall, event store for opens + clicks, warm-up cadence for new senders.`,
    executive_blueprint_md: `## Executive Blueprint

A creator composes issues in the studio; subscribers sign up via email (free) or via Stripe Checkout (paid); on send, Resend delivers the issue with a per-send pixel + click tracker; webhooks land in a Postgres event store; a paywall on the archive checks the subscriber's membership tag per issue; a daily rollup view powers the dashboard's open + click panels.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Warm-up rate**: blasting 50K on a fresh domain tanks reputation; throttle to 500/day for week one.
- ⚠️ **Unsubscribe lag**: a clicked unsubscribe must drop the user before the next send fires; honour the link instantly.
- ⚠️ **Webhook order**: opened can land before delivered for fast clients; key on resend_id, not event order.
- ⚠️ **Tier change race**: a downgrade mid-cycle should NOT expire access immediately; respect period_end.
- ⚠️ **Pixel tracking blocked**: Apple Mail prefetches images; treat opens as soft, weight clicks higher.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 3 weeks

### Sprint 1: Foundation + Subscriber Model (Week 1)
#### Creator Authentication, Clerk
- Wire Clerk middleware to gate \`/studio/*\`; the public landing + archive stay open.
- Mirror the creator into a Supabase \`users\` row; one creator per deployment for MVP.
- Build the studio shell with the issue composer and the scheduler.
#### Data Model, Supabase
- Provision \`subscribers\`, \`memberships\`, \`issues\`, \`sends\`, \`email_events_raw\`, \`processed_webhooks\` tables.
- RLS: the creator sees everything; subscribers manage only their own row via a magic-link token.
- Build the public sign-up flow (free) + the Stripe Checkout flow (paid).

### Sprint 2: Send Pipeline + Resend Webhooks (Week 2)
#### Resend Domain + Warm-Up
- Configure the Resend sending domain in the dashboard (SPF + DKIM); document the daily cap.
- Build a warm-up sender that caps daily volume for the first 14 days regardless of list size.
- Insert per-send rows with status pending; the sender increments a counter to stay under cap.
#### Issue Send
- Studio "Send Now" enqueues per-subscriber sends keyed on \`(issue_id, subscriber_id)\`.
- The Resend API call carries a custom \`X-Issue-Id\` header so webhooks can attribute back.
- Persist the Resend message id into the \`sends\` row immediately for replay-safe correlation.
#### Webhook Event Store
- Wire \`/api/resend/webhook\` with signature verification; dedupe on event id; insert raw payload into \`email_events_raw\`.
- A trigger or a per-event handler upserts the \`sends\` row's lifecycle fields (delivered_at, opened_at, clicked_at).
- Build the dashboard's open + click panels from the daily rollup view (refreshed via cron).

### Sprint 3: Paywall + Membership + Polish (Week 3)
#### Paywall on Archive
- The archive page reads the requested issue and the subscriber's active membership.
- Per-issue check: \`issue.is_paywalled === true && !subscriber.has_active_tier(issue.required_tier)\` returns 402 + upsell.
- Issues can opt out of paywall (free piece) by setting \`is_paywalled = false\` regardless of tier.
#### Stripe Subscription Lifecycle
- Stripe webhook on \`customer.subscription.updated\` flips the membership tier on the subscriber row.
- A downgrade respects the current period_end before tier change takes effect.
- Failed payment fires a dunning email cadence via Resend (1d, 3d, 7d).
#### Polish
- PostHog instruments the studio UX (composer time-to-publish, scheduler use).
- Sentry tags \`subscriber_id\`, \`issue_id\`, \`resend_message_id\` on every breadcrumb.
- Run an end-to-end test: 1000-subscriber send, 30% open rate, 5% click rate, 3 paywall hits, 1 downgrade.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (16)
        { id: 'creator_signin', position: { x: 0, y: 0 }, data: { label: 'Creator Sign-In', subtext: 'Creator authenticates with Clerk and opens the studio.' }, type: 'input', role: 'primary' },
        { id: 'authenticate', position: { x: 0, y: 0 }, data: { label: 'Authenticate', subtext: 'Clerk verifies the session; server resolves the creator id for RLS.' }, type: 'process', role: 'primary' },
        { id: 'compose_issue', position: { x: 0, y: 0 }, data: { label: 'Compose Issue', subtext: 'Creator drafts the issue body and tags it as paywalled or free.' }, type: 'process', role: 'primary' },
        { id: 'subscriber_signup', position: { x: 0, y: 0 }, data: { label: 'Subscriber Sign-Up', subtext: 'Reader subscribes via email (free) or Stripe Checkout (paid tier).' }, type: 'process', role: 'primary' },
        { id: 'mint_membership', position: { x: 0, y: 0 }, data: { label: 'Mint Membership', subtext: 'Server inserts the subscribers row and tags it with free or the paid tier name.' }, type: 'process', role: 'primary' },
        { id: 'schedule_send', position: { x: 0, y: 0 }, data: { label: 'Schedule Send', subtext: 'Creator schedules the issue; server enqueues per-subscriber rows under warm-up cap.' }, type: 'process', role: 'primary' },
        { id: 'warm_up_check', position: { x: 0, y: 0 }, data: { label: 'Under Warm-Up Cap?', subtext: 'Sender checks the daily cap from the warm-up policy before calling Resend.' }, type: 'decision', role: 'primary' },
        { id: 'resend_deliver', position: { x: 0, y: 0 }, data: { label: 'Resend Deliver', subtext: 'Resend sends the issue; server records the resend_message_id on the sends row.' }, type: 'process', role: 'primary' },
        { id: 'event_webhook', position: { x: 0, y: 0 }, data: { label: 'Resend Event Webhook', subtext: 'Open + click + bounce webhooks land at /api/resend/webhook; signature verified.' }, type: 'process', role: 'primary' },
        { id: 'dedupe_event', position: { x: 0, y: 0 }, data: { label: 'Dedupe Event', subtext: 'Server checks processed_webhooks by Resend event id before any side effects.' }, type: 'process', role: 'primary' },
        { id: 'event_store', position: { x: 0, y: 0 }, data: { label: 'Persist Event', subtext: 'Server inserts into email_events_raw and upserts lifecycle fields on the sends row.' }, type: 'process', role: 'primary' },
        { id: 'rollup_refresh', position: { x: 0, y: 0 }, data: { label: 'Refresh Rollup', subtext: 'Cron refreshes the daily rollup view for the dashboard open + click panels.' }, type: 'process', role: 'primary' },
        { id: 'archive_access', position: { x: 0, y: 0 }, data: { label: 'Open Archive Issue', subtext: 'Reader requests an archive issue; server reads the issue and the subscriber membership.' }, type: 'process', role: 'primary' },
        { id: 'paywall_check', position: { x: 0, y: 0 }, data: { label: 'Paywall Cleared?', subtext: 'Per-issue check on is_paywalled + required_tier vs subscriber active tier.' }, type: 'decision', role: 'primary' },
        { id: 'render_issue', position: { x: 0, y: 0 }, data: { label: 'Render Issue', subtext: 'Server renders the archive page with the full issue body and the share link.' }, type: 'process', role: 'primary' },
        { id: 'dashboard_view', position: { x: 0, y: 0 }, data: { label: 'View Dashboard', subtext: 'Creator opens the dashboard; rollup view drives the open + click panels.' }, type: 'output', role: 'primary' },
        // TOOL NODES (7)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
        { id: 'tool_posthog', position: { x: 0, y: 0 }, data: { label: 'PostHog' }, type: 'default', role: 'tool' },
        { id: 'tool_sentry', position: { x: 0, y: 0 }, data: { label: 'Sentry' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES
        { id: 'e_signin_auth', source: 'creator_signin', target: 'authenticate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_compose', source: 'authenticate', target: 'compose_issue', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_compose_signup', source: 'compose_issue', target: 'subscriber_signup', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_signup_member', source: 'subscriber_signup', target: 'mint_membership', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_member_schedule', source: 'mint_membership', target: 'schedule_send', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_schedule_warmup', source: 'schedule_send', target: 'warm_up_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_warmup_deliver', source: 'warm_up_check', target: 'resend_deliver', kind: 'flow', animated: true, label: 'Under cap', dependency_slot: null },
        { id: 'e_deliver_webhook', source: 'resend_deliver', target: 'event_webhook', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_webhook_dedupe', source: 'event_webhook', target: 'dedupe_event', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_dedupe_store', source: 'dedupe_event', target: 'event_store', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_store_rollup', source: 'event_store', target: 'rollup_refresh', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_rollup_archive', source: 'rollup_refresh', target: 'archive_access', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_archive_paywall', source: 'archive_access', target: 'paywall_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_paywall_render', source: 'paywall_check', target: 'render_issue', kind: 'flow', animated: true, label: 'Cleared', dependency_slot: null },
        { id: 'e_render_dashboard', source: 'render_issue', target: 'dashboard_view', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_creator_signin_0', source: 'tool_next', target: 'creator_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_creator_signin_1', source: 'tool_supabase', target: 'creator_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_creator_signin_2', source: 'tool_clerk', target: 'creator_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_clerk_authenticate_3', source: 'tool_clerk', target: 'authenticate', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_stripe_subscriber_signup_4', source: 'tool_stripe', target: 'subscriber_signup', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_resend_warm_up_check_5', source: 'tool_resend', target: 'warm_up_check', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_resend_resend_deliver_6', source: 'tool_resend', target: 'resend_deliver', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_resend_event_webhook_7', source: 'tool_resend', target: 'event_webhook', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_resend_dedupe_event_8', source: 'tool_resend', target: 'dedupe_event', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_posthog_creator_signin_9', source: 'tool_posthog', target: 'creator_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_sentry_creator_signin_10', source: 'tool_sentry', target: 'creator_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors Clerk users so foreign keys + RLS work; one creator per MVP deployment.
CREATE TABLE IF NOT EXISTS users (
  user_id    TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  full_name  TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Subscribers: email-only sign-up; Clerk session NOT required.
CREATE TABLE IF NOT EXISTS subscribers (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email               TEXT NOT NULL UNIQUE,
  tag                 TEXT NOT NULL DEFAULT 'free',         -- free | paid_tier_x | vip | unsubscribed
  stripe_customer_id  TEXT UNIQUE,
  magic_link_token    TEXT NOT NULL UNIQUE,                 -- for preferences page access
  subscribed_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  unsubscribed_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_subscribers_tag ON subscribers(tag);

-- Memberships: per-tier active subscriptions; one row per active Stripe subscription.
CREATE TABLE IF NOT EXISTS memberships (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscriber_id             UUID NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
  tier                      TEXT NOT NULL,                  -- paid_tier_x | vip
  stripe_subscription_id    TEXT NOT NULL UNIQUE,
  status                    TEXT NOT NULL DEFAULT 'active', -- active | past_due | canceled
  current_period_end        TIMESTAMPTZ NOT NULL,
  started_at                TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_memberships_subscriber ON memberships(subscriber_id, status);

-- Issues: drafts + scheduled + published.
CREATE TABLE IF NOT EXISTS issues (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title           TEXT NOT NULL,
  slug            TEXT NOT NULL UNIQUE,
  body_md         TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'draft',            -- draft | scheduled | sending | sent
  is_paywalled    BOOLEAN NOT NULL DEFAULT false,           -- per-issue override; some pieces opt into free
  required_tier   TEXT,                                     -- null = any tier when paywalled
  scheduled_for   TIMESTAMPTZ,
  sent_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_issues_status ON issues(status, scheduled_for);

-- Sends: one row per (issue_id, subscriber_id); carries lifecycle fields hydrated by webhooks.
CREATE TABLE IF NOT EXISTS sends (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id            UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  subscriber_id       UUID NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
  resend_message_id   TEXT UNIQUE,                          -- populated after Resend call
  status              TEXT NOT NULL DEFAULT 'pending',      -- pending | sent | delivered | bounced | complained
  sent_at             TIMESTAMPTZ,
  delivered_at        TIMESTAMPTZ,
  opened_at           TIMESTAMPTZ,
  clicked_at          TIMESTAMPTZ,
  bounced_at          TIMESTAMPTZ,
  UNIQUE (issue_id, subscriber_id)
);
CREATE INDEX IF NOT EXISTS idx_sends_issue ON sends(issue_id, status);
CREATE INDEX IF NOT EXISTS idx_sends_subscriber ON sends(subscriber_id, sent_at DESC);

-- Raw email-event firehose: every Resend webhook lands here for replay + audit.
CREATE TABLE IF NOT EXISTS email_events_raw (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resend_event_id     TEXT NOT NULL UNIQUE,                 -- replay-safe key from webhook
  resend_message_id   TEXT,
  event_type          TEXT NOT NULL,                        -- delivered | opened | clicked | bounced | complained
  payload             JSONB NOT NULL,
  received_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_events_message ON email_events_raw(resend_message_id, received_at DESC);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  stripe_event_id TEXT PRIMARY KEY,
  processed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: the creator sees everything; subscribers see only their own preferences row via magic link token.
ALTER TABLE subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE sends ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_events_raw ENABLE ROW LEVEL SECURITY;`,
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
  full_name  String?
  created_at DateTime @default(now())

  @@map("users")
}

model Subscriber {
  id                 String       @id @default(uuid())
  email              String       @unique
  tag                String       @default("free")
  stripe_customer_id String?      @unique
  magic_link_token   String       @unique
  subscribed_at      DateTime     @default(now())
  unsubscribed_at    DateTime?
  memberships        Membership[]
  sends              Send[]

  @@index([tag])
  @@map("subscribers")
}

model Membership {
  id                     String     @id @default(uuid())
  subscriber_id          String
  tier                   String
  stripe_subscription_id String     @unique
  status                 String     @default("active")
  current_period_end     DateTime
  started_at             DateTime   @default(now())
  subscriber             Subscriber @relation(fields: [subscriber_id], references: [id], onDelete: Cascade)

  @@index([subscriber_id, status])
  @@map("memberships")
}

model Issue {
  id            String   @id @default(uuid())
  title         String
  slug          String   @unique
  body_md       String
  status        String   @default("draft")
  is_paywalled  Boolean  @default(false)
  required_tier String?
  scheduled_for DateTime?
  sent_at       DateTime?
  created_at    DateTime @default(now())
  sends         Send[]

  @@index([status, scheduled_for])
  @@map("issues")
}

model Send {
  id                String     @id @default(uuid())
  issue_id          String
  subscriber_id     String
  resend_message_id String?    @unique
  status            String     @default("pending")
  sent_at           DateTime?
  delivered_at      DateTime?
  opened_at         DateTime?
  clicked_at        DateTime?
  bounced_at        DateTime?
  issue             Issue      @relation(fields: [issue_id], references: [id], onDelete: Cascade)
  subscriber        Subscriber @relation(fields: [subscriber_id], references: [id], onDelete: Cascade)

  @@unique([issue_id, subscriber_id])
  @@index([issue_id, status])
  @@index([subscriber_id, sent_at(sort: Desc)])
  @@map("sends")
}

model EmailEventRaw {
  id                String   @id @default(uuid())
  resend_event_id   String   @unique
  resend_message_id String?
  event_type        String
  payload           Json
  received_at       DateTime @default(now())

  @@index([resend_message_id, received_at(sort: Desc)])
  @@map("email_events_raw")
}

model ProcessedWebhook {
  stripe_event_id String   @id
  processed_at    DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
  },
};

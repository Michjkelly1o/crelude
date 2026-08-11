import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 19 · Bookings + Scheduling SaaS (Calendly-shape) ────────────────────
//
// Round 4 batch (Templates 16-20) — see docs/Templates-Implementation-Plan-2026-06.md
// § 2-quater for the spec.
//
// Architect's note focus: WHY server-side availability computation (not
// pre-materialized slots — recurring rules + exceptions + buffer logic +
// multi-host capacity multiply combinatorially), WHY inventory-style HOLD
// pattern (15-minute hold the moment the booker hits checkout; released
// if they don't pay), WHY group bookings with capacity + waitlist
// (waitlist promotes via Postgres trigger when a paid attendee cancels),
// WHY Stripe refund cadence keyed on cancellation lead time (>24h: full,
// 2h-24h: 50%, <2h: no refund).
export const BOOKINGS_SCHEDULING_SAAS: Template = {
  template_id: 'bookings-scheduling-saas',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'Bookings + Scheduling SaaS',
    description:
      'Coaches, clinics, tutors sell time-slots — recurring availability rules; payment-gated booking; group sessions with waitlist; lead-time refund policy.',
    category_tags: ['scheduling', 'saas', 'client-tool', 'subscription'],
    canonical_stack: [
      'next-js',
      'supabase',
      'clerk',
      'stripe',
      'resend',
      'posthog',
      'sentry',
    ],
    accent: '#c8e0d8',
    icon: 'CalendarClock',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$45/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the host studio, public booking page, attendee dashboard, and the Stripe webhook handler.',
      supabase:
        'Postgres + RLS holds hosts, availability rules, bookings, group sessions, waitlist, no-show events, and the cancellation policy.',
      clerk:
        'Verifies host identity for the studio; attendees can book without a Clerk account via email + magic link.',
      stripe:
        'Stripe Checkout collects payment at booking time; refunds fire via Refund API per cancellation policy.',
      resend:
        'Sends confirmation, reminder, waitlist-promoted, refund-issued, and no-show notification emails.',
      posthog:
        'Tracks booking funnel: views → slot selection → checkout → confirmed; identifies drop-off slots.',
      sentry:
        'Captures availability computation errors, Stripe webhook failures, and waitlist trigger failures.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · Stripe · Resend · PostHog · Sentry

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule reached for Resend the moment Stripe entered the stack: booking confirmations, reminders, waitlist promotions, refund notices, and no-show emails all need transactional delivery. Server-side availability computation beats pre-materialized slots because recurring rules + exceptions + buffer logic + multi-host capacity multiply combinatorially; computing slots at request time keeps the database lean and the host-changing-their-schedule path simple. The 15-minute inventory hold on checkout mirrors Template 9's subscription-box pattern repurposed for one-shot bookings: book one minute before someone else, and they fail before payment instead of after. Group bookings layer capacity + waitlist on top; promotion happens via a Postgres trigger on attendee cancellation. Refund cadence keyed on cancellation lead time (>24h full, 2h-24h half, <2h none) is policy-as-data on the host row so each host configures their own rules.

### In short
Compute availability at request time, hold inventory on checkout, waitlist via PG trigger, refund cadence as host-config.`,
    executive_blueprint_md: `## Executive Blueprint

A host configures availability rules + buffers + cancellation policy; a guest browses the public booking page; clicks a slot; server takes a 15-minute hold; Stripe Checkout collects payment; webhook flips the booking to confirmed and releases the hold against the sale; cancellations within the lead-time policy fire Stripe refunds; group session cancellations promote the next waitlist entry via a Postgres trigger.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Timezone correctness**: host says 9am in their tz; renderer must show guest's tz; never mix.
- ⚠️ **Buffer overlap**: back-to-back slots without buffers violate the rule; reject at availability compute time.
- ⚠️ **Hold expiration race**: hold expires the instant payment lands; check on webhook before releasing.
- ⚠️ **Waitlist promotion notification**: promoted attendee must receive AND have a window to confirm; ship a 15-min window.
- ⚠️ **No-show webhook ambiguity**: a no-show is a host-asserted event; document the auditability requirement.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 3 weeks

### Sprint 1: Foundation + Availability Model (Week 1)
#### Host Authentication, Clerk
- Wire Clerk middleware to gate \`/studio/*\`; the public booking page stays open.
- Mirror sign-ups into Supabase \`users\`; one host per Clerk session for MVP.
- Build the studio scaffold: availability rules editor, sessions list, bookings list.
#### Data Model, Supabase
- Provision \`users\`, \`hosts\`, \`availability_rules\`, \`bookings\`, \`group_sessions\`, \`waitlist\`, \`no_show_events\`, \`cancellation_policy\`, \`processed_webhooks\` tables.
- RLS: hosts see only their bookings + sessions; attendees see only their own bookings via magic link.
- Build the availability-rules editor: weekly recurring + per-date exceptions + slot duration + buffer.

### Sprint 2: Availability Compute + Booking Flow (Week 2)
#### Server-Side Availability
- Endpoint \`GET /api/availability?host_id=X&date=Y\` computes slots from rules + exceptions + buffers + existing bookings.
- Apply the multi-host capacity multiplier when a session has more than one host.
- Cache the result for 60 seconds per host to absorb refresh storms.
#### Booking with Inventory Hold
- Guest clicks a slot; server immediately writes a \`bookings\` row with status \`held\` + \`held_until = now() + 15m\`.
- Redirect to Stripe Checkout with the booking id as client_reference_id.
- Cron job releases bookings whose hold expired and status is still \`held\`.
#### Confirm on Webhook
- Stripe webhook on \`checkout.session.completed\` flips status to \`confirmed\`, sets \`paid_at\`.
- Send confirmation email via Resend with the .ics calendar attachment.
- Send a reminder email 24h before the slot via a scheduled Resend send.

### Sprint 3: Groups + Waitlist + Cancellation Policy (Week 3)
#### Group Sessions + Waitlist
- Group session row carries \`capacity\`; bookings count against capacity via a check at hold time.
- When capacity is full, additional requests land in \`waitlist\` instead.
- Postgres trigger: on \`bookings\` cancellation, promote the next waitlist entry to \`held\` for 15 minutes; email the promoted attendee.
#### Cancellation + Refund Policy
- Per-host \`cancellation_policy\` row: lead-time buckets + refund pct each.
- On cancel, server computes lead time and refund pct; calls Stripe Refund API.
- Insert no_show_event when host marks attendee no-show; no refund regardless of lead time.
#### Polish
- PostHog tracks the booking funnel; surface conversion per slot.
- Sentry tags \`host_id\`, \`booking_id\`, \`session_id\` on every breadcrumb.
- End-to-end test: 50 concurrent bookers for a 10-capacity group session; 10 confirm, 40 land on waitlist, 1 cancels, 1 waitlist promotes.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (17)
        { id: 'host_signin', position: { x: 0, y: 0 }, data: { label: 'Host Sign-In', subtext: 'Host authenticates with Clerk and opens the studio.' }, type: 'input', role: 'primary' },
        { id: 'authenticate', position: { x: 0, y: 0 }, data: { label: 'Authenticate', subtext: 'Clerk verifies the session; server resolves the host id for RLS.' }, type: 'process', role: 'primary' },
        { id: 'configure_rules', position: { x: 0, y: 0 }, data: { label: 'Configure Rules', subtext: 'Host edits weekly recurring availability + per-date exceptions + slot duration + buffer.' }, type: 'process', role: 'primary' },
        { id: 'configure_policy', position: { x: 0, y: 0 }, data: { label: 'Configure Refund Policy', subtext: 'Host sets lead-time refund cadence; policy stored per host on cancellation_policy row.' }, type: 'process', role: 'primary' },
        { id: 'guest_browses', position: { x: 0, y: 0 }, data: { label: 'Guest Browses', subtext: 'Guest opens the public booking page; client picks a date for the host.' }, type: 'process', role: 'primary' },
        { id: 'compute_availability', position: { x: 0, y: 0 }, data: { label: 'Compute Availability', subtext: 'Server computes free slots from rules + exceptions + buffers + existing bookings.' }, type: 'process', role: 'primary' },
        { id: 'select_slot', position: { x: 0, y: 0 }, data: { label: 'Select Slot', subtext: 'Guest picks a slot; server checks capacity for group sessions before any write.' }, type: 'process', role: 'primary' },
        { id: 'capacity_check', position: { x: 0, y: 0 }, data: { label: 'Capacity Available?', subtext: 'For group sessions, server checks attendees_count vs capacity before holding.' }, type: 'decision', role: 'primary' },
        { id: 'take_hold', position: { x: 0, y: 0 }, data: { label: 'Take 15min Hold', subtext: 'Server writes a bookings row with status held and held_until = now() + 15m.' }, type: 'process', role: 'primary' },
        { id: 'stripe_checkout', position: { x: 0, y: 0 }, data: { label: 'Stripe Checkout', subtext: 'Stripe Checkout collects payment; client_reference_id carries the booking id.' }, type: 'process', role: 'primary' },
        { id: 'payment_webhook', position: { x: 0, y: 0 }, data: { label: 'Payment Webhook', subtext: 'Stripe checkout.session.completed; server dedupes on processed_webhooks.' }, type: 'process', role: 'primary' },
        { id: 'confirm_booking', position: { x: 0, y: 0 }, data: { label: 'Confirm Booking', subtext: 'Server flips bookings.status to confirmed; sets paid_at; cancels hold release.' }, type: 'process', role: 'primary' },
        { id: 'send_confirmation', position: { x: 0, y: 0 }, data: { label: 'Send Confirmation', subtext: 'Resend delivers the confirmation email with the .ics calendar attachment.' }, type: 'process', role: 'primary' },
        { id: 'remind_24h', position: { x: 0, y: 0 }, data: { label: 'Send 24h Reminder', subtext: 'Scheduled Resend send 24 hours before the slot; reduces no-shows.' }, type: 'process', role: 'primary' },
        { id: 'cancel_or_attend', position: { x: 0, y: 0 }, data: { label: 'Cancel or Attend', subtext: 'Guest may cancel from the booking page; otherwise the host marks attended or no-show.' }, type: 'process', role: 'primary' },
        { id: 'refund_compute', position: { x: 0, y: 0 }, data: { label: 'Compute Refund', subtext: 'Server reads the host policy; computes refund pct from cancellation lead time.' }, type: 'process', role: 'primary' },
        { id: 'session_complete', position: { x: 0, y: 0 }, data: { label: 'Session Complete', subtext: 'Booking moves to completed status; analytics rolls into the host dashboard.' }, type: 'output', role: 'primary' },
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
        { id: 'e_signin_auth', source: 'host_signin', target: 'authenticate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_rules', source: 'authenticate', target: 'configure_rules', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_rules_policy', source: 'configure_rules', target: 'configure_policy', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_policy_browse', source: 'configure_policy', target: 'guest_browses', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_browse_compute', source: 'guest_browses', target: 'compute_availability', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_compute_select', source: 'compute_availability', target: 'select_slot', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_select_capacity', source: 'select_slot', target: 'capacity_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_capacity_hold', source: 'capacity_check', target: 'take_hold', kind: 'flow', animated: true, label: 'Available', dependency_slot: null },
        { id: 'e_hold_checkout', source: 'take_hold', target: 'stripe_checkout', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_checkout_webhook', source: 'stripe_checkout', target: 'payment_webhook', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_webhook_confirm', source: 'payment_webhook', target: 'confirm_booking', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_confirm_send', source: 'confirm_booking', target: 'send_confirmation', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_send_remind', source: 'send_confirmation', target: 'remind_24h', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_remind_outcome', source: 'remind_24h', target: 'cancel_or_attend', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_outcome_refund', source: 'cancel_or_attend', target: 'refund_compute', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_refund_complete', source: 'refund_compute', target: 'session_complete', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_host_signin_0', source: 'tool_next', target: 'host_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_host_signin_1', source: 'tool_supabase', target: 'host_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_host_signin_2', source: 'tool_clerk', target: 'host_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_clerk_authenticate_3', source: 'tool_clerk', target: 'authenticate', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_stripe_stripe_checkout_4', source: 'tool_stripe', target: 'stripe_checkout', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_payment_webhook_5', source: 'tool_stripe', target: 'payment_webhook', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_resend_send_confirmation_6', source: 'tool_resend', target: 'send_confirmation', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_resend_remind_24h_7', source: 'tool_resend', target: 'remind_24h', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_posthog_host_signin_8', source: 'tool_posthog', target: 'host_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_sentry_host_signin_9', source: 'tool_sentry', target: 'host_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors Clerk users so foreign keys + RLS work; host-side identity.
CREATE TABLE IF NOT EXISTS users (
  user_id    TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  full_name  TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Hosts: extends user with timezone + booking-page slug + Stripe Connect (optional future).
CREATE TABLE IF NOT EXISTS hosts (
  user_id        TEXT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
  display_name   TEXT NOT NULL,
  slug           TEXT NOT NULL UNIQUE,
  timezone       TEXT NOT NULL DEFAULT 'UTC',
  default_currency TEXT NOT NULL DEFAULT 'USD',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Availability rules: weekly recurring or per-date exception.
CREATE TABLE IF NOT EXISTS availability_rules (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_user_id    TEXT NOT NULL REFERENCES hosts(user_id) ON DELETE CASCADE,
  kind            TEXT NOT NULL,                              -- recurring | exception
  weekday         INTEGER CHECK (weekday BETWEEN 0 AND 6),    -- 0 = Sunday; null on exception
  date            DATE,                                       -- non-null only on exception
  start_time      TIME NOT NULL,
  end_time        TIME NOT NULL,
  buffer_minutes  INTEGER NOT NULL DEFAULT 0,
  is_blocked      BOOLEAN NOT NULL DEFAULT false,             -- exception only: true means OOO
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rules_host_kind ON availability_rules(host_user_id, kind);

-- Group sessions: a row for sessions with capacity > 1; one-on-one bookings can skip this table.
CREATE TABLE IF NOT EXISTS group_sessions (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_user_id       TEXT NOT NULL REFERENCES hosts(user_id) ON DELETE CASCADE,
  name               TEXT NOT NULL,
  description        TEXT,
  duration_minutes   INTEGER NOT NULL CHECK (duration_minutes > 0),
  capacity           INTEGER NOT NULL CHECK (capacity > 0),
  price_cents        INTEGER NOT NULL CHECK (price_cents >= 0),
  currency           TEXT NOT NULL DEFAULT 'USD',
  stripe_price_id    TEXT UNIQUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Bookings: one row per attendee-slot pair; tracks the held → confirmed lifecycle.
CREATE TABLE IF NOT EXISTS bookings (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_user_id             TEXT NOT NULL REFERENCES hosts(user_id) ON DELETE CASCADE,
  group_session_id         UUID REFERENCES group_sessions(id) ON DELETE SET NULL,
  attendee_email           TEXT NOT NULL,
  attendee_name            TEXT,
  starts_at                TIMESTAMPTZ NOT NULL,
  ends_at                  TIMESTAMPTZ NOT NULL,
  status                   TEXT NOT NULL DEFAULT 'held',     -- held | confirmed | cancelled | no_show | completed
  held_until               TIMESTAMPTZ,
  stripe_payment_intent_id TEXT UNIQUE,
  amount_cents             INTEGER NOT NULL,
  paid_at                  TIMESTAMPTZ,
  cancelled_at             TIMESTAMPTZ,
  refund_cents             INTEGER NOT NULL DEFAULT 0,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bookings_host_starts ON bookings(host_user_id, starts_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_session ON bookings(group_session_id, status) WHERE group_session_id IS NOT NULL;

-- Waitlist: rows when a group session is at capacity; promoted by trigger on cancellation.
CREATE TABLE IF NOT EXISTS waitlist (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_session_id  UUID NOT NULL REFERENCES group_sessions(id) ON DELETE CASCADE,
  attendee_email    TEXT NOT NULL,
  attendee_name     TEXT,
  joined_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  promoted_at       TIMESTAMPTZ,
  expired_at        TIMESTAMPTZ                                -- 15min promote window
);
CREATE INDEX IF NOT EXISTS idx_waitlist_session ON waitlist(group_session_id, joined_at);

-- No-show events: append-only; host-asserted; recorded for analytics + dispute trail.
CREATE TABLE IF NOT EXISTS no_show_events (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id     UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  asserted_by    TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  asserted_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  note           TEXT
);

-- Cancellation policy: per-host bucketed refund pct based on cancellation lead time.
CREATE TABLE IF NOT EXISTS cancellation_policy (
  host_user_id          TEXT PRIMARY KEY REFERENCES hosts(user_id) ON DELETE CASCADE,
  refund_full_hours     INTEGER NOT NULL DEFAULT 24,
  refund_half_hours     INTEGER NOT NULL DEFAULT 2,
  refund_full_pct       INTEGER NOT NULL DEFAULT 100 CHECK (refund_full_pct BETWEEN 0 AND 100),
  refund_half_pct       INTEGER NOT NULL DEFAULT 50 CHECK (refund_half_pct BETWEEN 0 AND 100),
  refund_late_pct       INTEGER NOT NULL DEFAULT 0 CHECK (refund_late_pct BETWEEN 0 AND 100)
);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  stripe_event_id TEXT PRIMARY KEY,
  processed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: hosts see only their bookings + sessions; attendees see their own bookings via magic link.
ALTER TABLE hosts ENABLE ROW LEVEL SECURITY;
ALTER TABLE availability_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE group_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE waitlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE no_show_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE cancellation_policy ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id    String  @id
  email      String
  full_name  String?
  created_at DateTime @default(now())
  host       Host?
  no_show_events NoShowEvent[]

  @@map("users")
}

model Host {
  user_id             String              @id
  display_name        String
  slug                String              @unique
  timezone            String              @default("UTC")
  default_currency    String              @default("USD")
  created_at          DateTime            @default(now())
  user                User                @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  availability_rules  AvailabilityRule[]
  group_sessions      GroupSession[]
  bookings            Booking[]
  cancellation_policy CancellationPolicy?

  @@map("hosts")
}

model AvailabilityRule {
  id             String   @id @default(uuid())
  host_user_id   String
  kind           String
  weekday        Int?
  date           DateTime? @db.Date
  start_time     DateTime @db.Time
  end_time       DateTime @db.Time
  buffer_minutes Int      @default(0)
  is_blocked     Boolean  @default(false)
  created_at     DateTime @default(now())
  host           Host     @relation(fields: [host_user_id], references: [user_id], onDelete: Cascade)

  @@index([host_user_id, kind])
  @@map("availability_rules")
}

model GroupSession {
  id               String     @id @default(uuid())
  host_user_id     String
  name             String
  description      String?
  duration_minutes Int
  capacity         Int
  price_cents      Int
  currency         String     @default("USD")
  stripe_price_id  String?    @unique
  created_at       DateTime   @default(now())
  host             Host       @relation(fields: [host_user_id], references: [user_id], onDelete: Cascade)
  bookings         Booking[]
  waitlist         Waitlist[]

  @@map("group_sessions")
}

model Booking {
  id                       String         @id @default(uuid())
  host_user_id             String
  group_session_id         String?
  attendee_email           String
  attendee_name            String?
  starts_at                DateTime
  ends_at                  DateTime
  status                   String         @default("held")
  held_until               DateTime?
  stripe_payment_intent_id String?        @unique
  amount_cents             Int
  paid_at                  DateTime?
  cancelled_at             DateTime?
  refund_cents             Int            @default(0)
  created_at               DateTime       @default(now())
  host                     Host           @relation(fields: [host_user_id], references: [user_id], onDelete: Cascade)
  group_session            GroupSession?  @relation(fields: [group_session_id], references: [id], onDelete: SetNull)
  no_show                  NoShowEvent?

  @@index([host_user_id, starts_at(sort: Desc)])
  @@index([status])
  @@map("bookings")
}

model Waitlist {
  id                String       @id @default(uuid())
  group_session_id  String
  attendee_email    String
  attendee_name     String?
  joined_at         DateTime     @default(now())
  promoted_at       DateTime?
  expired_at        DateTime?
  group_session     GroupSession @relation(fields: [group_session_id], references: [id], onDelete: Cascade)

  @@index([group_session_id, joined_at])
  @@map("waitlist")
}

model NoShowEvent {
  id          String  @id @default(uuid())
  booking_id  String  @unique
  asserted_by String
  asserted_at DateTime @default(now())
  note        String?
  booking     Booking @relation(fields: [booking_id], references: [id], onDelete: Cascade)
  asserter    User    @relation(fields: [asserted_by], references: [user_id], onDelete: Cascade)

  @@map("no_show_events")
}

model CancellationPolicy {
  host_user_id        String  @id
  refund_full_hours   Int     @default(24)
  refund_half_hours   Int     @default(2)
  refund_full_pct     Int     @default(100)
  refund_half_pct     Int     @default(50)
  refund_late_pct     Int     @default(0)
  host                Host    @relation(fields: [host_user_id], references: [user_id], onDelete: Cascade)

  @@map("cancellation_policy")
}

model ProcessedWebhook {
  stripe_event_id String   @id
  processed_at    DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
  },
};

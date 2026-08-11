import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 10 · Event Ticketing with QR Code Access Control ─────────────────────
//
// 2026-06 template refresh — Template 10 of the extended 10 (FINAL).
// See docs/Templates-Implementation-Plan-2026-06.md § 2-bis for the spec.
//
// Architect's note focus: WHY server-signed JWT QR codes over raw UUIDs
// (offline-validatable + tamper-proof + revocable via secret rotation),
// WHY single-use enforcement via Supabase row-level lock at scan time
// (atomic update prevents double-entry under concurrent scans), WHY
// per-event capacity ceiling enforced at checkout not scan (oversells at
// the door are unfair; reject the sale, not the scan).
export const EVENT_TICKETING_QR_ACCESS: Template = {
  template_id: 'event-ticketing-qr-access',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'Event Ticketing with QR Code Access Control',
    description:
      'Organizers sell tickets via Stripe; attendees get signed-JWT QR codes; on-site scanners validate offline-first with single-use enforcement.',
    category_tags: ['events', 'commerce', 'saas', 'b2b'],
    canonical_stack: ['next-js', 'supabase', 'clerk', 'stripe', 'cloudflare-r2', 'resend', 'sentry'],
    accent: '#e3d8d0',
    icon: 'Ticket',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$40/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the event editor, checkout pages, ticket PDF generator, and scanner web app.',
      'supabase':
        'Postgres + RLS holds events, ticket tiers, tickets, transfers, and scan event log.',
      'clerk':
        'Verifies organizer identity (event editor) and attendee identity (ticket transfers).',
      'stripe':
        'Stripe Checkout collects ticket payments; per-tier inventory cap enforced at checkout.',
      'cloudflare-r2':
        'Hosts ticket PDFs (signed-JWT QR + branded design) with short-lived presigned URLs.',
      'resend':
        'Sends ticket-delivery, transfer-confirmation, and event-reminder emails to attendees.',
      'sentry':
        'Captures scanner offline-sync conflicts, Stripe webhook failures, and JWT verify errors.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · Stripe · Cloudflare R2 · Resend · Sentry

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule reached for Resend the moment Stripe Checkout entered the stack: ticket delivery, transfer confirmation, refund notice, and event-reminder emails all need a transactional sender that scales with ticket-sale spikes. Server-signed JWTs over UUIDs for offline-validatable tamper-proof tickets. Supabase row-level lock at scan time blocks double-entry. Capacity enforced at checkout not scan to prevent over-sells.

### In short
JWTs for tamper-proof tickets, row-level lock for single-use, capacity at checkout for fairness.`,
    executive_blueprint_md: `## Executive Blueprint

Organizers sell tickets via Stripe; attendees get signed-JWT QR codes in R2-hosted PDFs; on-site scanners validate offline-first; single-use enforced via Supabase row lock; transfer chain audit prevents resale fraud.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Scanner offline sync**: scanners may double-admit while offline; sync within seconds.
- ⚠️ **JWT secret rotation**: rotating breaks all in-flight tickets; ship dual-key validation.
- ⚠️ **Transfer race**: buyer transfers AND tries to use; row lock at scan blocks both.
- ⚠️ **Refund void**: refunded tickets must invalidate before resale; flag in tickets row.
- ⚠️ **Capacity at checkout**: enforce at purchase not scan; oversell at door is unfair.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 3 weeks

### Sprint 1: Foundation + Event Model (Week 1)
#### User Authentication, Clerk
- Wire Clerk middleware to gate \`/organizer/*\` and \`/attendee/*\` routes.
- Mirror new sign-ups into a Supabase \`users\` row on first request.
- Build the organizer onboarding flow.
#### Data Model, Supabase
- Provision \`users\`, \`events\`, \`ticket_tiers\`, \`tickets\`, \`ticket_transfers\`, \`scan_events\`, \`processed_webhooks\` tables.
- RLS policies: organizers see their event data, attendees see their own tickets.
- Provision a server-side JWT signing secret per event (\`events.jwt_secret\` + \`events.prev_jwt_secret\` for dual-key validation).

### Sprint 2: Tickets + JWT Signing (Week 2)
#### Checkout + Mint, Stripe
- Build the public event page with tier picker; capacity check before Stripe Checkout.
- Wire \`/api/stripe/webhook\` with idempotency dedupe; on \`checkout.session.completed\`:
  - Decrement \`ticket_tiers.inventory_count\` atomically.
  - Insert \`tickets\` rows (one per quantity) with status=issued.
- Mint signed JWT per ticket: payload = \`{ ticket_id, event_id, exp, jti }\`; sign with event's current secret.
#### Branded PDF, Cloudflare R2
- Render the PDF with embedded QR encoding the JWT; brand with event title + venue.
- Upload to R2 under \`r2://events/{event_id}/tickets/{ticket_id}.pdf\`.
- Send via Resend with a short-lived presigned download URL.

### Sprint 3: Scanner App + Polish (Week 3)
#### Scanner Web App
- Build a Next.js PWA scanner that runs offline-first; the JWT signature is verifiable client-side with the event public key.
- On scan, the app immediately marks the QR as "tentatively admitted" locally.
- Background-sync to \`/api/scan\` once online: atomic row-level lock on the \`tickets\` row.
#### Single-Use Lock + Audit
- The server route does \`UPDATE tickets SET status = 'used', used_at = NOW() WHERE id = ? AND status = 'issued' RETURNING id\`.
- A returned row = admitted; no row = duplicate, rejected, log to \`scan_events\`.
- Build the organizer dashboard: live attendance count, scan throughput, rejected JWT log.
#### Launch Polish
- Add Sentry tags \`event_id\`, \`ticket_id\`, \`scanner_id\` to every breadcrumb.
- Build the transfer flow: attendees can transfer tickets; transfer chain is an append-only audit log.
- Run an end-to-end stress test: 500 tickets sold + scanned within 30 minutes; verify no double-admits.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (16) — organizer creates → buyer purchases → ticket minted → scanner admits
        { id: 'organizer_create_event', position: { x: 0, y: 0 }, data: { label: 'Create Event', subtext: 'Organizer drafts the event with date, venue, tier prices, and per-tier capacity caps.' }, type: 'input', role: 'primary' },
        { id: 'organizer_auth', position: { x: 0, y: 0 }, data: { label: 'Organizer Auth', subtext: 'Clerk verifies the organizer session and exposes the user id used for event ownership.' }, type: 'process', role: 'primary' },
        { id: 'publish_event', position: { x: 0, y: 0 }, data: { label: 'Publish Event', subtext: 'Event flips to public; tier inventory locks for sale; buyer landing page goes live.' }, type: 'process', role: 'primary' },
        { id: 'buyer_select_tier', position: { x: 0, y: 0 }, data: { label: 'Buyer Picks Tier', subtext: 'Buyer picks a tier and ticket quantity on the public event page.' }, type: 'process', role: 'primary' },
        { id: 'capacity_check', position: { x: 0, y: 0 }, data: { label: 'Capacity Available?', subtext: 'Server reads remaining tier inventory; rejects when buyer quantity exceeds available.' }, type: 'decision', role: 'primary' },
        { id: 'stripe_checkout', position: { x: 0, y: 0 }, data: { label: 'Stripe Checkout', subtext: 'Stripe Checkout collects payment; per-event capacity is held by the session metadata.' }, type: 'process', role: 'primary' },
        { id: 'payment_webhook', position: { x: 0, y: 0 }, data: { label: 'Payment Webhook', subtext: 'Stripe checkout.session.completed webhook hits the Next.js handler with session payload.' }, type: 'process', role: 'primary' },
        { id: 'dedupe_webhook', position: { x: 0, y: 0 }, data: { label: 'Webhook Dedupe', subtext: 'Server checks processed_webhooks by Stripe event id; aborts if already handled.' }, type: 'process', role: 'primary' },
        { id: 'mint_ticket', position: { x: 0, y: 0 }, data: { label: 'Mint Ticket Row', subtext: 'Insert tickets row with event id, tier, buyer, attendee fields, and a unique jti claim.' }, type: 'process', role: 'primary' },
        { id: 'sign_jwt', position: { x: 0, y: 0 }, data: { label: 'Sign JWT', subtext: 'Server signs JWT with ticket id, event id, exp claim, and jti using the event secret.' }, type: 'process', role: 'primary' },
        { id: 'render_pdf_to_r2', position: { x: 0, y: 0 }, data: { label: 'Render PDF to R2', subtext: 'Server renders the branded PDF with the embedded JWT QR code; uploads to R2.' }, type: 'process', role: 'primary' },
        { id: 'email_ticket', position: { x: 0, y: 0 }, data: { label: 'Email Ticket', subtext: 'Resend sends the ticket-delivery email with the R2 presigned PDF link and event details.' }, type: 'process', role: 'primary' },
        { id: 'scan_at_door', position: { x: 0, y: 0 }, data: { label: 'Scan at Door', subtext: 'Scanner reads QR; the offline PWA verifies the JWT signature before hitting the network.' }, type: 'process', role: 'primary' },
        { id: 'row_lock_validate', position: { x: 0, y: 0 }, data: { label: 'Row-Lock Single-Use', subtext: 'Server atomically locks the tickets row; flips status to used in one transaction.' }, type: 'process', role: 'primary' },
        { id: 'mark_attended', position: { x: 0, y: 0 }, data: { label: 'Mark Attended', subtext: 'Insert a scan_events log entry with ticket id, scanner id, and scanned_at timestamp.' }, type: 'process', role: 'primary' },
        { id: 'event_complete', position: { x: 0, y: 0 }, data: { label: 'Attendee Enters', subtext: 'Dashboard shows live attendance count, scan throughput, and any rejected JWT attempts.' }, type: 'output', role: 'primary' },
        // TOOL NODES (7)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_r2', position: { x: 0, y: 0 }, data: { label: 'Cloudflare R2' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
        { id: 'tool_sentry', position: { x: 0, y: 0 }, data: { label: 'Sentry' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES — organizer → buyer → ticket → scan, one capacity decision
        { id: 'e_create_auth', source: 'organizer_create_event', target: 'organizer_auth', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_publish', source: 'organizer_auth', target: 'publish_event', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_publish_tier', source: 'publish_event', target: 'buyer_select_tier', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_tier_capacity', source: 'buyer_select_tier', target: 'capacity_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_capacity_checkout', source: 'capacity_check', target: 'stripe_checkout', kind: 'flow', animated: true, label: 'Available', dependency_slot: null },
        { id: 'e_checkout_webhook', source: 'stripe_checkout', target: 'payment_webhook', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_webhook_dedupe', source: 'payment_webhook', target: 'dedupe_webhook', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_dedupe_mint', source: 'dedupe_webhook', target: 'mint_ticket', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_mint_jwt', source: 'mint_ticket', target: 'sign_jwt', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_jwt_pdf', source: 'sign_jwt', target: 'render_pdf_to_r2', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_pdf_email', source: 'render_pdf_to_r2', target: 'email_ticket', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_email_scan', source: 'email_ticket', target: 'scan_at_door', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_scan_lock', source: 'scan_at_door', target: 'row_lock_validate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_lock_mark', source: 'row_lock_validate', target: 'mark_attended', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_mark_complete', source: 'mark_attended', target: 'event_complete', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_payment_webhook_0', source: 'tool_next', target: 'payment_webhook', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_organizer_create_event_1', source: 'tool_supabase', target: 'organizer_create_event', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_organizer_auth_2', source: 'tool_clerk', target: 'organizer_auth', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_stripe_stripe_checkout_3', source: 'tool_stripe', target: 'stripe_checkout', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_payment_webhook_4', source: 'tool_stripe', target: 'payment_webhook', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_dedupe_webhook_5', source: 'tool_stripe', target: 'dedupe_webhook', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_r2_render_pdf_to_r2_6', source: 'tool_r2', target: 'render_pdf_to_r2', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_r2_email_ticket_7', source: 'tool_r2', target: 'email_ticket', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_resend_email_ticket_8', source: 'tool_resend', target: 'email_ticket', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_sentry_organizer_create_event_9', source: 'tool_sentry', target: 'organizer_create_event', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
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

-- Events: one row per event run by an organizer.
CREATE TABLE IF NOT EXISTS events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id    TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  venue           TEXT NOT NULL,
  starts_at       TIMESTAMPTZ NOT NULL,
  ends_at         TIMESTAMPTZ NOT NULL,
  capacity_total  INTEGER NOT NULL CHECK (capacity_total >= 0),
  status          TEXT NOT NULL DEFAULT 'draft',          -- draft | published | live | ended | cancelled
  jwt_secret      TEXT NOT NULL,                          -- current signing secret (HMAC)
  prev_jwt_secret TEXT,                                   -- dual-key during rotation; null otherwise
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_events_organizer ON events(organizer_id, starts_at DESC);

-- Ticket tiers: GA, VIP, etc. with per-tier inventory.
CREATE TABLE IF NOT EXISTS ticket_tiers (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id         UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,                          -- GA | VIP | Early Bird | ...
  price_cents      INTEGER NOT NULL CHECK (price_cents >= 0),
  currency         TEXT NOT NULL DEFAULT 'USD',
  inventory_count  INTEGER NOT NULL CHECK (inventory_count >= 0),
  sold_count       INTEGER NOT NULL DEFAULT 0 CHECK (sold_count >= 0),
  stripe_price_id  TEXT UNIQUE,
  UNIQUE (event_id, name)
);
CREATE INDEX IF NOT EXISTS idx_tiers_event ON ticket_tiers(event_id);

-- Tickets: one row per issued ticket; jti is the JWT id claim for single-use.
CREATE TABLE IF NOT EXISTS tickets (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id                 UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  ticket_tier_id           UUID NOT NULL REFERENCES ticket_tiers(id) ON DELETE RESTRICT,
  buyer_user_id            TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  attendee_name            TEXT NOT NULL,
  attendee_email           TEXT NOT NULL,
  jwt_jti                  TEXT NOT NULL UNIQUE,
  pdf_r2_key               TEXT,
  stripe_payment_intent_id TEXT NOT NULL,
  status                   TEXT NOT NULL DEFAULT 'issued', -- issued | used | voided | refunded
  issued_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_at                  TIMESTAMPTZ,
  voided_at                TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_tickets_event_status ON tickets(event_id, status);
CREATE INDEX IF NOT EXISTS idx_tickets_buyer ON tickets(buyer_user_id);

-- Ticket transfers: append-only audit log of ownership changes.
CREATE TABLE IF NOT EXISTS ticket_transfers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id       UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  from_user_id    TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  to_user_id      TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  transferred_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_transfers_ticket ON ticket_transfers(ticket_id, transferred_at);

-- Scan events: append-only log of every scan attempt (admitted, rejected, duplicate).
CREATE TABLE IF NOT EXISTS scan_events (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id   UUID REFERENCES tickets(id) ON DELETE SET NULL,
  event_id    UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  scanner_id  TEXT NOT NULL,
  result      TEXT NOT NULL,                              -- admitted | rejected_signature | rejected_used | rejected_voided
  scanned_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_scans_event ON scan_events(event_id, scanned_at DESC);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  stripe_event_id TEXT PRIMARY KEY,
  processed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: organizers see their events + tickets; buyers see only their own tickets.
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE scan_events ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id          String           @id
  email            String
  full_name        String?
  created_at       DateTime         @default(now())
  events           Event[]
  tickets          Ticket[]
  transfers_from   TicketTransfer[] @relation("TransferFrom")
  transfers_to     TicketTransfer[] @relation("TransferTo")

  @@map("users")
}

model Event {
  id              String       @id @default(uuid())
  organizer_id    String
  name            String
  venue           String
  starts_at       DateTime
  ends_at         DateTime
  capacity_total  Int
  status          String       @default("draft")
  jwt_secret      String
  prev_jwt_secret String?
  created_at      DateTime     @default(now())
  updated_at      DateTime     @default(now())
  organizer       User         @relation(fields: [organizer_id], references: [user_id], onDelete: Cascade)
  tiers           TicketTier[]
  tickets         Ticket[]
  scan_events     ScanEvent[]

  @@index([organizer_id, starts_at(sort: Desc)])
  @@map("events")
}

model TicketTier {
  id              String   @id @default(uuid())
  event_id        String
  name            String
  price_cents     Int
  currency        String   @default("USD")
  inventory_count Int
  sold_count      Int      @default(0)
  stripe_price_id String?  @unique
  event           Event    @relation(fields: [event_id], references: [id], onDelete: Cascade)
  tickets         Ticket[]

  @@unique([event_id, name])
  @@index([event_id])
  @@map("ticket_tiers")
}

model Ticket {
  id                       String           @id @default(uuid())
  event_id                 String
  ticket_tier_id           String
  buyer_user_id            String
  attendee_name            String
  attendee_email           String
  jwt_jti                  String           @unique
  pdf_r2_key               String?
  stripe_payment_intent_id String
  status                   String           @default("issued")
  issued_at                DateTime         @default(now())
  used_at                  DateTime?
  voided_at                DateTime?
  event                    Event            @relation(fields: [event_id], references: [id], onDelete: Cascade)
  tier                     TicketTier       @relation(fields: [ticket_tier_id], references: [id], onDelete: Restrict)
  buyer                    User             @relation(fields: [buyer_user_id], references: [user_id], onDelete: Cascade)
  transfers                TicketTransfer[]

  @@index([event_id, status])
  @@index([buyer_user_id])
  @@map("tickets")
}

model TicketTransfer {
  id             String   @id @default(uuid())
  ticket_id      String
  from_user_id   String
  to_user_id     String
  transferred_at DateTime @default(now())
  ticket         Ticket   @relation(fields: [ticket_id], references: [id], onDelete: Cascade)
  from_user      User     @relation("TransferFrom", fields: [from_user_id], references: [user_id], onDelete: Cascade)
  to_user        User     @relation("TransferTo", fields: [to_user_id], references: [user_id], onDelete: Cascade)

  @@index([ticket_id, transferred_at])
  @@map("ticket_transfers")
}

model ScanEvent {
  id         String   @id @default(uuid())
  ticket_id  String?
  event_id   String
  scanner_id String
  result     String
  scanned_at DateTime @default(now())
  event      Event    @relation(fields: [event_id], references: [id], onDelete: Cascade)

  @@index([event_id, scanned_at(sort: Desc)])
  @@map("scan_events")
}

model ProcessedWebhook {
  stripe_event_id String   @id
  processed_at    DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
  },
};


import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 7 · Affiliate Program Management Platform ─────────────────────────────
//
// 2026-06 template refresh — Template 7 of the extended 10.
// See docs/Templates-Implementation-Plan-2026-06.md § 2-bis for the spec.
//
// Architect's note focus: WHY Dub for tracked short links (built-in click
// analytics + scale vs DIY redirect service), WHY Stripe Connect for
// affiliate payouts (different angle than Template 2 — here Connect handles
// KYC for affiliates earning commission on OTHERS' products, not their own),
// WHY cookieless attribution via signed referral codes.
export const AFFILIATE_PROGRAM_MANAGEMENT: Template = {
  template_id: 'affiliate-program-management',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'Affiliate Program Management Platform',
    description:
      'SaaS creators run referral programs: affiliates get tracked Dub links, multi-tier commissions, automated Stripe Connect payouts.',
    category_tags: ['marketing', 'saas', 'payments', 'b2b'],
    canonical_stack: ['next-js', 'supabase', 'clerk', 'stripe', 'dub', 'resend', 'sentry'],
    accent: '#f3e1e9',
    icon: 'Network',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$50/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the creator dashboard, affiliate portal, public landing pages, and webhook routes.',
      'supabase':
        'Postgres + RLS holds affiliates, clicks, conversions, commissions, payouts, idempotency log.',
      'clerk':
        'Verifies creator + affiliate identity; user id scopes commission and payout visibility.',
      'stripe':
        'Stripe Connect onboards affiliates with KYC + tax forms; transfers pay commissions.',
      'dub':
        'Tracked short links with built-in click analytics and per-affiliate attribution metadata.',
      'resend':
        'New-conversion notifications, payout receipts, and weekly affiliate performance digests.',
      'sentry':
        'Captures Stripe Connect failures, Dub API errors, and commission calc bugs with user tags.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · Stripe · Dub · Resend · Sentry

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule reached for Resend the moment Stripe Connect entered the stack: every conversion notification, monthly statement, and payout receipt has to land in an affiliate inbox, and a dedicated transactional sender keeps that audit trail clean. Dub over a homegrown redirect for click analytics + scale. Stripe Connect for affiliate payouts handles KYC + tax. Signed codes over cookies survive third-party cookie deprecation.

### In short
Dub for tracked links, Connect for KYC-aware payouts, signed codes for cookieless attribution, Resend so every payout leaves a receipt in the affiliate's inbox.`,
    executive_blueprint_md: `## Executive Blueprint

SaaS creators run referral programs. Affiliates get tracked Dub short links; clicks attribute via signed codes; Stripe Connect handles KYC and pays commissions on a multi-tier tree.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Attribution window**: multi-touch leads conflict; pick first-touch vs last-touch and lock it.
- ⚠️ **Connect KYC**: payouts blocked until \`payouts_enabled\` is true; gate payout UI on it.
- ⚠️ **Self-referral fraud**: affiliate uses own code; reject if buyer email equals affiliate email.
- ⚠️ **Tier recursion**: parent + grandparent commissions cascade; cap depth to prevent loops.
- ⚠️ **Refund clawback**: Stripe refund triggers commission reversal; reconcile from webhooks.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 4 weeks

### Sprint 1: Foundation + Affiliate Model (Week 1)
#### User Authentication, Clerk
- Wire Clerk middleware to gate \`/dashboard/*\` (creator) and \`/affiliate/*\` (partner) routes.
- Mirror new sign-ups into a Supabase \`users\` row on first request.
- Build the affiliate sign-up flow with a Stripe Connect onboarding link.
#### Data Model, Supabase
- Provision \`users\`, \`creators\`, \`affiliates\`, \`commission_tiers\`, \`referral_codes\`, \`clicks\`, \`conversions\`, \`commissions\`, \`payouts\`, \`processed_webhooks\` tables.
- RLS policies: creators see their program data, affiliates see only their own metrics.

### Sprint 2: Dub Link Tracking + Attribution (Week 2)
#### Tracked Short Links, Dub
- Provision a Dub project; mint a tracked short link per affiliate at sign-up.
- Append signed referral code to every short link as a query param.
- Stream Dub webhook events into \`clicks\` table with click metadata.
#### Cookieless Attribution
- Server reads the signed referral code on landing; verifies signature.
- Store attribution on the buyer session (first-touch or last-touch, configurable).
- Pass attribution into Stripe Checkout session metadata for conversion lookup.

### Sprint 3: Conversion Pipeline + Commission Tree (Week 3)
#### Conversion Tracking, Stripe
- Build the \`/api/stripe/webhook\` handler with signature verify + idempotency dedupe.
- On \`checkout.session.completed\`: insert a \`conversions\` row with affiliate, amount, attribution.
- Walk the commission tier tree; insert \`commissions\` rows for direct + parent tiers.
#### Notifications, Resend
- Email the affiliate on every conversion with tier breakdown and projected payout.
- Email the creator with a daily program summary.

### Sprint 4: Stripe Connect Payouts + Polish (Week 4)
#### Payouts, Stripe Connect
- Weekly cron groups eligible commissions per affiliate; queues a \`payouts\` row.
- \`stripe.transfers.create\` moves funds from platform balance to affiliate Connect account.
- Handle refund clawback: \`charge.refunded\` reverses the commission and dunns the affiliate.
#### Launch Polish
- Add Sentry breadcrumbs on every Connect API call; tag \`affiliate_id\` + \`conversion_id\`.
- Build the analytics page: top affiliates, conversion rate by source, payout volume.
- Run an end-to-end test: 50 affiliates, 200 clicks, 20 conversions; verify commissions reconcile.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (17) - end-to-end attribution + conversion + payout cycle
        { id: 'visit_landing', position: { x: 0, y: 0 }, data: { label: 'Visit via Affiliate Link', subtext: 'Buyer visits the creator landing page via an affiliate tracked Dub short link.' }, type: 'input', role: 'primary' },
        { id: 'dub_redirect', position: { x: 0, y: 0 }, data: { label: 'Dub Click Recorded', subtext: 'Dub records the click with referral code metadata, then 302s to the destination URL.' }, type: 'process', role: 'primary' },
        { id: 'attribute_visit', position: { x: 0, y: 0 }, data: { label: 'Attribute Visit', subtext: 'Server maps the signed referral code to affiliate id; stores attribution on the session.' }, type: 'process', role: 'primary' },
        { id: 'show_pricing', position: { x: 0, y: 0 }, data: { label: 'Show Pricing Page', subtext: 'Next.js renders the product page with attribution token preserved in the buyer cookie.' }, type: 'process', role: 'primary' },
        { id: 'signup_buyer', position: { x: 0, y: 0 }, data: { label: 'Buyer Signup', subtext: 'Buyer creates an account; signup payload includes the attributed affiliate id.' }, type: 'process', role: 'primary' },
        { id: 'clerk_auth', position: { x: 0, y: 0 }, data: { label: 'Authenticate Buyer', subtext: 'Clerk verifies the new buyer session and exposes the user id for the checkout flow.' }, type: 'process', role: 'primary' },
        { id: 'stripe_checkout', position: { x: 0, y: 0 }, data: { label: 'Stripe Checkout', subtext: 'Stripe Checkout collects payment; metadata carries the affiliate id for webhook lookup.' }, type: 'process', role: 'primary' },
        { id: 'webhook_payment', position: { x: 0, y: 0 }, data: { label: 'Payment Webhook', subtext: 'Stripe checkout.session.completed webhook hits the Next.js handler with session payload.' }, type: 'process', role: 'primary' },
        { id: 'dedupe_webhook', position: { x: 0, y: 0 }, data: { label: 'Webhook Dedupe', subtext: 'Server checks processed_webhooks by Stripe event id; aborts if already handled.' }, type: 'process', role: 'primary' },
        { id: 'record_conversion', position: { x: 0, y: 0 }, data: { label: 'Record Conversion', subtext: 'Insert a conversions row with buyer, affiliate, product, amount, attribution window.' }, type: 'process', role: 'primary' },
        { id: 'calculate_commission', position: { x: 0, y: 0 }, data: { label: 'Calculate Commission Tree', subtext: 'Walk the tier tree; insert commissions for the direct affiliate AND parent tiers.' }, type: 'process', role: 'primary' },
        { id: 'notify_affiliate', position: { x: 0, y: 0 }, data: { label: 'Notify Affiliate', subtext: 'Resend sends the new-commission email with payout schedule and tier breakdown.' }, type: 'process', role: 'primary' },
        { id: 'connect_check', position: { x: 0, y: 0 }, data: { label: 'Payouts Enabled?', subtext: 'Server confirms `payouts_enabled` is true on the affiliate Stripe Connect account.' }, type: 'decision', role: 'primary' },
        { id: 'schedule_payout', position: { x: 0, y: 0 }, data: { label: 'Schedule Payout', subtext: 'Pending commissions group by affiliate; queued for the next payout window (weekly).' }, type: 'process', role: 'primary' },
        { id: 'stripe_transfer', position: { x: 0, y: 0 }, data: { label: 'Connect Transfer', subtext: 'Stripe transfers.create moves funds from platform balance to the affiliate account.' }, type: 'process', role: 'primary' },
        { id: 'error_capture', position: { x: 0, y: 0 }, data: { label: 'Error Capture', subtext: 'Sentry captures Connect API errors, Dub failures, and commission calc bugs with tags.' }, type: 'process', role: 'primary' },
        { id: 'conversion_complete', position: { x: 0, y: 0 }, data: { label: 'Conversion Complete', subtext: 'Dashboard shows the conversion, attributed affiliate, commission tree, and payout status.' }, type: 'output', role: 'primary' },
        // TOOL NODES (7)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_dub', position: { x: 0, y: 0 }, data: { label: 'Dub' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
        { id: 'tool_sentry', position: { x: 0, y: 0 }, data: { label: 'Sentry' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES — linear chain through visit → conversion → commission → payout
        { id: 'e_visit_dub', source: 'visit_landing', target: 'dub_redirect', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_dub_attr', source: 'dub_redirect', target: 'attribute_visit', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_attr_pricing', source: 'attribute_visit', target: 'show_pricing', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_pricing_signup', source: 'show_pricing', target: 'signup_buyer', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_signup_auth', source: 'signup_buyer', target: 'clerk_auth', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_checkout', source: 'clerk_auth', target: 'stripe_checkout', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_checkout_webhook', source: 'stripe_checkout', target: 'webhook_payment', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_webhook_dedupe', source: 'webhook_payment', target: 'dedupe_webhook', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_dedupe_conversion', source: 'dedupe_webhook', target: 'record_conversion', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_conversion_commission', source: 'record_conversion', target: 'calculate_commission', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_commission_notify', source: 'calculate_commission', target: 'notify_affiliate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_notify_connect', source: 'notify_affiliate', target: 'connect_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_connect_schedule', source: 'connect_check', target: 'schedule_payout', kind: 'flow', animated: true, label: 'Enabled', dependency_slot: null },
        { id: 'e_schedule_transfer', source: 'schedule_payout', target: 'stripe_transfer', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_transfer_err', source: 'stripe_transfer', target: 'error_capture', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_err_complete', source: 'error_capture', target: 'conversion_complete', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_show_pricing_0', source: 'tool_next', target: 'show_pricing', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_next_webhook_payment_1', source: 'tool_next', target: 'webhook_payment', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_visit_landing_2', source: 'tool_supabase', target: 'visit_landing', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_clerk_auth_3', source: 'tool_clerk', target: 'clerk_auth', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_stripe_stripe_checkout_4', source: 'tool_stripe', target: 'stripe_checkout', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_webhook_payment_5', source: 'tool_stripe', target: 'webhook_payment', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_dedupe_webhook_6', source: 'tool_stripe', target: 'dedupe_webhook', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_connect_check_7', source: 'tool_stripe', target: 'connect_check', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_stripe_transfer_8', source: 'tool_stripe', target: 'stripe_transfer', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_dub_visit_landing_9', source: 'tool_dub', target: 'visit_landing', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_dub_dub_redirect_10', source: 'tool_dub', target: 'dub_redirect', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_dub_error_capture_11', source: 'tool_dub', target: 'error_capture', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_resend_notify_affiliate_12', source: 'tool_resend', target: 'notify_affiliate', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_sentry_error_capture_13', source: 'tool_sentry', target: 'error_capture', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors Clerk users into Postgres so foreign keys + RLS work.
CREATE TABLE IF NOT EXISTS users (
  user_id      TEXT PRIMARY KEY,
  email        TEXT NOT NULL,
  display_name TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Creators: SaaS owners running affiliate programs.
CREATE TABLE IF NOT EXISTS creators (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            TEXT NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
  program_name       TEXT NOT NULL,
  attribution_window TEXT NOT NULL DEFAULT 'last_touch',  -- first_touch | last_touch
  payout_schedule    TEXT NOT NULL DEFAULT 'weekly',      -- weekly | monthly
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_creators_user ON creators(user_id);

-- Commission tiers per creator program (e.g. tier 1 = 20%, tier 2 = 5%).
CREATE TABLE IF NOT EXISTS commission_tiers (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id  UUID NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  tier_level  INTEGER NOT NULL CHECK (tier_level >= 1 AND tier_level <= 5),
  rate_bps    INTEGER NOT NULL CHECK (rate_bps >= 0 AND rate_bps <= 10000),
  UNIQUE (creator_id, tier_level)
);

-- Affiliates: users earning commission; parent_affiliate_id forms the tier tree.
CREATE TABLE IF NOT EXISTS affiliates (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  creator_id           UUID NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  parent_affiliate_id  UUID REFERENCES affiliates(id) ON DELETE SET NULL,
  stripe_account_id    TEXT UNIQUE,
  charges_enabled      BOOLEAN NOT NULL DEFAULT false,
  payouts_enabled      BOOLEAN NOT NULL DEFAULT false,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, creator_id)
);
CREATE INDEX IF NOT EXISTS idx_affiliates_parent ON affiliates(parent_affiliate_id);

-- Referral codes: signed token → affiliate map; codes are HMAC-signed.
CREATE TABLE IF NOT EXISTS referral_codes (
  code         TEXT PRIMARY KEY,
  affiliate_id UUID NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  dub_link_id  TEXT UNIQUE,
  active       BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Clicks: append-only Dub webhook events.
CREATE TABLE IF NOT EXISTS clicks (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  dub_event_id TEXT NOT NULL UNIQUE,
  ip_hash      TEXT,
  ua_hash      TEXT,
  referrer     TEXT,
  clicked_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_clicks_aff ON clicks(affiliate_id, clicked_at DESC);

-- Conversions: one row per Stripe checkout completion attributed to an affiliate.
CREATE TABLE IF NOT EXISTS conversions (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id             UUID NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  buyer_user_id            TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  product_id               TEXT NOT NULL,
  amount_cents             INTEGER NOT NULL CHECK (amount_cents >= 0),
  currency                 TEXT NOT NULL DEFAULT 'USD',
  stripe_payment_intent_id TEXT NOT NULL UNIQUE,
  attribution_window       TEXT NOT NULL,                 -- first_touch | last_touch
  status                   TEXT NOT NULL DEFAULT 'confirmed',  -- confirmed | refunded
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_conversions_aff ON conversions(affiliate_id, created_at DESC);

-- Commissions: tier-walked rows per conversion (one direct + N parent tiers).
CREATE TABLE IF NOT EXISTS commissions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversion_id UUID NOT NULL REFERENCES conversions(id) ON DELETE CASCADE,
  affiliate_id  UUID NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  tier_level    INTEGER NOT NULL,
  amount_cents  INTEGER NOT NULL CHECK (amount_cents >= 0),
  status        TEXT NOT NULL DEFAULT 'pending',  -- pending | eligible | paid | reversed
  eligible_at   TIMESTAMPTZ NOT NULL,
  paid_at       TIMESTAMPTZ,
  UNIQUE (conversion_id, affiliate_id, tier_level)
);
CREATE INDEX IF NOT EXISTS idx_commissions_aff_status ON commissions(affiliate_id, status);

-- Payouts: weekly batch of eligible commissions per affiliate.
CREATE TABLE IF NOT EXISTS payouts (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id       UUID NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  amount_cents       INTEGER NOT NULL CHECK (amount_cents >= 0),
  currency           TEXT NOT NULL DEFAULT 'USD',
  stripe_transfer_id TEXT UNIQUE,
  commission_ids     UUID[] NOT NULL,
  status             TEXT NOT NULL DEFAULT 'pending',  -- pending | sent | failed
  scheduled_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at            TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_payouts_aff ON payouts(affiliate_id, scheduled_at DESC);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  stripe_event_id TEXT PRIMARY KEY,
  processed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: creators see their program data; affiliates see only their own rows.
ALTER TABLE creators ENABLE ROW LEVEL SECURITY;
ALTER TABLE affiliates ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversions ENABLE ROW LEVEL SECURITY;
ALTER TABLE commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payouts ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id      String        @id
  email        String
  display_name String?
  created_at   DateTime      @default(now())
  creator      Creator?
  affiliates   Affiliate[]
  conversions  Conversion[]

  @@map("users")
}

model Creator {
  id                 String            @id @default(uuid())
  user_id            String            @unique
  program_name       String
  attribution_window String            @default("last_touch")
  payout_schedule    String            @default("weekly")
  created_at         DateTime          @default(now())
  user               User              @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  tiers              CommissionTier[]
  affiliates         Affiliate[]

  @@index([user_id])
  @@map("creators")
}

model CommissionTier {
  id         String  @id @default(uuid())
  creator_id String
  tier_level Int
  rate_bps   Int
  creator    Creator @relation(fields: [creator_id], references: [id], onDelete: Cascade)

  @@unique([creator_id, tier_level])
  @@map("commission_tiers")
}

model Affiliate {
  id                  String         @id @default(uuid())
  user_id             String
  creator_id          String
  parent_affiliate_id String?
  stripe_account_id   String?        @unique
  charges_enabled     Boolean        @default(false)
  payouts_enabled     Boolean        @default(false)
  created_at          DateTime       @default(now())
  user                User           @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  creator             Creator        @relation(fields: [creator_id], references: [id], onDelete: Cascade)
  parent              Affiliate?     @relation("AffiliateTree", fields: [parent_affiliate_id], references: [id], onDelete: SetNull)
  children            Affiliate[]    @relation("AffiliateTree")
  referral_codes      ReferralCode[]
  clicks              Click[]
  conversions         Conversion[]
  commissions         Commission[]
  payouts             Payout[]

  @@unique([user_id, creator_id])
  @@index([parent_affiliate_id])
  @@map("affiliates")
}

model ReferralCode {
  code         String    @id
  affiliate_id String
  dub_link_id  String?   @unique
  active       Boolean   @default(true)
  created_at   DateTime  @default(now())
  affiliate    Affiliate @relation(fields: [affiliate_id], references: [id], onDelete: Cascade)

  @@map("referral_codes")
}

model Click {
  id           String    @id @default(uuid())
  affiliate_id String
  dub_event_id String    @unique
  ip_hash      String?
  ua_hash      String?
  referrer     String?
  clicked_at   DateTime  @default(now())
  affiliate    Affiliate @relation(fields: [affiliate_id], references: [id], onDelete: Cascade)

  @@index([affiliate_id, clicked_at(sort: Desc)])
  @@map("clicks")
}

model Conversion {
  id                       String       @id @default(uuid())
  affiliate_id             String
  buyer_user_id            String
  product_id               String
  amount_cents             Int
  currency                 String       @default("USD")
  stripe_payment_intent_id String       @unique
  attribution_window       String
  status                   String       @default("confirmed")
  created_at               DateTime     @default(now())
  affiliate                Affiliate    @relation(fields: [affiliate_id], references: [id], onDelete: Cascade)
  buyer                    User         @relation(fields: [buyer_user_id], references: [user_id], onDelete: Cascade)
  commissions              Commission[]

  @@index([affiliate_id, created_at(sort: Desc)])
  @@map("conversions")
}

model Commission {
  id            String     @id @default(uuid())
  conversion_id String
  affiliate_id  String
  tier_level    Int
  amount_cents  Int
  status        String     @default("pending")
  eligible_at   DateTime
  paid_at       DateTime?
  conversion    Conversion @relation(fields: [conversion_id], references: [id], onDelete: Cascade)
  affiliate     Affiliate  @relation(fields: [affiliate_id], references: [id], onDelete: Cascade)

  @@unique([conversion_id, affiliate_id, tier_level])
  @@index([affiliate_id, status])
  @@map("commissions")
}

model Payout {
  id                 String    @id @default(uuid())
  affiliate_id       String
  amount_cents       Int
  currency           String    @default("USD")
  stripe_transfer_id String?   @unique
  commission_ids     String[]
  status             String    @default("pending")
  scheduled_at       DateTime  @default(now())
  sent_at            DateTime?
  affiliate          Affiliate @relation(fields: [affiliate_id], references: [id], onDelete: Cascade)

  @@index([affiliate_id, scheduled_at(sort: Desc)])
  @@map("payouts")
}

model ProcessedWebhook {
  stripe_event_id String   @id
  processed_at    DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
  },
};


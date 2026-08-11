import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 2 · Multi-Vendor Marketplace with Stripe Connect ─────────────────────────
//
// 2026-06 template refresh — Template 2 of the new 5. Complexity: High.
// See docs/Templates-Implementation-Plan-2026-06.md § 2.2 for the full spec.
//
// Architect's note focus: WHY Stripe Connect over Checkout (built-in seller
// KYC + payout splits), WHY Cloudflare R2 over S3 (zero egress), WHY Supabase
// RLS for tenant isolation, WHY webhook idempotency by event id.
export const MARKETPLACE_STRIPE_CONNECT: Template = {
  template_id: 'marketplace-stripe-connect',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'Multi-Vendor Marketplace with Stripe Connect',
    description:
      'Etsy-style platform where sellers onboard via Stripe Connect, list products, and receive payouts after platform fees.',
    category_tags: ['marketplace', 'saas', 'payments', 'multi-tenant'],
    canonical_stack: ['next-js', 'supabase', 'clerk', 'stripe', 'resend', 'cloudflare-r2', 'sentry'],
    accent: '#fde6d3',
    icon: 'Store',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$55/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the buyer storefront, seller dashboard, and Stripe webhook routes in one deployable.',
      'supabase':
        'Postgres + RLS isolates seller data; tables for orders, payouts, disputes, idempotency log.',
      'clerk':
        'Email + OAuth auth; user id scopes every Supabase row and Stripe Connect account map.',
      'stripe':
        'Connect for seller onboarding and payout splits; webhooks drive every order state change.',
      'resend':
        'Transactional emails: seller new-order alerts, buyer receipts, dispute notices.',
      'cloudflare-r2':
        'Product images and downloads with ZERO egress fees, served via short-lived signed URLs.',
      'sentry':
        'Captures webhook failures, Connect API errors, and refund retries with user context tags.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · Stripe · Resend · Cloudflare R2 · Sentry

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule attached Resend the moment Stripe Connect entered the stack: every seller onboarding step, payout, refund, and dispute fires a webhook that needs an auditable email back to the buyer or seller, so we put a transactional sender in the box from day one. Stripe Connect over Checkout for built-in seller KYC and payout splits. R2 over S3 zeroes the egress bill on image serving. Supabase RLS isolates seller data without per-query filters.

### In short
Connect for marketplace payouts, R2 for cheap image serving, RLS for safe multi-tenant data, Resend so every Stripe lifecycle event leaves an audit trail.`,
    executive_blueprint_md: `## Executive Blueprint

A two-sided marketplace. Stripe Connect onboards sellers and splits payouts, Supabase RLS isolates tenant data, R2 hosts product images with zero egress, and idempotent webhooks keep orders and refunds safe.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Webhook dedupe**: store Stripe event id in \`processed_webhooks\` to block duplicate payouts.
- ⚠️ **Connect KYC**: never enable payouts until \`charges_enabled\` returns true on the account.
- ⚠️ **RLS misses**: every seller-scoped query needs a \`seller_id\` filter; one miss leaks data.
- ⚠️ **R2 signed URLs**: never serve images from a public bucket; signed URLs expire in 10 min.
- ⚠️ **Dispute race**: Stripe disputes can flip an order weeks later; reconcile via webhooks not UI.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 4 weeks

### Sprint 1: Foundation (Week 1)
#### User Authentication, Clerk
- Wire Clerk middleware to gate \`/dashboard/*\` and \`/seller/*\` routes.
- Mirror new sign-ups into a Supabase \`users\` row on first request.
- Add the seller upgrade flow (button to start Stripe Connect onboarding).
#### Data Model, Supabase
- Provision \`sellers\`, \`products\`, \`listings\`, \`orders\`, \`payouts\`, \`disputes\`, \`processed_webhooks\` tables.
- Write RLS policies: sellers see only their rows; buyers see only their orders.
- Add the service-role server client for webhook handlers.

### Sprint 2: Seller flow (Week 2)
#### Stripe Connect Onboarding
- Create the Stripe Connect Express account flow; capture \`stripe_account_id\` per seller.
- Build a \`/seller/onboarding\` page that calls \`accountLinks.create\` and redirects.
- Listen for \`account.updated\` webhooks; flip \`charges_enabled\` / \`payouts_enabled\` in the sellers table.
#### Product Listing + Image Upload
- Build the \`/seller/products/new\` form: title, description, price, inventory, image upload.
- Multipart upload to a Cloudflare R2 bucket scoped by \`seller_id/\`.
- Store \`image_keys\` in the \`listings\` row; serve via signed URLs.

### Sprint 3: Buyer flow + Webhooks (Week 3)
#### Buyer Checkout, Stripe
- Build the buyer-facing \`/marketplace\` browse page and \`/p/[slug]\` product page.
- Implement Stripe Checkout session with \`payment_intent_data.application_fee_amount\` for platform cut.
- Build the \`/api/stripe/webhook\` handler with signature verify + idempotency dedupe.
#### Order State Machine
- On \`payment_intent.succeeded\`: insert an \`orders\` row, decrement inventory, fire emails.
- Add the seller-side new-order page and the buyer receipt page.

### Sprint 4: Payouts + Launch Polish (Week 4)
#### Payouts + Disputes
- Schedule daily payouts: query unpaid \`orders\`, group by seller, call \`transfers.create\`.
- Wire \`charge.dispute.created\` and \`charge.refunded\` webhooks; update orders + payouts atomically.
- Build the \`/seller/disputes\` page so sellers can respond.
#### Launch Polish
- Add Sentry to the API routes; tag every event with \`user_id\` and \`order_id\`.
- Write the cancel-account flow (Connect account deauth + data export).
- Run an end-to-end load test with 50 concurrent buyers + 10 sellers; fix bottlenecks.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (17) - end-to-end purchase journey with payout + reconciliation
        { id: 'browse', position: { x: 0, y: 0 }, data: { label: 'Browse Marketplace', subtext: 'Buyer lands on the Next.js storefront and browses public product listings.' }, type: 'input', role: 'primary' },
        { id: 'auth', position: { x: 0, y: 0 }, data: { label: 'User Authentication', subtext: 'Clerk verifies the buyer session before allowing checkout or order history.' }, type: 'process', role: 'primary' },
        { id: 'add_to_cart', position: { x: 0, y: 0 }, data: { label: 'Add to Cart', subtext: 'Cart state is held client-side until checkout begins; nothing persisted yet.' }, type: 'process', role: 'primary' },
        { id: 'start_checkout', position: { x: 0, y: 0 }, data: { label: 'Start Checkout', subtext: 'Next.js builds the Stripe Checkout session with the platform fee split.' }, type: 'process', role: 'primary' },
        { id: 'stripe_payment', position: { x: 0, y: 0 }, data: { label: 'Stripe Checkout', subtext: 'Buyer pays on the hosted Stripe page; Connect routes funds to the seller account.' }, type: 'process', role: 'primary' },
        { id: 'webhook_event', position: { x: 0, y: 0 }, data: { label: 'Webhook Received', subtext: 'Stripe POSTs `payment_intent.succeeded` to the Next.js webhook route.' }, type: 'process', role: 'primary' },
        { id: 'webhook_dedupe', position: { x: 0, y: 0 }, data: { label: 'Webhook Dedupe', subtext: 'Server checks `processed_webhooks` by event id; aborts if already handled.' }, type: 'process', role: 'primary' },
        { id: 'verify_seller', position: { x: 0, y: 0 }, data: { label: 'Seller Payout Ready', subtext: 'Server confirms `charges_enabled` is true on the Connect account before proceeding.' }, type: 'decision', role: 'primary' },
        { id: 'create_order', position: { x: 0, y: 0 }, data: { label: 'Create Order Row', subtext: 'A row lands in Supabase `orders` with amount, fee, buyer, seller, status.' }, type: 'process', role: 'primary' },
        { id: 'update_inventory', position: { x: 0, y: 0 }, data: { label: 'Update Inventory', subtext: 'Decrement listing inventory atomically; mark sold-out when count hits zero.' }, type: 'process', role: 'primary' },
        { id: 'serve_images', position: { x: 0, y: 0 }, data: { label: 'Serve Product Images', subtext: 'R2 signed URLs hydrate the order receipt and the seller dashboard images.' }, type: 'process', role: 'primary' },
        { id: 'notify_seller', position: { x: 0, y: 0 }, data: { label: 'Notify Seller', subtext: 'Resend dispatches the new-order email with product title and payout amount.' }, type: 'process', role: 'primary' },
        { id: 'notify_buyer', position: { x: 0, y: 0 }, data: { label: 'Notify Buyer', subtext: 'Resend sends the buyer receipt with order id and seller contact info.' }, type: 'process', role: 'primary' },
        { id: 'schedule_payout', position: { x: 0, y: 0 }, data: { label: 'Schedule Payout', subtext: 'Daily cron groups unpaid orders per seller and queues a Connect transfer row.' }, type: 'process', role: 'primary' },
        { id: 'connect_transfer', position: { x: 0, y: 0 }, data: { label: 'Connect Transfer', subtext: 'Stripe `transfers.create` moves funds from platform balance to the seller account.' }, type: 'process', role: 'primary' },
        { id: 'audit_log', position: { x: 0, y: 0 }, data: { label: 'Audit Log Write', subtext: 'Every state change writes to `audit_log` with actor, action, before, after.' }, type: 'process', role: 'primary' },
        { id: 'error_capture', position: { x: 0, y: 0 }, data: { label: 'Error Capture', subtext: 'Sentry catches webhook failures, refund retries, and Connect API errors.' }, type: 'process', role: 'primary' },
        { id: 'confirmation', position: { x: 0, y: 0 }, data: { label: 'Order Complete', subtext: 'Buyer sees the receipt; seller dashboard updates in real time.' }, type: 'output', role: 'primary' },
        // TOOL NODES (7)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
        { id: 'tool_r2', position: { x: 0, y: 0 }, data: { label: 'Cloudflare R2' }, type: 'default', role: 'tool' },
        { id: 'tool_sentry', position: { x: 0, y: 0 }, data: { label: 'Sentry' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES (primary → primary, linear chain with 1 decision branch)
        { id: 'e_browse_auth', source: 'browse', target: 'auth', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_cart', source: 'auth', target: 'add_to_cart', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_cart_checkout', source: 'add_to_cart', target: 'start_checkout', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_checkout_pay', source: 'start_checkout', target: 'stripe_payment', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_pay_webhook', source: 'stripe_payment', target: 'webhook_event', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_webhook_dedupe', source: 'webhook_event', target: 'webhook_dedupe', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_dedupe_verify', source: 'webhook_dedupe', target: 'verify_seller', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_verify_create', source: 'verify_seller', target: 'create_order', kind: 'flow', animated: true, label: 'Verified', dependency_slot: null },
        { id: 'e_create_inv', source: 'create_order', target: 'update_inventory', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_inv_serve', source: 'update_inventory', target: 'serve_images', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_serve_notify_s', source: 'serve_images', target: 'notify_seller', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_notify_s_b', source: 'notify_seller', target: 'notify_buyer', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_notify_payout', source: 'notify_buyer', target: 'schedule_payout', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_payout_transfer', source: 'schedule_payout', target: 'connect_transfer', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_transfer_audit', source: 'connect_transfer', target: 'audit_log', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_audit_err', source: 'audit_log', target: 'error_capture', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_err_confirm', source: 'error_capture', target: 'confirmation', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_browse_0', source: 'tool_next', target: 'browse', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_next_start_checkout_1', source: 'tool_next', target: 'start_checkout', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_next_webhook_event_2', source: 'tool_next', target: 'webhook_event', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_create_order_3', source: 'tool_supabase', target: 'create_order', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_auth_4', source: 'tool_clerk', target: 'auth', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_stripe_start_checkout_5', source: 'tool_stripe', target: 'start_checkout', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_stripe_payment_6', source: 'tool_stripe', target: 'stripe_payment', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_webhook_event_7', source: 'tool_stripe', target: 'webhook_event', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_connect_transfer_8', source: 'tool_stripe', target: 'connect_transfer', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_resend_notify_seller_9', source: 'tool_resend', target: 'notify_seller', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_resend_notify_buyer_10', source: 'tool_resend', target: 'notify_buyer', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_r2_serve_images_11', source: 'tool_r2', target: 'serve_images', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_sentry_error_capture_12', source: 'tool_sentry', target: 'error_capture', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors Clerk users into Postgres so foreign keys + RLS work.
CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sellers: one row per Connect-onboarded user; gates payouts.
CREATE TABLE IF NOT EXISTS sellers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
  stripe_account_id TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  charges_enabled BOOLEAN NOT NULL DEFAULT false,
  payouts_enabled BOOLEAN NOT NULL DEFAULT false,
  onboarded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sellers_user ON sellers(user_id);

-- Products: catalog entries owned by a seller.
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_products_seller ON products(seller_id);

-- Listings: inventory + active status + R2 image keys.
CREATE TABLE IF NOT EXISTS listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL UNIQUE REFERENCES products(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft',  -- draft | active | sold_out | archived
  inventory_count INTEGER NOT NULL DEFAULT 0 CHECK (inventory_count >= 0),
  image_keys TEXT[] NOT NULL DEFAULT '{}',  -- R2 object keys; signed at request time
  published_at TIMESTAMPTZ
);

-- Orders: one row per successful purchase.
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  platform_fee_cents INTEGER NOT NULL CHECK (platform_fee_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  stripe_payment_intent_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'paid',  -- paid | refunded | disputed | cancelled
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  refunded_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_orders_seller_paid ON orders(seller_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders(buyer_user_id, paid_at DESC);

-- Payouts: cron groups unpaid orders per seller, fires one transfer per group.
CREATE TABLE IF NOT EXISTS payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  stripe_transfer_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending | sent | failed
  order_ids UUID[] NOT NULL,
  scheduled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_payouts_seller ON payouts(seller_id, scheduled_at DESC);

-- Disputes: chargebacks; reconciled from webhooks not buyer UI.
CREATE TABLE IF NOT EXISTS disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  stripe_dispute_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,        -- warning_needs_response | needs_response | under_review | won | lost
  reason TEXT NOT NULL,        -- duplicate | fraudulent | product_not_received | ...
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_disputes_order ON disputes(order_id);

-- Webhook idempotency: every Stripe event dedupes by id.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  stripe_event_id TEXT PRIMARY KEY,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Row-level security — sellers see only their data, buyers only theirs.
ALTER TABLE sellers ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE disputes ENABLE ROW LEVEL SECURITY;`,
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
  sellers    Seller[]
  orders     Order[]

  @@map("users")
}

model Seller {
  id                 String    @id @default(uuid())
  user_id            String    @unique
  stripe_account_id  String    @unique
  display_name       String
  charges_enabled    Boolean   @default(false)
  payouts_enabled    Boolean   @default(false)
  onboarded_at       DateTime?
  created_at         DateTime  @default(now())
  user               User      @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  products           Product[]
  orders             Order[]
  payouts            Payout[]

  @@index([user_id])
  @@map("sellers")
}

model Product {
  id          String    @id @default(uuid())
  seller_id   String
  slug        String    @unique
  title       String
  description String?
  price_cents Int
  currency    String    @default("USD")
  created_at  DateTime  @default(now())
  seller      Seller    @relation(fields: [seller_id], references: [id], onDelete: Cascade)
  listing     Listing?
  orders      Order[]

  @@index([seller_id])
  @@map("products")
}

model Listing {
  id              String    @id @default(uuid())
  product_id      String    @unique
  status          String    @default("draft")
  inventory_count Int       @default(0)
  image_keys      String[]
  published_at    DateTime?
  product         Product   @relation(fields: [product_id], references: [id], onDelete: Cascade)

  @@map("listings")
}

model Order {
  id                       String    @id @default(uuid())
  buyer_user_id            String
  seller_id                String
  product_id               String
  amount_cents             Int
  platform_fee_cents       Int
  currency                 String    @default("USD")
  stripe_payment_intent_id String    @unique
  status                   String    @default("paid")
  paid_at                  DateTime  @default(now())
  refunded_at              DateTime?
  buyer                    User      @relation(fields: [buyer_user_id], references: [user_id], onDelete: Cascade)
  seller                   Seller    @relation(fields: [seller_id], references: [id], onDelete: Cascade)
  product                  Product   @relation(fields: [product_id], references: [id], onDelete: Restrict)
  disputes                 Dispute[]

  @@index([seller_id, paid_at(sort: Desc)])
  @@index([buyer_user_id, paid_at(sort: Desc)])
  @@map("orders")
}

model Payout {
  id                 String    @id @default(uuid())
  seller_id          String
  amount_cents       Int
  currency           String    @default("USD")
  stripe_transfer_id String?   @unique
  status             String    @default("pending")
  order_ids          String[]
  scheduled_at       DateTime  @default(now())
  sent_at            DateTime?
  seller             Seller    @relation(fields: [seller_id], references: [id], onDelete: Cascade)

  @@index([seller_id, scheduled_at(sort: Desc)])
  @@map("payouts")
}

model Dispute {
  id                String    @id @default(uuid())
  order_id          String
  stripe_dispute_id String    @unique
  status            String
  reason            String
  opened_at         DateTime  @default(now())
  closed_at         DateTime?
  order             Order     @relation(fields: [order_id], references: [id], onDelete: Cascade)

  @@index([order_id])
  @@map("disputes")
}

model ProcessedWebhook {
  stripe_event_id String   @id
  processed_at    DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
  },
};


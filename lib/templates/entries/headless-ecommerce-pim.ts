import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 14 · Headless E-commerce with PIM ───────────────────────────────────
//
// Round 3 batch (Templates 11-15) — see docs/Templates-Implementation-Plan-2026-06.md
// § 2-ter for the spec.
//
// Architect's note focus: WHY Sanity for the PIM (catalog editors live in
// Studio; Next.js reads via GROQ with ISR cache; price + inventory stay in
// Postgres as the system of record), WHY Stripe Checkout owns tax + receipts
// at MVP (one less compliance layer to build), WHY abandoned-cart recovery
// via server-action + Resend cadence (24h trigger; converts the silent
// majority), WHY inventory hold on cart with release-on-abandonment (same
// shape as Template 9's subscription box, repurposed for one-shot carts).
export const HEADLESS_ECOMMERCE_PIM: Template = {
  template_id: 'headless-ecommerce-pim',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'Headless E-commerce with PIM',
    description:
      'D2C brand storefront — Sanity holds product copy and variants; Next.js renders the store; Stripe handles checkout and tax; abandoned carts are auto-recovered.',
    category_tags: ['ecommerce', 'd2c', 'cms', 'saas'],
    canonical_stack: [
      'next-js',
      'supabase',
      'clerk',
      'stripe',
      'sanity',
      'cloudflare-r2',
      'resend',
      'sentry',
    ],
    accent: '#e0d8c8',
    icon: 'ShoppingBag',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$60/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the public storefront with ISR-cached PDPs, the cart, the checkout handoff, and the admin order view.',
      supabase:
        'Postgres + RLS holds the variant SKU pricing, inventory levels, carts, orders, and the cart recovery email log.',
      clerk:
        'Verifies shopper identity for the cart and order history; admin role gates the order management dashboard.',
      stripe:
        'Stripe Checkout collects payment and computes tax; webhooks mint orders and release inventory holds.',
      sanity:
        'Headless PIM holding product copy, hero photos, variant attributes, and merchandising blocks.',
      'cloudflare-r2':
        'Hosts user-uploaded variant photos and bulk-import CSVs that Sanity Studio does not own.',
      resend:
        'Sends order receipts, abandoned-cart recovery emails, and shipping notifications.',
      sentry:
        'Captures Sanity webhook drift, Stripe webhook signature failures, and inventory race errors.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · Stripe · Sanity · Cloudflare R2 · Resend · Sentry

## System adjustments

- **Added:** Resend
- **Added:** Cloudflare R2

## Architectural rationale
The payment-rule reached for Resend the moment Stripe Checkout entered the stack: receipts, abandoned-cart recovery cadence, and shipping notifications all need transactional delivery. The media-rule added R2 because Sanity's CDN handles editorial product photos perfectly but the brand also needs to accept user-uploaded variant shots and bulk-import CSVs that should not live in Sanity's content lake. Sanity as the PIM keeps catalog editors out of Postgres while Next.js renders the store via GROQ with ISR caching; price and inventory stay in Postgres as the system of record because a Sanity edit cannot be allowed to silently change a price during checkout. Stripe Checkout owns tax + receipts at MVP so the founder avoids a separate compliance layer. Inventory hold on cart (released on abandonment) prevents oversells under concurrent checkout.

### In short
Sanity for PIM with ISR cache, Postgres for price + inventory, Stripe Checkout for tax, inventory hold on cart.`,
    executive_blueprint_md: `## Executive Blueprint

Shoppers browse a Sanity-driven catalog rendered with ISR; add variants to a server-side cart; the cart holds inventory; Stripe Checkout collects payment and computes tax; the webhook mints the order, releases the hold against the sale, and triggers receipt + shipping notifications; abandoned carts fire a 24h recovery email cadence.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Catalog drift**: a Sanity edit during checkout can change the title; never trust Sanity for the price at checkout.
- ⚠️ **Inventory race**: two carts hold the last unit; resolve at checkout via row-level lock on inventory_levels.
- ⚠️ **Cart recovery deliverability**: spammy if you blast every cart; gate on time-in-cart + value floor.
- ⚠️ **Tax jurisdiction**: Stripe Checkout's tax requires registered jurisdictions; document the founder's scope from day one.
- ⚠️ **Refund-flow inventory**: a refund must return units; never silently restock; surface a manual review.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 3 weeks

### Sprint 1: Catalog + PDP (Week 1)
#### Authentication, Clerk
- Wire Clerk middleware to gate \`/account/*\` and \`/admin/*\`; \`/shop/*\` stays public.
- Mirror sign-ups into Supabase \`users\` on first request; carry a \`role\` of shopper or admin.
- Build the order-history view for signed-in shoppers.
#### PIM, Sanity
- Define schemas in Sanity Studio: product, variant, brand, merchandising block.
- Build the Studio for the catalog team; lock the price field with a Studio comment pointing to Postgres.
- Wire Sanity webhooks to revalidate ISR tags on publish so PDPs refresh on edit.
#### Storefront, Next.js
- Build the home + category + PDP pages reading from Sanity via GROQ; ISR with tag-based revalidation.
- Resolve the variant SKU on the PDP from Postgres so the displayed price is the source of truth.

### Sprint 2: Cart + Inventory Hold + Checkout (Week 2)
#### Data Model, Supabase
- Provision \`users\`, \`products\`, \`variants\`, \`inventory_levels\`, \`carts\`, \`cart_items\`, \`orders\`, \`order_items\`, \`cart_recovery_emails\`, \`processed_webhooks\` tables.
- RLS: shoppers see their own carts + orders; admins see everything within their store.
- Mirror Sanity product + variant ids into \`products\` + \`variants\` so foreign keys hold.
#### Cart with Inventory Hold
- Server-side cart keyed on \`(user_id, session_id)\`; cart_items reference variant rows.
- On add-to-cart, take an inventory hold: \`UPDATE inventory_levels SET held = held + 1\` with a \`hold_expires_at = now() + 15m\` per cart_items row.
- A background job releases expired holds every minute.
#### Stripe Checkout, Stripe
- On checkout start, server hands Stripe Checkout the cart_items as line items; tax computed by Stripe.
- Webhook on \`checkout.session.completed\` mints \`orders\` + \`order_items\`; releases hold and decrements stock atomically; sends the receipt via Resend.

### Sprint 3: Abandoned-Cart Recovery + Polish (Week 3)
#### Abandoned-Cart Cadence
- A cron scans carts that have been idle for 24h with at least one item and a logged-in shopper.
- Send the first recovery email; cap at three sends over seven days.
- Record every send into \`cart_recovery_emails\` with the trigger reason + send time.
#### Order Management, Next.js admin
- Admin order view: filter by status, drill into line items, manually refund via the Stripe Refund API.
- A refund flips order status to \`refunded\` AND queues an inventory review (no silent restock).
- Shipping webhook updates fulfillment status + sends the shipping notification via Resend.
#### Polish
- Add Sentry tags \`cart_id\`, \`order_id\`, \`variant_id\` to every breadcrumb.
- Set up R2 bucket for variant photo uploads from Studio + bulk-import CSVs.
- Run an end-to-end test: 100 simultaneous carts of the same single-stock variant; only one wins checkout, ninety-nine fail gracefully with inventory-released messaging.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (18)
        { id: 'shopper_arrives', position: { x: 0, y: 0 }, data: { label: 'Shopper Arrives', subtext: 'Anonymous visitor lands on the home page; ISR-cached pages serve instantly.' }, type: 'input', role: 'primary' },
        { id: 'sanity_read', position: { x: 0, y: 0 }, data: { label: 'Read PIM Catalog', subtext: 'Next.js reads the catalog from Sanity via GROQ; the cached response renders the storefront.' }, type: 'process', role: 'primary' },
        { id: 'pdp_render', position: { x: 0, y: 0 }, data: { label: 'Render PDP', subtext: 'Product detail page hydrates with Sanity copy and the Postgres-sourced variant price.' }, type: 'process', role: 'primary' },
        { id: 'select_variant', position: { x: 0, y: 0 }, data: { label: 'Select Variant', subtext: 'Shopper picks size + color; client resolves the matching SKU and current price.' }, type: 'process', role: 'primary' },
        { id: 'authenticate', position: { x: 0, y: 0 }, data: { label: 'Authenticate', subtext: 'Clerk authenticates the shopper before any cart write; anonymous carts persist via session id.' }, type: 'process', role: 'primary' },
        { id: 'add_to_cart', position: { x: 0, y: 0 }, data: { label: 'Add to Cart', subtext: 'Server creates or updates the cart_items row tied to the cart for this shopper.' }, type: 'process', role: 'primary' },
        { id: 'inventory_hold', position: { x: 0, y: 0 }, data: { label: 'Hold Inventory', subtext: 'Server takes a 15-minute hold on the variant stock and stores hold_expires_at.' }, type: 'process', role: 'primary' },
        { id: 'cart_review', position: { x: 0, y: 0 }, data: { label: 'Review Cart', subtext: 'Cart page summarizes the line items and the total; shopper proceeds to checkout.' }, type: 'process', role: 'primary' },
        { id: 'inventory_check', position: { x: 0, y: 0 }, data: { label: 'Inventory Available?', subtext: 'Server re-checks inventory under row-level lock before handing off to Stripe.' }, type: 'decision', role: 'primary' },
        { id: 'stripe_checkout', position: { x: 0, y: 0 }, data: { label: 'Stripe Checkout', subtext: 'Stripe Checkout collects payment + tax; client_reference_id carries the cart id.' }, type: 'process', role: 'primary' },
        { id: 'webhook_dedupe', position: { x: 0, y: 0 }, data: { label: 'Webhook Dedupe', subtext: 'Server checks processed_webhooks by Stripe event id before any side effects.' }, type: 'process', role: 'primary' },
        { id: 'mint_order', position: { x: 0, y: 0 }, data: { label: 'Mint Order', subtext: 'Server inserts orders + order_items; releases hold and decrements stock atomically.' }, type: 'process', role: 'primary' },
        { id: 'send_receipt', position: { x: 0, y: 0 }, data: { label: 'Send Receipt', subtext: 'Resend delivers the receipt to the shopper with line items and the shipping ETA.' }, type: 'process', role: 'primary' },
        { id: 'abandoned_scan', position: { x: 0, y: 0 }, data: { label: 'Scan Abandoned Carts', subtext: 'Cron queries carts idle for 24h with at least one item and a logged-in shopper.' }, type: 'process', role: 'primary' },
        { id: 'recovery_email', position: { x: 0, y: 0 }, data: { label: 'Send Recovery Email', subtext: 'Resend sends the abandoned-cart recovery email; log row written to cart_recovery_emails.' }, type: 'process', role: 'primary' },
        { id: 'release_holds', position: { x: 0, y: 0 }, data: { label: 'Release Expired Holds', subtext: 'Cron releases inventory holds whose hold_expires_at is past; returns stock to available.' }, type: 'process', role: 'primary' },
        { id: 'ship_webhook', position: { x: 0, y: 0 }, data: { label: 'Shipping Webhook', subtext: 'Carrier webhook updates order fulfillment status and triggers the shipping notification.' }, type: 'process', role: 'primary' },
        { id: 'order_delivered', position: { x: 0, y: 0 }, data: { label: 'Order Delivered', subtext: 'Order status flips to delivered; admin dashboard surfaces it for review.' }, type: 'output', role: 'primary' },
        // TOOL NODES (8)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_sanity', position: { x: 0, y: 0 }, data: { label: 'Sanity' }, type: 'default', role: 'tool' },
        { id: 'tool_r2', position: { x: 0, y: 0 }, data: { label: 'Cloudflare R2' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
        { id: 'tool_sentry', position: { x: 0, y: 0 }, data: { label: 'Sentry' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES
        { id: 'e_arrive_read', source: 'shopper_arrives', target: 'sanity_read', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_read_pdp', source: 'sanity_read', target: 'pdp_render', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_pdp_variant', source: 'pdp_render', target: 'select_variant', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_variant_auth', source: 'select_variant', target: 'authenticate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_add', source: 'authenticate', target: 'add_to_cart', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_add_hold', source: 'add_to_cart', target: 'inventory_hold', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_hold_review', source: 'inventory_hold', target: 'cart_review', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_review_check', source: 'cart_review', target: 'inventory_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_check_checkout', source: 'inventory_check', target: 'stripe_checkout', kind: 'flow', animated: true, label: 'In stock', dependency_slot: null },
        { id: 'e_checkout_dedupe', source: 'stripe_checkout', target: 'webhook_dedupe', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_dedupe_mint', source: 'webhook_dedupe', target: 'mint_order', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_mint_receipt', source: 'mint_order', target: 'send_receipt', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_receipt_scan', source: 'send_receipt', target: 'abandoned_scan', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_scan_recovery', source: 'abandoned_scan', target: 'recovery_email', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_recovery_release', source: 'recovery_email', target: 'release_holds', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_release_ship', source: 'release_holds', target: 'ship_webhook', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_ship_delivered', source: 'ship_webhook', target: 'order_delivered', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_sanity_read_0', source: 'tool_next', target: 'sanity_read', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_pdp_render_1', source: 'tool_supabase', target: 'pdp_render', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_authenticate_2', source: 'tool_clerk', target: 'authenticate', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_stripe_inventory_check_3', source: 'tool_stripe', target: 'inventory_check', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_stripe_checkout_4', source: 'tool_stripe', target: 'stripe_checkout', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_webhook_dedupe_5', source: 'tool_stripe', target: 'webhook_dedupe', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_sanity_sanity_read_6', source: 'tool_sanity', target: 'sanity_read', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_sanity_pdp_render_7', source: 'tool_sanity', target: 'pdp_render', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_r2_shopper_arrives_8', source: 'tool_r2', target: 'shopper_arrives', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_resend_send_receipt_9', source: 'tool_resend', target: 'send_receipt', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_resend_recovery_email_10', source: 'tool_resend', target: 'recovery_email', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_sentry_shopper_arrives_11', source: 'tool_sentry', target: 'shopper_arrives', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors Clerk users so foreign keys + RLS work; carries shopper vs admin role.
CREATE TABLE IF NOT EXISTS users (
  user_id            TEXT PRIMARY KEY,
  email              TEXT NOT NULL,
  full_name          TEXT,
  role               TEXT NOT NULL DEFAULT 'shopper',     -- shopper | admin
  stripe_customer_id TEXT UNIQUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Products mirror Sanity ids so foreign keys hold; price + inventory live here.
CREATE TABLE IF NOT EXISTS products (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sanity_id    TEXT NOT NULL UNIQUE,
  title        TEXT NOT NULL,
  slug         TEXT NOT NULL UNIQUE,
  status       TEXT NOT NULL DEFAULT 'active',           -- active | archived
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Variants carry the SKU pricing matrix and Stripe Price ids per variant.
CREATE TABLE IF NOT EXISTS variants (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id         UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sanity_variant_id  TEXT NOT NULL UNIQUE,
  sku                TEXT NOT NULL UNIQUE,
  size               TEXT,
  color              TEXT,
  price_cents        INTEGER NOT NULL CHECK (price_cents >= 0),
  currency           TEXT NOT NULL DEFAULT 'USD',
  stripe_price_id    TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS idx_variants_product ON variants(product_id);

-- Inventory levels: per-variant available + held; row-level lock at checkout.
CREATE TABLE IF NOT EXISTS inventory_levels (
  variant_id   UUID PRIMARY KEY REFERENCES variants(id) ON DELETE CASCADE,
  available    INTEGER NOT NULL CHECK (available >= 0),
  held         INTEGER NOT NULL DEFAULT 0 CHECK (held >= 0),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Carts: server-side; one row per (user_id, session_id) tuple.
CREATE TABLE IF NOT EXISTS carts (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  session_id    TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'open',            -- open | converted | abandoned | recovered
  abandoned_at  TIMESTAMPTZ,
  recovered_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id)
);
CREATE INDEX IF NOT EXISTS idx_carts_user_status ON carts(user_id, status);
CREATE INDEX IF NOT EXISTS idx_carts_abandoned ON carts(status, updated_at) WHERE status = 'open';

-- Cart items: one row per variant; carries the 15-minute inventory hold.
CREATE TABLE IF NOT EXISTS cart_items (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id          UUID NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  variant_id       UUID NOT NULL REFERENCES variants(id) ON DELETE RESTRICT,
  quantity         INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_cents INTEGER NOT NULL,                     -- snapshot at add-time
  hold_expires_at  TIMESTAMPTZ NOT NULL,
  UNIQUE (cart_id, variant_id)
);
CREATE INDEX IF NOT EXISTS idx_cart_items_expires ON cart_items(hold_expires_at);

-- Orders + order items.
CREATE TABLE IF NOT EXISTS orders (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                  TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  cart_id                  UUID REFERENCES carts(id) ON DELETE SET NULL,
  stripe_payment_intent_id TEXT NOT NULL UNIQUE,
  subtotal_cents           INTEGER NOT NULL,
  tax_cents                INTEGER NOT NULL DEFAULT 0,
  total_cents              INTEGER NOT NULL,
  currency                 TEXT NOT NULL DEFAULT 'USD',
  status                   TEXT NOT NULL DEFAULT 'paid', -- paid | fulfilled | delivered | refunded
  shipping_carrier         TEXT,
  shipping_tracking_id     TEXT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id         UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  variant_id       UUID NOT NULL REFERENCES variants(id) ON DELETE RESTRICT,
  quantity         INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_cents INTEGER NOT NULL,
  UNIQUE (order_id, variant_id)
);

-- Abandoned-cart recovery log: append-only; cap at three sends per cart over seven days.
CREATE TABLE IF NOT EXISTS cart_recovery_emails (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id      UUID NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  attempt      INTEGER NOT NULL CHECK (attempt BETWEEN 1 AND 3),
  reason       TEXT NOT NULL,                            -- idle_24h | second_chance | last_call
  sent_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cart_id, attempt)
);
CREATE INDEX IF NOT EXISTS idx_recovery_cart ON cart_recovery_emails(cart_id, sent_at DESC);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  stripe_event_id TEXT PRIMARY KEY,
  processed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: shoppers see only their carts + orders; admins read everything.
ALTER TABLE carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE cart_recovery_emails ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id            String   @id
  email              String
  full_name          String?
  role               String   @default("shopper")
  stripe_customer_id String?  @unique
  created_at         DateTime @default(now())
  carts              Cart[]
  orders             Order[]

  @@map("users")
}

model Product {
  id         String    @id @default(uuid())
  sanity_id  String    @unique
  title      String
  slug       String    @unique
  status     String    @default("active")
  created_at DateTime  @default(now())
  updated_at DateTime  @default(now())
  variants   Variant[]

  @@map("products")
}

model Variant {
  id                String           @id @default(uuid())
  product_id        String
  sanity_variant_id String           @unique
  sku               String           @unique
  size              String?
  color             String?
  price_cents       Int
  currency          String           @default("USD")
  stripe_price_id   String?          @unique
  product           Product          @relation(fields: [product_id], references: [id], onDelete: Cascade)
  inventory_level   InventoryLevel?
  cart_items        CartItem[]
  order_items       OrderItem[]

  @@index([product_id])
  @@map("variants")
}

model InventoryLevel {
  variant_id String   @id
  available  Int
  held       Int      @default(0)
  updated_at DateTime @default(now())
  variant    Variant  @relation(fields: [variant_id], references: [id], onDelete: Cascade)

  @@map("inventory_levels")
}

model Cart {
  id                    String                @id @default(uuid())
  user_id               String?
  session_id            String                @unique
  status                String                @default("open")
  abandoned_at          DateTime?
  recovered_at          DateTime?
  created_at            DateTime              @default(now())
  updated_at            DateTime              @default(now())
  user                  User?                 @relation(fields: [user_id], references: [user_id], onDelete: SetNull)
  cart_items            CartItem[]
  orders                Order[]
  cart_recovery_emails  CartRecoveryEmail[]

  @@index([user_id, status])
  @@map("carts")
}

model CartItem {
  id               String   @id @default(uuid())
  cart_id          String
  variant_id       String
  quantity         Int
  unit_price_cents Int
  hold_expires_at  DateTime
  cart             Cart     @relation(fields: [cart_id], references: [id], onDelete: Cascade)
  variant          Variant  @relation(fields: [variant_id], references: [id])

  @@unique([cart_id, variant_id])
  @@index([hold_expires_at])
  @@map("cart_items")
}

model Order {
  id                       String      @id @default(uuid())
  user_id                  String
  cart_id                  String?
  stripe_payment_intent_id String      @unique
  subtotal_cents           Int
  tax_cents                Int         @default(0)
  total_cents              Int
  currency                 String      @default("USD")
  status                   String      @default("paid")
  shipping_carrier         String?
  shipping_tracking_id     String?
  created_at               DateTime    @default(now())
  updated_at               DateTime    @default(now())
  user                     User        @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  cart                     Cart?       @relation(fields: [cart_id], references: [id], onDelete: SetNull)
  order_items              OrderItem[]

  @@index([user_id, created_at(sort: Desc)])
  @@map("orders")
}

model OrderItem {
  id               String  @id @default(uuid())
  order_id         String
  variant_id       String
  quantity         Int
  unit_price_cents Int
  order            Order   @relation(fields: [order_id], references: [id], onDelete: Cascade)
  variant          Variant @relation(fields: [variant_id], references: [id])

  @@unique([order_id, variant_id])
  @@map("order_items")
}

model CartRecoveryEmail {
  id       String   @id @default(uuid())
  cart_id  String
  attempt  Int
  reason   String
  sent_at  DateTime @default(now())
  cart     Cart     @relation(fields: [cart_id], references: [id], onDelete: Cascade)

  @@unique([cart_id, attempt])
  @@index([cart_id, sent_at(sort: Desc)])
  @@map("cart_recovery_emails")
}

model ProcessedWebhook {
  stripe_event_id String   @id
  processed_at    DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
  },
};

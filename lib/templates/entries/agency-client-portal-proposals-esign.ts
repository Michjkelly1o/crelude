import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 18 · Agency Client Portal with Proposals + E-sign ───────────────────
//
// Round 4 batch (Templates 16-20) — see docs/Templates-Implementation-Plan-2026-06.md
// § 2-quater for the spec.
//
// Architect's note focus: WHY home-grown e-sign over DocuSign at MVP (the
// legal weight comes from typed-name + IP + UA + timestamp + immutable
// storage — same as DocuSign's basic tier; ESIGN/E-IDAS hold for typed
// signatures; document the user out of the build path when they need
// notarized signatures), WHY proposal versioning as append-only revisions
// (a proposal IS its current_revision_id pointer; old revisions stay
// frozen for audit), WHY deposit flow via Stripe Payment Link generated
// AFTER the signature lands (the deposit is consideration, the signature
// is the offer), WHY signed PDFs in R2 with content-hash naming so the
// URL itself is tamper-evident.
export const AGENCY_CLIENT_PORTAL_PROPOSALS_ESIGN: Template = {
  template_id: 'agency-client-portal-proposals-esign',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'Agency Client Portal with Proposals + E-sign',
    description:
      'Agencies send branded proposals, collect typed e-signatures, take a deposit via Stripe Payment Link, and archive signed PDFs in R2 as the audit trail of record.',
    category_tags: ['agency', 'b2b', 'client-tool', 'saas'],
    canonical_stack: [
      'next-js',
      'supabase',
      'clerk',
      'stripe',
      'resend',
      'cloudflare-r2',
      'sentry',
    ],
    accent: '#e0d0c8',
    icon: 'FileSignature',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$50/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the agency dashboard, proposal editor, public proposal-view + sign page, and the signed-PDF viewer.',
      supabase:
        'Postgres + RLS holds clients, proposals, append-only revisions, signatures, deposits, and processed webhooks.',
      clerk:
        'Verifies agency-user identity; clients access proposals via signed magic-link tokens, no Clerk login needed.',
      stripe:
        'Stripe Payment Links carry the deposit amount and currency; webhooks reconcile deposit state.',
      resend:
        'Sends proposal-ready, revision-requested, signature-received, deposit-paid, and deposit-overdue emails.',
      'cloudflare-r2':
        'Hosts signed PDFs with content-hash naming so the URL is tamper-evident; archive of record for audits.',
      sentry:
        'Captures Stripe webhook signature failures, PDF render errors, and signature-event integrity warnings.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · Stripe · Resend · Cloudflare R2 · Sentry

## System adjustments

- **Added:** Resend
- **Added:** Cloudflare R2

## Architectural rationale
The payment-rule reached for Resend the moment Stripe entered the stack: proposal-ready, signature-received, deposit-paid, and deposit-overdue notices all need a transactional sender. The media-rule added R2 because the signed PDF is the audit-of-record artifact; storing it in object storage with content-hash naming makes the URL itself tamper-evident (a single byte change in the PDF changes the hash and breaks the URL). Home-grown e-sign over DocuSign at MVP is the right move because legal weight comes from typed-name + IP + UA + timestamp + immutable storage and ESIGN/E-IDAS recognize typed signatures; the document carves out a fallback path for notarized signatures. Proposal versioning is append-only revisions where the proposal IS a pointer to its current_revision_id and old revisions stay frozen for audit. The Stripe Payment Link is generated AFTER the signature lands because legally the deposit is consideration and the signature is the offer — generating the deposit link before signature would invert the order.

### In short
Append-only revisions for audit, post-signature Payment Link for legal order, content-hashed signed PDFs in R2 for tamper-evidence.`,
    executive_blueprint_md: `## Executive Blueprint

The agency drafts a proposal as append-only revisions; the client opens the public proposal link, types their signature with IP + UA captured, hits submit; the server renders the signed PDF, hashes the content, uploads to R2; a Stripe Payment Link for the deposit is generated and emailed; Stripe webhook reconciles the deposit; the dashboard shows the proposal status from draft → sent → signed → deposited.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Revision race**: client signs revision A while agency publishes B; lock the proposal during signing.
- ⚠️ **IP spoofing**: a client behind a corporate VPN shows shared IP; capture User-Agent + timestamp as well.
- ⚠️ **PDF rendering drift**: typography varies across runs; pin the renderer version + log it on the signature.
- ⚠️ **Deposit-link replay**: an old Payment Link URL works after the invoice changes; expire and regenerate.
- ⚠️ **Notarization gap**: typed e-sign does not cover notarized docs; redirect to a real e-sign vendor for those.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 3 weeks

### Sprint 1: Foundation + Client Model (Week 1)
#### Agency Authentication, Clerk
- Wire Clerk middleware to gate \`/app/*\`; the public proposal pages stay open via magic-link tokens.
- Mirror agency users into Supabase \`users\`; one agency per deployment for MVP.
- Build the dashboard scaffold: clients list, proposals list, signed-archive list.
#### Data Model, Supabase
- Provision \`users\`, \`clients\`, \`proposals\`, \`proposal_revisions\`, \`signatures\`, \`deposits\`, \`processed_webhooks\` tables.
- RLS: the agency sees everything for its clients; magic-link tokens authorize specific clients to specific proposals.
- Build the client onboarding flow: name, billing email, billing address, currency.

### Sprint 2: Proposal Versioning + Signing (Week 2)
#### Proposal Editor
- Build the editor that ALWAYS appends a new \`proposal_revisions\` row on save; the proposal's \`current_revision_id\` points at the latest.
- Each revision carries body_md + total_cents + currency + deposit_pct frozen at the time of save.
- Build the public proposal-view URL: \`/p/[token]\` where the token resolves to a single revision (NOT the proposal pointer).
#### Typed E-Sign Flow
- Sign form captures typed name + signed_at + IP (from req headers) + user_agent.
- On submit, the server: validates the revision is still the proposal's current_revision_id (re-checks under row lock).
- Server inserts \`signatures\` row (append-only) and renders the signed PDF.
- Compute sha256 of the PDF bytes; upload to R2 at \`signed/{hash}.pdf\`; store the hash + URL on the signature row.

### Sprint 3: Deposit + Receipt + Polish (Week 3)
#### Deposit Flow, Stripe
- After signature, server creates a Stripe Payment Link with the deposit amount; persists the link id into \`deposits\`.
- Resend emails the client the signed-PDF link + the Stripe Payment Link.
- Wire \`/api/stripe/webhook\` on \`checkout.session.completed\`: flip deposits.status to paid, send the receipt.
- Build the deposit-overdue cadence: nightly cron + Resend send 3d, 7d, 14d after issue.
#### Dashboard + Audit
- Build the per-proposal audit timeline: revisions → signatures → deposits → receipts.
- Build the signed-archive viewer: filter by client, drill into the signed PDF (read straight from R2 via the hash URL).
- Add Sentry tags \`proposal_id\`, \`revision_id\`, \`signature_id\` to every breadcrumb.
- End-to-end test: send proposal, revise, sign, deposit, mark as project-active.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (17)
        { id: 'agency_signin', position: { x: 0, y: 0 }, data: { label: 'Agency Sign-In', subtext: 'Agency user authenticates with Clerk and opens the dashboard.' }, type: 'input', role: 'primary' },
        { id: 'authenticate', position: { x: 0, y: 0 }, data: { label: 'Authenticate', subtext: 'Clerk verifies the session; server resolves the agency user id for RLS.' }, type: 'process', role: 'primary' },
        { id: 'create_client', position: { x: 0, y: 0 }, data: { label: 'Create Client', subtext: 'Agency drafts a client row with billing email, currency, and address.' }, type: 'process', role: 'primary' },
        { id: 'draft_proposal', position: { x: 0, y: 0 }, data: { label: 'Draft Proposal', subtext: 'Agency drafts the proposal body, total cents, currency, and deposit percentage.' }, type: 'process', role: 'primary' },
        { id: 'save_revision', position: { x: 0, y: 0 }, data: { label: 'Save Revision', subtext: 'Each save appends a proposal_revisions row; the proposal pointer flips to the new revision.' }, type: 'process', role: 'primary' },
        { id: 'send_proposal_email', position: { x: 0, y: 0 }, data: { label: 'Send Proposal', subtext: 'Resend delivers the public proposal link + magic-link token to the client billing email.' }, type: 'process', role: 'primary' },
        { id: 'client_views', position: { x: 0, y: 0 }, data: { label: 'Client Views', subtext: 'Client opens /p/[token]; server fetches the revision pinned to that token.' }, type: 'process', role: 'primary' },
        { id: 'sign_decision', position: { x: 0, y: 0 }, data: { label: 'Client Signs?', subtext: 'Client either signs the revision OR requests changes; signing locks the revision.' }, type: 'decision', role: 'primary' },
        { id: 'capture_signature', position: { x: 0, y: 0 }, data: { label: 'Capture Signature', subtext: 'Server records typed name + IP + user_agent + timestamp into the signatures table.' }, type: 'process', role: 'primary' },
        { id: 'render_signed_pdf', position: { x: 0, y: 0 }, data: { label: 'Render Signed PDF', subtext: 'Server renders the PDF with signature block; computes sha256 of the bytes.' }, type: 'process', role: 'primary' },
        { id: 'upload_pdf_r2', position: { x: 0, y: 0 }, data: { label: 'Upload PDF to R2', subtext: 'Signed PDF uploaded to R2 at signed/{hash}.pdf; URL is tamper-evident.' }, type: 'process', role: 'primary' },
        { id: 'create_payment_link', position: { x: 0, y: 0 }, data: { label: 'Create Payment Link', subtext: 'Server creates the Stripe Payment Link with the deposit amount; persists into deposits.' }, type: 'process', role: 'primary' },
        { id: 'email_signed_link', position: { x: 0, y: 0 }, data: { label: 'Email Signed PDF + Link', subtext: 'Resend delivers the signed PDF URL + the Stripe Payment Link to the client.' }, type: 'process', role: 'primary' },
        { id: 'deposit_webhook', position: { x: 0, y: 0 }, data: { label: 'Deposit Webhook', subtext: 'Stripe checkout.session.completed; server dedupes on processed_webhooks.' }, type: 'process', role: 'primary' },
        { id: 'mark_deposit_paid', position: { x: 0, y: 0 }, data: { label: 'Mark Deposit Paid', subtext: 'Server flips deposits.status to paid and sends the deposit receipt via Resend.' }, type: 'process', role: 'primary' },
        { id: 'overdue_cadence', position: { x: 0, y: 0 }, data: { label: 'Overdue Cadence', subtext: 'Nightly cron sends 3d, 7d, 14d reminders if deposit stays unpaid; records each send.' }, type: 'process', role: 'primary' },
        { id: 'project_active', position: { x: 0, y: 0 }, data: { label: 'Project Active', subtext: 'Once deposit lands, the dashboard surfaces the project as active and ready for kickoff.' }, type: 'output', role: 'primary' },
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
        // FLOW EDGES
        { id: 'e_signin_auth', source: 'agency_signin', target: 'authenticate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_client', source: 'authenticate', target: 'create_client', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_client_draft', source: 'create_client', target: 'draft_proposal', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_draft_save', source: 'draft_proposal', target: 'save_revision', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_save_send', source: 'save_revision', target: 'send_proposal_email', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_send_view', source: 'send_proposal_email', target: 'client_views', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_view_sign', source: 'client_views', target: 'sign_decision', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_sign_capture', source: 'sign_decision', target: 'capture_signature', kind: 'flow', animated: true, label: 'Signed', dependency_slot: null },
        { id: 'e_capture_render', source: 'capture_signature', target: 'render_signed_pdf', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_render_upload', source: 'render_signed_pdf', target: 'upload_pdf_r2', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_upload_link', source: 'upload_pdf_r2', target: 'create_payment_link', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_link_email', source: 'create_payment_link', target: 'email_signed_link', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_email_webhook', source: 'email_signed_link', target: 'deposit_webhook', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_webhook_paid', source: 'deposit_webhook', target: 'mark_deposit_paid', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_paid_overdue', source: 'mark_deposit_paid', target: 'overdue_cadence', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_overdue_active', source: 'overdue_cadence', target: 'project_active', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_agency_signin_0', source: 'tool_next', target: 'agency_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_agency_signin_1', source: 'tool_supabase', target: 'agency_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_agency_signin_2', source: 'tool_clerk', target: 'agency_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_clerk_authenticate_3', source: 'tool_clerk', target: 'authenticate', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_stripe_create_payment_link_4', source: 'tool_stripe', target: 'create_payment_link', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_email_signed_link_5', source: 'tool_stripe', target: 'email_signed_link', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_deposit_webhook_6', source: 'tool_stripe', target: 'deposit_webhook', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_resend_send_proposal_email_7', source: 'tool_resend', target: 'send_proposal_email', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_resend_email_signed_link_8', source: 'tool_resend', target: 'email_signed_link', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_resend_mark_deposit_paid_9', source: 'tool_resend', target: 'mark_deposit_paid', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_r2_upload_pdf_r2_10', source: 'tool_r2', target: 'upload_pdf_r2', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_sentry_agency_signin_11', source: 'tool_sentry', target: 'agency_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors Clerk users so foreign keys + RLS work; agency-side identity.
CREATE TABLE IF NOT EXISTS users (
  user_id    TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  full_name  TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Clients: one row per client the agency works with.
CREATE TABLE IF NOT EXISTS clients (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_user_id    TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  name              TEXT NOT NULL,
  billing_email     TEXT NOT NULL,
  billing_address   TEXT,
  default_currency  TEXT NOT NULL DEFAULT 'USD',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_clients_agency ON clients(agency_user_id);

-- Proposals: the pointer record; current_revision_id flips on save.
CREATE TABLE IF NOT EXISTS proposals (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id            UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  agency_user_id       TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  title                TEXT NOT NULL,
  status               TEXT NOT NULL DEFAULT 'draft',         -- draft | sent | signed | deposit_paid | project_active | revoked
  current_revision_id  UUID,                                   -- nullable on first draft
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_proposals_client_status ON proposals(client_id, status);

-- Proposal revisions: append-only; never UPDATE or DELETE existing rows.
CREATE TABLE IF NOT EXISTS proposal_revisions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id       UUID NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  body_md           TEXT NOT NULL,
  total_cents       INTEGER NOT NULL CHECK (total_cents >= 0),
  currency          TEXT NOT NULL DEFAULT 'USD',
  deposit_pct       INTEGER NOT NULL CHECK (deposit_pct BETWEEN 0 AND 100),
  magic_link_token  TEXT NOT NULL UNIQUE,                       -- pinned to this revision
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_revisions_proposal ON proposal_revisions(proposal_id, created_at DESC);

-- Signatures: append-only audit trail; one row per signing event.
CREATE TABLE IF NOT EXISTS signatures (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  revision_id       UUID NOT NULL REFERENCES proposal_revisions(id) ON DELETE RESTRICT,
  typed_name        TEXT NOT NULL,
  signer_email      TEXT NOT NULL,
  ip                TEXT NOT NULL,
  user_agent        TEXT NOT NULL,
  signed_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  pdf_sha256        TEXT NOT NULL UNIQUE,
  pdf_r2_key        TEXT NOT NULL,                              -- signed/{hash}.pdf
  renderer_version  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_signatures_revision ON signatures(revision_id);

-- Deposits: one row per signature; tracks the Stripe Payment Link lifecycle.
CREATE TABLE IF NOT EXISTS deposits (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  signature_id             UUID NOT NULL UNIQUE REFERENCES signatures(id) ON DELETE CASCADE,
  amount_cents             INTEGER NOT NULL CHECK (amount_cents >= 0),
  currency                 TEXT NOT NULL DEFAULT 'USD',
  stripe_payment_link_id   TEXT NOT NULL UNIQUE,
  stripe_payment_link_url  TEXT NOT NULL,
  status                   TEXT NOT NULL DEFAULT 'pending',      -- pending | paid | overdue
  paid_at                  TIMESTAMPTZ,
  overdue_reminders_sent   INTEGER NOT NULL DEFAULT 0,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_deposits_status ON deposits(status, created_at DESC);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  stripe_event_id TEXT PRIMARY KEY,
  processed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: agency sees only its own clients + proposals; magic-link tokens authorize client views.
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE proposal_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE signatures ENABLE ROW LEVEL SECURITY;
ALTER TABLE deposits ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id    String     @id
  email      String
  full_name  String?
  created_at DateTime   @default(now())
  clients    Client[]
  proposals  Proposal[]

  @@map("users")
}

model Client {
  id               String     @id @default(uuid())
  agency_user_id   String
  name             String
  billing_email    String
  billing_address  String?
  default_currency String     @default("USD")
  created_at       DateTime   @default(now())
  agency_user      User       @relation(fields: [agency_user_id], references: [user_id], onDelete: Cascade)
  proposals        Proposal[]

  @@index([agency_user_id])
  @@map("clients")
}

model Proposal {
  id                  String              @id @default(uuid())
  client_id           String
  agency_user_id      String
  title               String
  status              String              @default("draft")
  current_revision_id String?
  created_at          DateTime            @default(now())
  updated_at          DateTime            @default(now())
  client              Client              @relation(fields: [client_id], references: [id], onDelete: Cascade)
  agency_user         User                @relation(fields: [agency_user_id], references: [user_id], onDelete: Cascade)
  revisions           ProposalRevision[]

  @@index([client_id, status])
  @@map("proposals")
}

model ProposalRevision {
  id               String      @id @default(uuid())
  proposal_id      String
  body_md          String
  total_cents      Int
  currency         String      @default("USD")
  deposit_pct      Int
  magic_link_token String      @unique
  created_at       DateTime    @default(now())
  proposal         Proposal    @relation(fields: [proposal_id], references: [id], onDelete: Cascade)
  signatures       Signature[]

  @@index([proposal_id, created_at(sort: Desc)])
  @@map("proposal_revisions")
}

model Signature {
  id               String           @id @default(uuid())
  revision_id      String
  typed_name       String
  signer_email     String
  ip               String
  user_agent       String
  signed_at        DateTime         @default(now())
  pdf_sha256       String           @unique
  pdf_r2_key       String
  renderer_version String
  revision         ProposalRevision @relation(fields: [revision_id], references: [id])
  deposit          Deposit?

  @@index([revision_id])
  @@map("signatures")
}

model Deposit {
  id                       String    @id @default(uuid())
  signature_id             String    @unique
  amount_cents             Int
  currency                 String    @default("USD")
  stripe_payment_link_id   String    @unique
  stripe_payment_link_url  String
  status                   String    @default("pending")
  paid_at                  DateTime?
  overdue_reminders_sent   Int       @default(0)
  created_at               DateTime  @default(now())
  signature                Signature @relation(fields: [signature_id], references: [id], onDelete: Cascade)

  @@index([status, created_at(sort: Desc)])
  @@map("deposits")
}

model ProcessedWebhook {
  stripe_event_id String   @id
  processed_at    DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
  },
};

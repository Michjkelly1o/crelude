import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 3 · Real-Time Collaborative Workspace ──────────────────────────────────
//
// 2026-06 template refresh — Template 3 of the new 5. Complexity: High.
// See docs/Templates-Implementation-Plan-2026-06.md § 2.3 for the full spec.
//
// Architect's note focus: WHY Liveblocks over raw Supabase Realtime (CRDT
// abstraction + presence in one SDK), WHY Clerk Organizations over single-user
// auth (per-org scopes), WHY per-document ACLs in addition to org membership.
export const REALTIME_COLLABORATIVE_WORKSPACE: Template = {
  template_id: 'realtime-collaborative-workspace',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'Real-Time Collaborative Workspace',
    description:
      'Notion-style team workspace with live cursors, presence, threaded comments, and per-document ACLs.',
    category_tags: ['saas', 'collaboration', 'realtime', 'b2b'],
    canonical_stack: ['next-js', 'supabase', 'clerk', 'Liveblocks', 'stripe', 'resend'],
    accent: '#dce8f3',
    icon: 'Users',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$50/mo' },
      blind_spots: { label: 'Blind spots', value: '4' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the workspace shell, doc editor pages, and API routes that mint Liveblocks auth tokens.',
      'supabase':
        'Postgres stores orgs, docs, ACLs, and threads; RLS scopes every row by org_id.',
      'clerk':
        'Clerk Organizations issue org-scoped user ids that gate ACL writes and presence-room joins.',
      'Liveblocks':
        'Drives live cursors, presence, and CRDT-merged edits without writing conflict resolution.',
      'stripe':
        'Subscription Checkout gates paid tiers; plan controls workspace count and member cap.',
      'resend':
        'Comment mentions, doc invites, and weekly digests all go through one transactional API.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · Liveblocks · Stripe · Resend

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule reached in for Resend the moment Stripe joined the stack: subscription receipts, plan-change confirmations, and dunning emails all need a transactional sender, so we bake one in. Liveblocks over raw Supabase Realtime: CRDTs abstract conflict resolution and presence in one SDK. Clerk Organizations over single-user auth give per-org permission scopes for free.

### In short
Liveblocks for CRDT collaboration, Clerk Organizations for per-org scopes, Supabase as the audit store, Resend so every Stripe lifecycle event leaves an audit trail.`,
    executive_blueprint_md: `## Executive Blueprint

A team workspace where members co-edit documents live with cursors, presence, and threaded comments. Clerk Organizations scope permissions, Liveblocks handles CRDT sync, and Supabase stores docs and audit history.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **CRDT growth**: every edit persists in the doc forever; add snapshot + purge to cap doc size.
- ⚠️ **Liveblocks token expiry**: tokens are short-lived; build a renewal endpoint and client retry.
- ⚠️ **ACL revoke race**: revoking access while connected won't kick the user; invalidate the room.
- ⚠️ **Mention storm**: @-mentioning a 50-person org fires 50 emails; batch + cap per minute.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 3 weeks

### Sprint 1: Foundation + Orgs (Week 1)
#### User Authentication, Clerk
- Enable Clerk Organizations in the dashboard; wire \`<OrganizationSwitcher>\` into the app shell.
- Mirror new sign-ups into a Supabase \`users\` row on first request.
- Mirror new orgs into an \`organizations\` row via Clerk's organization webhook.
#### Data Model, Supabase
- Provision \`users\`, \`organizations\`, \`workspaces\`, \`documents\`, \`document_acls\`, \`comments\`, \`doc_snapshots\`, \`audit_log\`, \`processed_webhooks\` tables.
- Write RLS policies scoped by org_id from the Clerk session JWT.
- Add the service-role server client for webhook handlers + Liveblocks token endpoint.

### Sprint 2: Documents + Liveblocks (Week 2)
#### Document Editor, Next.js
- Build the \`/d/[doc_id]\` editor route with a rich-text canvas (Lexical or Tiptap).
- Add a doc-creation flow scoped to the active workspace; insert into \`documents\` table.
- Build the ACL-grant UI for owners (invite by email, role selector).
#### Realtime Sync, Liveblocks
- Set up the Liveblocks project; mint short-lived JWTs from \`/api/liveblocks-auth\`.
- Wire \`<LiveblocksProvider>\` + presence hooks (cursor, selection) into the editor.
- Persist a CRDT snapshot to Supabase every ~30s; use it as the offline-read source.

### Sprint 3: Comments + Billing (Week 3)
#### Threaded Comments
- Build the inline comment popover; persist replies to \`comments\` with parent_id.
- Parse \`@\`-mentions on save; fan-out to \`mentions\` array; batch-send via Resend.
#### Subscription Gate, Stripe
- Create plan tiers (free / pro / team); wire Stripe Checkout per org.
- Build the \`/api/stripe/webhook\` handler with idempotency dedupe; update \`plan_tier\`, \`member_cap\`, \`doc_cap\` on \`organizations\`.
#### Launch Polish
- Sentry breadcrumbs on every \`audit_log\` write; tag \`user_id\` + \`org_id\`.
- Build the weekly digest email job (top docs, mentions, comments).
- Run an end-to-end test: 10 users in one doc editing at once; verify no merge drops.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (16) — end-to-end collaborative session with billing + audit
        { id: 'open_workspace', position: { x: 0, y: 0 }, data: { label: 'Open Workspace', subtext: 'User opens the workspace URL; Next.js renders the shell with the active org context.' }, type: 'input', role: 'primary' },
        { id: 'user_auth', position: { x: 0, y: 0 }, data: { label: 'User Authentication', subtext: 'Clerk verifies session and exposes the active org id used to gate every read and write.' }, type: 'process', role: 'primary' },
        { id: 'subscription_check', position: { x: 0, y: 0 }, data: { label: 'Subscription Check', subtext: 'Supabase row gates the org seat count and doc cap by current Stripe plan tier.' }, type: 'process', role: 'primary' },
        { id: 'select_workspace', position: { x: 0, y: 0 }, data: { label: 'Select Workspace', subtext: 'User picks a workspace from their org list; org_id locks for the rest of the session.' }, type: 'process', role: 'primary' },
        { id: 'permission_check', position: { x: 0, y: 0 }, data: { label: 'Permission Check', subtext: 'Server reads document_acls for the user role on the requested doc before any room join.' }, type: 'decision', role: 'primary' },
        { id: 'open_document', position: { x: 0, y: 0 }, data: { label: 'Open Document', subtext: 'Doc metadata loads from Supabase: title, owner, last snapshot, ACL summary.' }, type: 'process', role: 'primary' },
        { id: 'provision_room', position: { x: 0, y: 0 }, data: { label: 'Provision Liveblocks Room', subtext: 'Liveblocks room id equals doc id; first opener auto-creates the room with metadata.' }, type: 'process', role: 'primary' },
        { id: 'mint_auth_token', position: { x: 0, y: 0 }, data: { label: 'Mint Auth Token', subtext: 'Server signs a Liveblocks JWT scoped to the user and room with their permission level.' }, type: 'process', role: 'primary' },
        { id: 'connect_realtime', position: { x: 0, y: 0 }, data: { label: 'Connect Realtime', subtext: 'Client opens a Liveblocks WebSocket; presence and CRDT ops flow once handshake completes.' }, type: 'process', role: 'primary' },
        { id: 'broadcast_presence', position: { x: 0, y: 0 }, data: { label: 'Broadcast Presence', subtext: 'Cursor position and selection are mirrored to peers via the Liveblocks presence channel.' }, type: 'process', role: 'primary' },
        { id: 'apply_edits', position: { x: 0, y: 0 }, data: { label: 'Apply Edits (CRDT)', subtext: 'Local keystroke becomes a CRDT op, broadcasts to peers, and merges into their doc state.' }, type: 'process', role: 'primary' },
        { id: 'save_snapshot', position: { x: 0, y: 0 }, data: { label: 'Save Snapshot', subtext: 'Every ~30s the server snapshots the CRDT into Supabase JSON for offline read and audit.' }, type: 'process', role: 'primary' },
        { id: 'add_comment', position: { x: 0, y: 0 }, data: { label: 'Add Comment', subtext: 'Thread reply or new mention writes to the comments table with parent, author, and body.' }, type: 'process', role: 'primary' },
        { id: 'notify_mentions', position: { x: 0, y: 0 }, data: { label: 'Notify Mentions', subtext: 'Resend batches @-mentions per minute; one email per recipient with doc link and preview.' }, type: 'process', role: 'primary' },
        { id: 'audit_log', position: { x: 0, y: 0 }, data: { label: 'Write Audit Log', subtext: 'Every state change writes actor, action, doc_id, and timestamp to an immutable log.' }, type: 'process', role: 'primary' },
        { id: 'close_session', position: { x: 0, y: 0 }, data: { label: 'Close Session', subtext: 'Tab close flushes the final snapshot and removes the user from the Liveblocks presence.' }, type: 'output', role: 'primary' },
        // TOOL NODES (6)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_liveblocks', position: { x: 0, y: 0 }, data: { label: 'Liveblocks' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES (linear chain through one full collaborative session)
        { id: 'e_open_auth', source: 'open_workspace', target: 'user_auth', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_sub', source: 'user_auth', target: 'subscription_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_sub_select', source: 'subscription_check', target: 'select_workspace', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_select_perm', source: 'select_workspace', target: 'permission_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_perm_open', source: 'permission_check', target: 'open_document', kind: 'flow', animated: true, label: 'Allowed', dependency_slot: null },
        { id: 'e_open_provision', source: 'open_document', target: 'provision_room', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_provision_token', source: 'provision_room', target: 'mint_auth_token', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_token_connect', source: 'mint_auth_token', target: 'connect_realtime', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_connect_presence', source: 'connect_realtime', target: 'broadcast_presence', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_presence_edit', source: 'broadcast_presence', target: 'apply_edits', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_edit_snapshot', source: 'apply_edits', target: 'save_snapshot', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_snapshot_comment', source: 'save_snapshot', target: 'add_comment', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_comment_notify', source: 'add_comment', target: 'notify_mentions', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_notify_audit', source: 'notify_mentions', target: 'audit_log', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_audit_close', source: 'audit_log', target: 'close_session', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_open_workspace_0', source: 'tool_next', target: 'open_workspace', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_subscription_check_1', source: 'tool_supabase', target: 'subscription_check', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_supabase_open_document_2', source: 'tool_supabase', target: 'open_document', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_supabase_save_snapshot_3', source: 'tool_supabase', target: 'save_snapshot', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_user_auth_4', source: 'tool_clerk', target: 'user_auth', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_liveblocks_provision_room_5', source: 'tool_liveblocks', target: 'provision_room', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_liveblocks_mint_auth_token_6', source: 'tool_liveblocks', target: 'mint_auth_token', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_liveblocks_connect_realtime_7', source: 'tool_liveblocks', target: 'connect_realtime', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_liveblocks_broadcast_presence_8', source: 'tool_liveblocks', target: 'broadcast_presence', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_liveblocks_close_session_9', source: 'tool_liveblocks', target: 'close_session', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_stripe_subscription_check_10', source: 'tool_stripe', target: 'subscription_check', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_resend_notify_mentions_11', source: 'tool_resend', target: 'notify_mentions', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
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

-- Organizations mirror Clerk Organizations; plan tier controls caps.
CREATE TABLE IF NOT EXISTS organizations (
  org_id                 TEXT PRIMARY KEY,        -- Clerk org_... id
  name                   TEXT NOT NULL,
  stripe_subscription_id TEXT,
  plan_tier              TEXT NOT NULL DEFAULT 'free',  -- free | pro | team
  member_cap             INTEGER NOT NULL DEFAULT 5,
  doc_cap                INTEGER NOT NULL DEFAULT 10,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Workspaces: a logical grouping inside an org (e.g. "Engineering").
CREATE TABLE IF NOT EXISTS workspaces (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     TEXT NOT NULL REFERENCES organizations(org_id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_workspaces_org ON workspaces(org_id);

-- Documents live in a workspace; liveblocks_room_id mirrors the doc id.
CREATE TABLE IF NOT EXISTS documents (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id       UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  title              TEXT NOT NULL,
  liveblocks_room_id TEXT NOT NULL UNIQUE,
  created_by         TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_docs_workspace ON documents(workspace_id);

-- Per-document ACL: more granular than org membership.
CREATE TABLE IF NOT EXISTS document_acls (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  granted_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (document_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_acls_user ON document_acls(user_id);

-- CRDT snapshots: periodic flush for offline read + audit.
CREATE TABLE IF NOT EXISTS doc_snapshots (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id   UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  snapshot_json JSONB NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_snapshots_doc ON doc_snapshots(document_id, created_at DESC);

-- Comments: threaded via parent_id self-reference.
CREATE TABLE IF NOT EXISTS comments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  parent_id   UUID REFERENCES comments(id) ON DELETE CASCADE,  -- null = top-level
  author_id   TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  body        TEXT NOT NULL,
  mentions    TEXT[] NOT NULL DEFAULT '{}',  -- Clerk user ids @-mentioned
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_comments_doc ON comments(document_id, created_at DESC);

-- Audit log: every state change writes here.
CREATE TABLE IF NOT EXISTS audit_log (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  org_id        TEXT NOT NULL REFERENCES organizations(org_id) ON DELETE CASCADE,
  action        TEXT NOT NULL,  -- doc.created | doc.edited | acl.granted | comment.added
  document_id   UUID REFERENCES documents(id) ON DELETE SET NULL,
  metadata      JSONB,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_org ON audit_log(org_id, created_at DESC);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  stripe_event_id TEXT PRIMARY KEY,
  processed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: every read/write scoped by org_id from the Clerk session JWT.
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_acls ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE doc_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;`,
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
  workspaces   Workspace[]
  documents    Document[]
  acls         DocumentAcl[]
  comments     Comment[]
  audit_log    AuditLog[]

  @@map("users")
}

model Organization {
  org_id                 String     @id
  name                   String
  stripe_subscription_id String?
  plan_tier              String     @default("free")
  member_cap             Int        @default(5)
  doc_cap                Int        @default(10)
  created_at             DateTime   @default(now())
  workspaces             Workspace[]
  audit_log              AuditLog[]

  @@map("organizations")
}

model Workspace {
  id           String       @id @default(uuid())
  org_id       String
  name         String
  created_by   String
  created_at   DateTime     @default(now())
  organization Organization @relation(fields: [org_id], references: [org_id], onDelete: Cascade)
  creator      User         @relation(fields: [created_by], references: [user_id], onDelete: Cascade)
  documents    Document[]

  @@index([org_id])
  @@map("workspaces")
}

model Document {
  id                 String        @id @default(uuid())
  workspace_id       String
  title              String
  liveblocks_room_id String        @unique
  created_by         String
  created_at         DateTime      @default(now())
  updated_at         DateTime      @default(now())
  workspace          Workspace     @relation(fields: [workspace_id], references: [id], onDelete: Cascade)
  creator            User          @relation(fields: [created_by], references: [user_id], onDelete: Cascade)
  acls               DocumentAcl[]
  snapshots          DocSnapshot[]
  comments           Comment[]
  audit_log          AuditLog[]

  @@index([workspace_id])
  @@map("documents")
}

model DocumentAcl {
  id          String   @id @default(uuid())
  document_id String
  user_id     String
  role        String
  granted_at  DateTime @default(now())
  document    Document @relation(fields: [document_id], references: [id], onDelete: Cascade)
  user        User     @relation(fields: [user_id], references: [user_id], onDelete: Cascade)

  @@unique([document_id, user_id])
  @@index([user_id])
  @@map("document_acls")
}

model DocSnapshot {
  id            String   @id @default(uuid())
  document_id   String
  snapshot_json Json
  created_at    DateTime @default(now())
  document      Document @relation(fields: [document_id], references: [id], onDelete: Cascade)

  @@index([document_id, created_at(sort: Desc)])
  @@map("doc_snapshots")
}

model Comment {
  id          String    @id @default(uuid())
  document_id String
  parent_id   String?
  author_id   String
  body        String
  mentions    String[]
  created_at  DateTime  @default(now())
  document    Document  @relation(fields: [document_id], references: [id], onDelete: Cascade)
  parent      Comment?  @relation("CommentReplies", fields: [parent_id], references: [id], onDelete: Cascade)
  replies     Comment[] @relation("CommentReplies")
  author      User      @relation(fields: [author_id], references: [user_id], onDelete: Cascade)

  @@index([document_id, created_at(sort: Desc)])
  @@map("comments")
}

model AuditLog {
  id            String       @id @default(uuid())
  actor_user_id String
  org_id        String
  action        String
  document_id   String?
  metadata      Json?
  created_at    DateTime     @default(now())
  actor         User         @relation(fields: [actor_user_id], references: [user_id], onDelete: Cascade)
  organization  Organization @relation(fields: [org_id], references: [org_id], onDelete: Cascade)
  document      Document?    @relation(fields: [document_id], references: [id], onDelete: SetNull)

  @@index([org_id, created_at(sort: Desc)])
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


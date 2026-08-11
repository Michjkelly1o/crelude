import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 12 · Video Course Platform with Adaptive Streaming ──────────────────
//
// Round 3 batch (Templates 11-15) — see docs/Templates-Implementation-Plan-2026-06.md
// § 2-ter for the spec.
//
// Architect's note focus: WHY Mux for adaptive-bitrate playback over
// self-hosting HLS (transcoding is hours of FFmpeg work and Mux pricing
// scales linearly with minutes-watched), WHY R2 holds the source upload
// before Mux ingest (Mux deletes its master after transcode; R2 is the
// archive of record + the source of truth for re-encodes), WHY signed-
// playback-token per-enrollment so a leaked URL doesn't share-link the
// whole course, WHY lesson-progress checkpoint every 10s for resume +
// completion-cert eligibility.
export const VIDEO_COURSE_ADAPTIVE_STREAMING: Template = {
  template_id: 'video-course-adaptive-streaming',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'Video Course Platform with Adaptive Streaming',
    description:
      'Creators upload source videos to R2; Mux transcodes to adaptive-bitrate streams; students pay via Stripe; playback URLs are signed per enrollment; progress is checkpointed every 10s.',
    category_tags: ['edtech', 'video', 'saas', 'subscription'],
    canonical_stack: [
      'next-js',
      'supabase',
      'clerk',
      'mux',
      'stripe',
      'cloudflare-r2',
      'resend',
      'sentry',
    ],
    accent: '#dcd0e0',
    icon: 'PlayCircle',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$65/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the creator studio, public course pages, signed-token-gated player, and student dashboard.',
      supabase:
        'Postgres + RLS holds courses, modules, lessons, enrollments, lesson progress, Mux asset metadata, and playback token ledger.',
      clerk:
        'Verifies creator identity (course editor) and student identity (enrollment + progress writes).',
      mux:
        'Adaptive-bitrate transcoding from R2 source; serves playback via signed JWT URLs per enrollment.',
      stripe:
        'Stripe Checkout collects course payments (one-time or subscription); webhook mints enrollments.',
      'cloudflare-r2':
        'Hosts source video uploads before Mux ingest and remains the archive of record after transcode.',
      resend:
        'Sends purchase receipts, course-ready notices when Mux completes ingest, and completion certs.',
      sentry:
        'Captures Mux webhook signature failures, R2 multipart upload errors, and signed-token validation errors.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · Mux · Stripe · Cloudflare R2 · Resend · Sentry

## System adjustments

- **Added:** Resend
- **Added:** Cloudflare R2

## Architectural rationale
The payment-rule reached for Resend the moment Stripe Checkout entered the stack: receipts, course-ready notices when Mux completes ingest, and completion certs all need transactional delivery. The media-rule added R2 because Mux ingest expects a source URL it can pull from; R2 is also the archive of record after Mux finishes transcoding so a future re-encode does not require a fresh upload from the creator. Mux's adaptive bitrate streaming over self-hosted HLS saves the founder weeks of FFmpeg pipeline work, and Mux pricing scales linearly with minutes-watched instead of fixed compute time. Signed playback tokens per enrollment block share-linking, and 10-second progress checkpoints fund both resume-from-bookmark and per-segment completion certificate eligibility.

### In short
Mux for ABR streaming, R2 as the source archive, signed-tokens per enrollment, 10-second checkpoints for resume + cert.`,
    executive_blueprint_md: `## Executive Blueprint

Creators upload source videos to R2; Mux ingests and transcodes to adaptive-bitrate streams; students pay via Stripe Checkout; the webhook mints an enrollment row; playback is gated by a short-TTL signed JWT minted per enrollment; the player heartbeats progress every 10s; completion is computed from per-segment watch ratio.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Mux webhook ordering**: \`asset.ready\` can arrive before \`upload.created\` returns; key everything on the upload id.
- ⚠️ **Token replay**: signed tokens leak; keep TTL short and rotate keys via the dual-secret pattern.
- ⚠️ **Source archive cost**: R2 stores raw uploads forever by default; ship a cold-tier policy from day one.
- ⚠️ **Progress drift**: client clocks lie; checkpoint server-side from request time, never trust the body.
- ⚠️ **Resume scrub abuse**: students can fake completion by scrubbing; gate cert on per-segment watch ratio.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 3 weeks

### Sprint 1: Foundation + Course Model (Week 1)
#### User Authentication, Clerk
- Wire Clerk middleware to gate \`/studio/*\` and \`/learn/*\` routes.
- Mirror new sign-ups into Supabase \`users\`; carry a \`role\` of creator or student.
- Build the creator-studio scaffold with module and lesson tree CRUD.
#### Data Model, Supabase
- Provision \`users\`, \`courses\`, \`modules\`, \`lessons\`, \`mux_assets\`, \`enrollments\`, \`lesson_progress\`, \`playback_tokens\`, \`processed_webhooks\` tables.
- RLS policies: creators see their own courses; students see only their enrollments + progress.
- Build the upload-signing route that hands back an R2 presigned multipart upload URL per lesson.

### Sprint 2: Ingest + Playback (Week 2)
#### Source Upload, Cloudflare R2
- Creator uploads source video to R2 via the presigned URL; server records the key as the archive of record.
- On upload completion, the server calls Mux Video API with the R2 source URL to start ingest.
- Persist the Mux upload id and asset id on the \`mux_assets\` row linked to the lesson.
#### Mux Ingest Pipeline
- Receive Mux webhooks at \`/api/mux/webhook\`; verify signature; dedupe via processed_webhooks.
- On \`video.asset.ready\` flip the lesson status to \`ready\` and email the creator via Resend.
- On \`video.asset.errored\` capture to Sentry with creator + lesson context.
#### Playback Tokens
- Mint a signed playback JWT on every player open with claims \`(asset_id, enrollment_id, exp)\` — TTL 5 minutes.
- Persist the jti into \`playback_tokens\` so replay is detectable; the player re-mints on expiry.

### Sprint 3: Checkout + Progress + Cert (Week 3)
#### Stripe Checkout, Stripe
- Build the public course page; student clicks Buy and lands in Stripe Checkout (one-time price ids).
- Wire \`/api/stripe/webhook\` to dedupe on processed_webhooks; on \`checkout.session.completed\` insert the \`enrollments\` row tied to user + course.
- Send the welcome email via Resend with the first lesson link.
#### Progress Heartbeat
- Player POSTs \`{ lesson_id, current_time_seconds, watched_segments }\` every 10 seconds; server writes a new \`lesson_progress\` row only if the watched-segment delta is forward.
- A scrubbing student that jumps to the end never accumulates watched segments — completion stays gated.
#### Completion Cert
- Cron runs nightly to evaluate completion: lesson is "completed" when the union of watched segments covers ≥90% of asset duration.
- On all-lessons-completed: generate a PDF cert, upload to R2, send via Resend with a short-TTL link.
- Add Sentry tags \`course_id\`, \`enrollment_id\`, \`asset_id\` to every breadcrumb.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (16)
        { id: 'creator_signin', position: { x: 0, y: 0 }, data: { label: 'Creator Sign-In', subtext: 'Creator authenticates with Clerk and lands in the studio.' }, type: 'input', role: 'primary' },
        { id: 'authenticate', position: { x: 0, y: 0 }, data: { label: 'Authenticate', subtext: 'Clerk verifies the session; server resolves the creator id for RLS.' }, type: 'process', role: 'primary' },
        { id: 'build_course_tree', position: { x: 0, y: 0 }, data: { label: 'Build Course Tree', subtext: 'Creator drafts course, modules, and lessons in the studio editor.' }, type: 'process', role: 'primary' },
        { id: 'upload_source_r2', position: { x: 0, y: 0 }, data: { label: 'Upload Source to R2', subtext: 'Creator uploads source video to R2 via a presigned multipart URL.' }, type: 'process', role: 'primary' },
        { id: 'ingest_to_mux', position: { x: 0, y: 0 }, data: { label: 'Ingest to Mux', subtext: 'Server calls Mux with the R2 source URL; Mux pulls and starts ABR transcode.' }, type: 'process', role: 'primary' },
        { id: 'mux_webhook_ready', position: { x: 0, y: 0 }, data: { label: 'Mux Asset Ready', subtext: 'Mux webhook fires when transcode completes; lesson flips to ready.' }, type: 'process', role: 'primary' },
        { id: 'student_signin', position: { x: 0, y: 0 }, data: { label: 'Student Sign-In', subtext: 'Student authenticates with Clerk and browses the public course catalog.' }, type: 'process', role: 'primary' },
        { id: 'browse_course', position: { x: 0, y: 0 }, data: { label: 'Browse Course', subtext: 'Student picks a course; the page shows the curriculum and the buy button.' }, type: 'process', role: 'primary' },
        { id: 'stripe_checkout', position: { x: 0, y: 0 }, data: { label: 'Stripe Checkout', subtext: 'Stripe Checkout collects payment; client_reference_id carries the user id.' }, type: 'process', role: 'primary' },
        { id: 'stripe_webhook', position: { x: 0, y: 0 }, data: { label: 'Stripe Webhook', subtext: 'checkout.session.completed dedupes on processed_webhooks; idempotent.' }, type: 'process', role: 'primary' },
        { id: 'mint_enrollment', position: { x: 0, y: 0 }, data: { label: 'Mint Enrollment', subtext: 'Insert enrollments row linking user, course, and Stripe payment id.' }, type: 'process', role: 'primary' },
        { id: 'mint_playback_token', position: { x: 0, y: 0 }, data: { label: 'Mint Playback Token', subtext: 'Player open mints a 5-min signed JWT with asset id and enrollment id claims.' }, type: 'process', role: 'primary' },
        { id: 'start_player', position: { x: 0, y: 0 }, data: { label: 'Start Player', subtext: 'Mux player streams the ABR ladder using the signed playback URL.' }, type: 'process', role: 'primary' },
        { id: 'heartbeat_progress', position: { x: 0, y: 0 }, data: { label: 'Heartbeat Progress', subtext: 'Player POSTs watched-segment delta every 10s; server appends to lesson_progress.' }, type: 'process', role: 'primary' },
        { id: 'completion_check', position: { x: 0, y: 0 }, data: { label: 'Completion Reached?', subtext: 'Cron evaluates per-lesson watched ratio; flips enrollment to completed when all lessons clear 90%.' }, type: 'decision', role: 'primary' },
        { id: 'deliver_cert', position: { x: 0, y: 0 }, data: { label: 'Deliver Certificate', subtext: 'Server renders the PDF cert to R2 and emails via Resend with a short-TTL link.' }, type: 'output', role: 'primary' },
        // TOOL NODES (8)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_mux', position: { x: 0, y: 0 }, data: { label: 'Mux' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_r2', position: { x: 0, y: 0 }, data: { label: 'Cloudflare R2' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
        { id: 'tool_sentry', position: { x: 0, y: 0 }, data: { label: 'Sentry' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES
        { id: 'e_signin_auth', source: 'creator_signin', target: 'authenticate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_tree', source: 'authenticate', target: 'build_course_tree', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_tree_upload', source: 'build_course_tree', target: 'upload_source_r2', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_upload_ingest', source: 'upload_source_r2', target: 'ingest_to_mux', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_ingest_ready', source: 'ingest_to_mux', target: 'mux_webhook_ready', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_ready_student', source: 'mux_webhook_ready', target: 'student_signin', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_student_browse', source: 'student_signin', target: 'browse_course', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_browse_checkout', source: 'browse_course', target: 'stripe_checkout', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_checkout_webhook', source: 'stripe_checkout', target: 'stripe_webhook', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_webhook_enroll', source: 'stripe_webhook', target: 'mint_enrollment', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_enroll_token', source: 'mint_enrollment', target: 'mint_playback_token', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_token_player', source: 'mint_playback_token', target: 'start_player', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_player_heartbeat', source: 'start_player', target: 'heartbeat_progress', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_heartbeat_complete', source: 'heartbeat_progress', target: 'completion_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_complete_cert', source: 'completion_check', target: 'deliver_cert', kind: 'flow', animated: true, label: 'Completed', dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_creator_signin_0', source: 'tool_next', target: 'creator_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_creator_signin_1', source: 'tool_supabase', target: 'creator_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_creator_signin_2', source: 'tool_clerk', target: 'creator_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_clerk_authenticate_3', source: 'tool_clerk', target: 'authenticate', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_clerk_student_signin_4', source: 'tool_clerk', target: 'student_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_mux_ingest_to_mux_5', source: 'tool_mux', target: 'ingest_to_mux', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_mux_mux_webhook_ready_6', source: 'tool_mux', target: 'mux_webhook_ready', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_mux_start_player_7', source: 'tool_mux', target: 'start_player', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_stripe_stripe_checkout_8', source: 'tool_stripe', target: 'stripe_checkout', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_stripe_webhook_9', source: 'tool_stripe', target: 'stripe_webhook', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_stripe_mint_enrollment_10', source: 'tool_stripe', target: 'mint_enrollment', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_r2_upload_source_r2_11', source: 'tool_r2', target: 'upload_source_r2', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_r2_ingest_to_mux_12', source: 'tool_r2', target: 'ingest_to_mux', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_r2_deliver_cert_13', source: 'tool_r2', target: 'deliver_cert', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_resend_deliver_cert_14', source: 'tool_resend', target: 'deliver_cert', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_sentry_creator_signin_15', source: 'tool_sentry', target: 'creator_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors Clerk users so foreign keys + RLS work; carries creator vs student role.
CREATE TABLE IF NOT EXISTS users (
  user_id            TEXT PRIMARY KEY,
  email              TEXT NOT NULL,
  full_name          TEXT,
  role               TEXT NOT NULL DEFAULT 'student',     -- student | creator
  stripe_customer_id TEXT UNIQUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Courses: one row per published course; owned by a creator.
CREATE TABLE IF NOT EXISTS courses (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id    TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  slug          TEXT NOT NULL UNIQUE,
  description   TEXT,
  price_cents   INTEGER NOT NULL CHECK (price_cents >= 0),
  currency      TEXT NOT NULL DEFAULT 'USD',
  status        TEXT NOT NULL DEFAULT 'draft',            -- draft | published | archived
  cover_r2_key  TEXT,
  stripe_price_id TEXT UNIQUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_courses_creator ON courses(creator_id, created_at DESC);

-- Modules: ordered groups of lessons inside a course.
CREATE TABLE IF NOT EXISTS modules (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id   UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  sort_order  INTEGER NOT NULL,
  UNIQUE (course_id, sort_order)
);
CREATE INDEX IF NOT EXISTS idx_modules_course ON modules(course_id, sort_order);

-- Lessons: one row per video lesson under a module.
CREATE TABLE IF NOT EXISTS lessons (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id     UUID NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  description   TEXT,
  sort_order    INTEGER NOT NULL,
  status        TEXT NOT NULL DEFAULT 'uploading',        -- uploading | ingesting | ready | errored
  duration_secs INTEGER,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (module_id, sort_order)
);
CREATE INDEX IF NOT EXISTS idx_lessons_module ON lessons(module_id, sort_order);

-- Mux assets: keyed on the lesson; carries the R2 source + Mux upload + Mux playback id.
CREATE TABLE IF NOT EXISTS mux_assets (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id           UUID NOT NULL UNIQUE REFERENCES lessons(id) ON DELETE CASCADE,
  r2_source_key       TEXT NOT NULL,                     -- archive of record
  mux_upload_id       TEXT UNIQUE,
  mux_asset_id        TEXT UNIQUE,
  mux_playback_id     TEXT UNIQUE,                       -- signed playback id (not public)
  status              TEXT NOT NULL DEFAULT 'pending',   -- pending | ingesting | ready | errored
  duration_secs       INTEGER,
  errored_at          TIMESTAMPTZ,
  ready_at            TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enrollments: one row per purchase; created by Stripe webhook.
CREATE TABLE IF NOT EXISTS enrollments (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                  TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  course_id                UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  stripe_payment_intent_id TEXT NOT NULL,
  status                   TEXT NOT NULL DEFAULT 'active',  -- active | completed | refunded
  completed_at             TIMESTAMPTZ,
  enrolled_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, course_id)
);
CREATE INDEX IF NOT EXISTS idx_enrollments_user ON enrollments(user_id, enrolled_at DESC);

-- Lesson progress: append-only watched-segment deltas; never trust client clock.
CREATE TABLE IF NOT EXISTS lesson_progress (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id         UUID NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  lesson_id             UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  watched_segments      JSONB NOT NULL,                   -- e.g. [[0, 30], [45, 90]] in seconds
  current_time_seconds  INTEGER NOT NULL,
  reported_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_progress_enrollment ON lesson_progress(enrollment_id, lesson_id, reported_at DESC);

-- Playback token ledger: replay-detection across short-TTL signed JWTs.
CREATE TABLE IF NOT EXISTS playback_tokens (
  jti           TEXT PRIMARY KEY,
  enrollment_id UUID NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  mux_asset_id  TEXT NOT NULL,
  issued_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at    TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_playback_enrollment ON playback_tokens(enrollment_id, issued_at DESC);

-- Stripe + Mux webhook idempotency in one table.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  event_id     TEXT PRIMARY KEY,
  source       TEXT NOT NULL,                              -- stripe | mux
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: creators see only their courses + assets; students see only their enrollments + progress.
ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE mux_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE playback_tokens ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id            String        @id
  email              String
  full_name          String?
  role               String        @default("student")
  stripe_customer_id String?       @unique
  created_at         DateTime      @default(now())
  courses            Course[]
  enrollments        Enrollment[]

  @@map("users")
}

model Course {
  id              String       @id @default(uuid())
  creator_id      String
  title           String
  slug            String       @unique
  description     String?
  price_cents     Int
  currency        String       @default("USD")
  status          String       @default("draft")
  cover_r2_key    String?
  stripe_price_id String?      @unique
  created_at      DateTime     @default(now())
  updated_at      DateTime     @default(now())
  creator         User         @relation(fields: [creator_id], references: [user_id], onDelete: Cascade)
  modules         Module[]
  enrollments     Enrollment[]

  @@index([creator_id, created_at(sort: Desc)])
  @@map("courses")
}

model Module {
  id         String   @id @default(uuid())
  course_id  String
  title      String
  sort_order Int
  course     Course   @relation(fields: [course_id], references: [id], onDelete: Cascade)
  lessons    Lesson[]

  @@unique([course_id, sort_order])
  @@index([course_id, sort_order])
  @@map("modules")
}

model Lesson {
  id              String           @id @default(uuid())
  module_id       String
  title           String
  description     String?
  sort_order      Int
  status          String           @default("uploading")
  duration_secs   Int?
  created_at      DateTime         @default(now())
  module          Module           @relation(fields: [module_id], references: [id], onDelete: Cascade)
  mux_asset       MuxAsset?
  lesson_progress LessonProgress[]

  @@unique([module_id, sort_order])
  @@index([module_id, sort_order])
  @@map("lessons")
}

model MuxAsset {
  id              String   @id @default(uuid())
  lesson_id       String   @unique
  r2_source_key   String
  mux_upload_id   String?  @unique
  mux_asset_id    String?  @unique
  mux_playback_id String?  @unique
  status          String   @default("pending")
  duration_secs   Int?
  errored_at      DateTime?
  ready_at        DateTime?
  created_at      DateTime @default(now())
  lesson          Lesson   @relation(fields: [lesson_id], references: [id], onDelete: Cascade)

  @@map("mux_assets")
}

model Enrollment {
  id                       String           @id @default(uuid())
  user_id                  String
  course_id                String
  stripe_payment_intent_id String
  status                   String           @default("active")
  completed_at             DateTime?
  enrolled_at              DateTime         @default(now())
  user                     User             @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  course                   Course           @relation(fields: [course_id], references: [id], onDelete: Cascade)
  lesson_progress          LessonProgress[]
  playback_tokens          PlaybackToken[]

  @@unique([user_id, course_id])
  @@index([user_id, enrolled_at(sort: Desc)])
  @@map("enrollments")
}

model LessonProgress {
  id                   String     @id @default(uuid())
  enrollment_id        String
  lesson_id            String
  watched_segments     Json
  current_time_seconds Int
  reported_at          DateTime   @default(now())
  enrollment           Enrollment @relation(fields: [enrollment_id], references: [id], onDelete: Cascade)
  lesson               Lesson     @relation(fields: [lesson_id], references: [id], onDelete: Cascade)

  @@index([enrollment_id, lesson_id, reported_at(sort: Desc)])
  @@map("lesson_progress")
}

model PlaybackToken {
  jti           String     @id
  enrollment_id String
  mux_asset_id  String
  issued_at     DateTime   @default(now())
  expires_at    DateTime
  enrollment    Enrollment @relation(fields: [enrollment_id], references: [id], onDelete: Cascade)

  @@index([enrollment_id, issued_at(sort: Desc)])
  @@map("playback_tokens")
}

model ProcessedWebhook {
  event_id     String   @id
  source       String
  processed_at DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
  },
};

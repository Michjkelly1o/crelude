import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 17 · AI Meeting Notes + Action Item Sync ────────────────────────────
//
// Round 4 batch (Templates 16-20) — see docs/Templates-Implementation-Plan-2026-06.md
// § 2-quater for the spec.
//
// Architect's note focus: WHY R2 holds the audio source AND the chunked
// artifacts (Whisper has a 25MB per-request cap, so a 90-minute meeting
// must be sliced into N chunks; R2 stores the master + slices; the master
// is the archive of record), WHY QStash for the transcribe → diarize →
// extract chain (each step has a different latency profile and may fail
// independently — a single in-process chain holds the route open for 15
// minutes), WHY per-meeting cost log row (Whisper minutes + GPT input
// and output tokens × model price) so the user sees what they're spending,
// WHY action-item state machine (open / in_progress / done / missed) with
// the missed transition fired by a daily cron 7 days after the meeting
// if still open.
export const AI_MEETING_NOTES_ACTION_SYNC: Template = {
  template_id: 'ai-meeting-notes-action-sync',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'AI Meeting Notes + Action Item Sync',
    description:
      'Knowledge workers upload meeting audio; Whisper transcribes; GPT extracts action items + decisions; users manage them in a kanban view; paid plan unlocks longer recordings + history.',
    category_tags: ['ai', 'productivity', 'personal-tool', 'saas'],
    canonical_stack: [
      'next-js',
      'supabase',
      'clerk',
      'openai-api',
      'cloudflare-r2',
      'upstash-qstash',
      'stripe',
      'resend',
      'sentry',
    ],
    accent: '#d0c8e0',
    icon: 'NotebookPen',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$60/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the upload UI, transcript viewer, action-item kanban, and the cost dashboard per meeting.',
      supabase:
        'Postgres + RLS holds meetings, audio chunks, transcripts, action items, cost log, and processed webhooks.',
      clerk:
        'Verifies the user identity and scopes every row under RLS by user_id.',
      'openai-api':
        'Whisper transcribes audio chunks; GPT diarizes speakers and extracts action items with structured JSON output.',
      'cloudflare-r2':
        'Hosts the master audio file AND the chunked Whisper slices; presigned upload URLs from the browser.',
      'upstash-qstash':
        'At-least-once queue for the slice → transcribe → diarize → extract chain; each step retries independently.',
      stripe:
        'Stripe Subscriptions gate the long-recording + history features; webhooks flip the plan on the user row.',
      resend:
        'Sends transcript-ready notices, action-item missed-deadline reminders, and dunning emails.',
      sentry:
        'Captures Whisper rate-limit errors, Zod validation failures on extraction, and R2 multipart upload errors.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · OpenAI · Cloudflare R2 · Upstash QStash · Stripe · Resend · Sentry

## System adjustments

- **Added:** Resend
- **Added:** Cloudflare R2

## Architectural rationale
The payment-rule reached for Resend the moment Stripe entered the stack: transcript-ready notices, action-item missed-deadline reminders, and dunning emails all need transactional delivery. The media-rule added R2 because the meeting audio is the input of the entire system; R2 holds both the source upload (archive of record) and the chunked slices Whisper consumes (Whisper's 25MB-per-request cap forces a slice plan for any meeting over about 30 minutes). QStash drives the transcribe → diarize → extract chain because each step has a different latency profile (Whisper is fast per slice, GPT diarization is slow, extraction is medium) and can fail independently; a single in-process chain would hold a serverless route open for 15 minutes. The per-meeting cost log captures Whisper minutes plus GPT input and output tokens at the model price so the user sees their spend per meeting. The action-item state machine includes a daily cron that flips still-open items to missed seven days after the meeting, surfacing the items the user forgot about.

### In short
R2 archives audio + slices, QStash for resumable AI chain, per-meeting cost log, action-item state machine with auto-miss cron.`,
    executive_blueprint_md: `## Executive Blueprint

User uploads meeting audio to R2; the server slices the file to fit Whisper's 25MB cap; QStash drives transcribe → diarize → extract steps; GPT extracts action items with structured JSON; the user manages items in a kanban; daily cron flips still-open items to missed after seven days; per-meeting cost log tracks Whisper minutes + GPT tokens.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Slice boundaries**: cutting mid-word breaks transcript; overlap by 5 seconds and dedup at join.
- ⚠️ **Diarization confidence**: speaker labels misattribute on cross-talk; ship a manual relabel tool.
- ⚠️ **Cost surprise**: a 4-hour meeting at full cost is ugly; cap recording length per plan tier.
- ⚠️ **PII in transcripts**: full audio + transcript are sensitive; document retention defaults + deletion path.
- ⚠️ **Action-item duplication**: GPT extracts the same item phrased differently; cluster by fuzzy hash post-extract.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 3 weeks

### Sprint 1: Foundation + Upload Pipeline (Week 1)
#### User Authentication, Clerk
- Wire Clerk middleware to gate \`/app/*\`; mirror sign-ups into Supabase \`users\` with the free plan default.
- Build the upload UI with a 60-minute cap on free; 4-hour cap on paid.
- Build the dashboard scaffold with meeting list + per-meeting cost widget.
#### Data Model, Supabase
- Provision \`users\`, \`meetings\`, \`audio_chunks\`, \`transcripts\`, \`action_items\`, \`cost_log\`, \`processed_webhooks\` tables.
- RLS: users see only their own meetings + downstream rows.
- Build the R2 presigned multipart upload route; persist the master r2_key as the archive of record.

### Sprint 2: Slice + Whisper + Diarize + Extract (Week 2)
#### Slice + Whisper, Upstash QStash + OpenAI
- On upload-complete webhook, server slices the master into 25MB chunks with 5s overlap; persists rows into audio_chunks.
- QStash fans out one Whisper job per chunk; idempotency key = chunk_id.
- Concatenate transcripts into a single transcripts row; dedup on the overlap window.
#### Diarize, OpenAI
- Send the concatenated transcript to GPT with a speaker-diarization prompt; output Zod-validated.
- Persist speaker labels on the transcripts row; build the transcript viewer with speaker chips.
#### Extract Action Items
- GPT extracts action items with response_format json_schema (strict: true); Zod validates 1-50 items per meeting.
- Cluster duplicate items via fuzzy hash on the first 30 chars; one row per cluster representative.

### Sprint 3: Action-Item Kanban + Cost + Polish (Week 3)
#### Action-Item Kanban
- Build the kanban with columns open, in_progress, done; drag-and-drop updates the state.
- Item detail panel: due_at editor, assigned_to_email input, link to source transcript span.
- Daily cron: items still open 7 days after the meeting flip to missed; send Resend reminder.
#### Cost Log + Plan Gate
- Per-meeting cost row: Whisper minutes + GPT input/output tokens × model price.
- Free plan caps total monthly spend; surface a soft limit + upgrade prompt on near-limit.
- Stripe webhook on subscription change flips the plan column; new caps apply on next upload.
#### Polish
- Sentry tags \`meeting_id\`, \`chunk_id\`, \`action_item_id\` on every breadcrumb.
- Build the deletion flow: deleting a meeting cascades to chunks, transcripts, action items, and R2 keys.
- End-to-end test: 90-minute meeting, 4 slices, 23 action items extracted, cost log totals $2.40.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (17)
        { id: 'user_signin', position: { x: 0, y: 0 }, data: { label: 'User Sign-In', subtext: 'User authenticates with Clerk and opens the meeting upload UI.' }, type: 'input', role: 'primary' },
        { id: 'authenticate', position: { x: 0, y: 0 }, data: { label: 'Authenticate', subtext: 'Clerk verifies the session; server resolves the user id for RLS.' }, type: 'process', role: 'primary' },
        { id: 'plan_check', position: { x: 0, y: 0 }, data: { label: 'Plan Allows Length?', subtext: 'Server checks plan cap (60min free, 4h paid) against the uploaded file duration.' }, type: 'decision', role: 'primary' },
        { id: 'upload_master_r2', position: { x: 0, y: 0 }, data: { label: 'Upload Master to R2', subtext: 'Browser uploads the master audio file to R2 via a presigned multipart URL.' }, type: 'process', role: 'primary' },
        { id: 'slice_audio', position: { x: 0, y: 0 }, data: { label: 'Slice into Chunks', subtext: 'Server slices the master to fit Whisper 25MB cap; 5s overlap; persists audio_chunks.' }, type: 'process', role: 'primary' },
        { id: 'enqueue_transcribe', position: { x: 0, y: 0 }, data: { label: 'Enqueue Transcribe', subtext: 'QStash fans out one Whisper job per chunk with idempotency key = chunk_id.' }, type: 'process', role: 'primary' },
        { id: 'whisper_run', position: { x: 0, y: 0 }, data: { label: 'Whisper Transcribe', subtext: 'OpenAI Whisper transcribes each chunk; result lands in audio_chunks.transcript_md.' }, type: 'process', role: 'primary' },
        { id: 'concat_transcript', position: { x: 0, y: 0 }, data: { label: 'Concatenate Transcript', subtext: 'Server joins chunk transcripts; dedupes the 5-second overlap window per chunk pair.' }, type: 'process', role: 'primary' },
        { id: 'diarize_speakers', position: { x: 0, y: 0 }, data: { label: 'Diarize Speakers', subtext: 'GPT labels speakers in the full transcript; Zod-validated output saved on transcripts.' }, type: 'process', role: 'primary' },
        { id: 'extract_actions', position: { x: 0, y: 0 }, data: { label: 'Extract Action Items', subtext: 'GPT runs structured extraction; Zod validates 1-50 items per meeting.' }, type: 'process', role: 'primary' },
        { id: 'dedup_actions', position: { x: 0, y: 0 }, data: { label: 'Dedup Actions', subtext: 'Server clusters duplicate items via fuzzy hash; one row per cluster representative.' }, type: 'process', role: 'primary' },
        { id: 'kanban_view', position: { x: 0, y: 0 }, data: { label: 'Open Action Kanban', subtext: 'User opens the kanban; columns are open, in_progress, done; drag-and-drop updates state.' }, type: 'process', role: 'primary' },
        { id: 'cost_log_write', position: { x: 0, y: 0 }, data: { label: 'Log Per-Meeting Cost', subtext: 'Server writes cost_log row with Whisper minutes + GPT input/output tokens × price.' }, type: 'process', role: 'primary' },
        { id: 'transcript_ready_email', position: { x: 0, y: 0 }, data: { label: 'Send Ready Email', subtext: 'Resend notifies the user that the transcript + action items are ready to review.' }, type: 'process', role: 'primary' },
        { id: 'miss_scan', position: { x: 0, y: 0 }, data: { label: 'Daily Miss Scan', subtext: 'Cron finds still-open action_items more than 7 days old; flips state to missed.' }, type: 'process', role: 'primary' },
        { id: 'remind_missed', position: { x: 0, y: 0 }, data: { label: 'Remind Missed Items', subtext: 'Resend sends a digest of missed action items to the user with deep links to the kanban.' }, type: 'process', role: 'primary' },
        { id: 'meeting_archived', position: { x: 0, y: 0 }, data: { label: 'Meeting Archived', subtext: 'Meeting moves to the archived list once all action items reach done or missed.' }, type: 'output', role: 'primary' },
        // TOOL NODES (9)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_openai', position: { x: 0, y: 0 }, data: { label: 'OpenAI' }, type: 'default', role: 'tool' },
        { id: 'tool_r2', position: { x: 0, y: 0 }, data: { label: 'Cloudflare R2' }, type: 'default', role: 'tool' },
        { id: 'tool_qstash', position: { x: 0, y: 0 }, data: { label: 'Upstash QStash' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
        { id: 'tool_sentry', position: { x: 0, y: 0 }, data: { label: 'Sentry' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES
        { id: 'e_signin_auth', source: 'user_signin', target: 'authenticate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_plan', source: 'authenticate', target: 'plan_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_plan_upload', source: 'plan_check', target: 'upload_master_r2', kind: 'flow', animated: true, label: 'Within cap', dependency_slot: null },
        { id: 'e_upload_slice', source: 'upload_master_r2', target: 'slice_audio', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_slice_enqueue', source: 'slice_audio', target: 'enqueue_transcribe', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_enqueue_whisper', source: 'enqueue_transcribe', target: 'whisper_run', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_whisper_concat', source: 'whisper_run', target: 'concat_transcript', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_concat_diarize', source: 'concat_transcript', target: 'diarize_speakers', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_diarize_extract', source: 'diarize_speakers', target: 'extract_actions', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_extract_dedup', source: 'extract_actions', target: 'dedup_actions', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_dedup_kanban', source: 'dedup_actions', target: 'kanban_view', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_kanban_cost', source: 'kanban_view', target: 'cost_log_write', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_cost_email', source: 'cost_log_write', target: 'transcript_ready_email', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_email_scan', source: 'transcript_ready_email', target: 'miss_scan', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_scan_remind', source: 'miss_scan', target: 'remind_missed', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_remind_archived', source: 'remind_missed', target: 'meeting_archived', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_user_signin_0', source: 'tool_next', target: 'user_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_user_signin_1', source: 'tool_supabase', target: 'user_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_user_signin_2', source: 'tool_clerk', target: 'user_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_clerk_authenticate_3', source: 'tool_clerk', target: 'authenticate', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_openai_slice_audio_4', source: 'tool_openai', target: 'slice_audio', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_openai_enqueue_transcribe_5', source: 'tool_openai', target: 'enqueue_transcribe', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_openai_whisper_run_6', source: 'tool_openai', target: 'whisper_run', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_openai_diarize_speakers_7', source: 'tool_openai', target: 'diarize_speakers', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_openai_extract_actions_8', source: 'tool_openai', target: 'extract_actions', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_openai_cost_log_write_9', source: 'tool_openai', target: 'cost_log_write', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_r2_upload_master_r2_10', source: 'tool_r2', target: 'upload_master_r2', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_qstash_enqueue_transcribe_11', source: 'tool_qstash', target: 'enqueue_transcribe', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_stripe_user_signin_12', source: 'tool_stripe', target: 'user_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_resend_transcript_ready_email_13', source: 'tool_resend', target: 'transcript_ready_email', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_resend_remind_missed_14', source: 'tool_resend', target: 'remind_missed', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_sentry_user_signin_15', source: 'tool_sentry', target: 'user_signin', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors Clerk users so foreign keys + RLS work; carries the active plan tier.
CREATE TABLE IF NOT EXISTS users (
  user_id              TEXT PRIMARY KEY,
  email                TEXT NOT NULL,
  full_name            TEXT,
  plan                 TEXT NOT NULL DEFAULT 'free',      -- free | paid
  stripe_customer_id   TEXT UNIQUE,
  monthly_spend_cents  INTEGER NOT NULL DEFAULT 0,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Meetings: one row per uploaded recording; status drives the kanban + dashboard.
CREATE TABLE IF NOT EXISTS meetings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  master_r2_key   TEXT NOT NULL,                              -- archive of record
  duration_secs   INTEGER,
  status          TEXT NOT NULL DEFAULT 'uploaded',           -- uploaded | slicing | transcribing | diarizing | extracting | ready | archived | errored
  recorded_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  ready_at        TIMESTAMPTZ,
  archived_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_meetings_user ON meetings(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_meetings_status ON meetings(status);

-- Audio chunks: one row per Whisper slice; carries the per-slice transcript.
CREATE TABLE IF NOT EXISTS audio_chunks (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id      UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  r2_key          TEXT NOT NULL,                              -- the slice in R2
  start_ms        INTEGER NOT NULL,
  end_ms          INTEGER NOT NULL,
  transcript_md   TEXT,
  whisper_minutes NUMERIC(10, 4),                             -- billed minutes for cost log
  status          TEXT NOT NULL DEFAULT 'pending',            -- pending | transcribing | done | errored
  qstash_message_id TEXT UNIQUE,
  finished_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_chunks_meeting ON audio_chunks(meeting_id, start_ms);

-- Transcripts: one row per meeting (concatenated + diarized).
CREATE TABLE IF NOT EXISTS transcripts (
  meeting_id        UUID PRIMARY KEY REFERENCES meetings(id) ON DELETE CASCADE,
  diarized_md       TEXT NOT NULL,                            -- markdown with speaker chips
  speakers          JSONB NOT NULL,                           -- {"Speaker 1": "Alice", ...}
  diarize_model     TEXT NOT NULL,
  generated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Action items: kanban rows tied to a meeting; cluster_hash dedups equivalent items.
CREATE TABLE IF NOT EXISTS action_items (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id          UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  user_id             TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  description         TEXT NOT NULL,
  cluster_hash        TEXT NOT NULL,                          -- fuzzy hash for dedup
  state               TEXT NOT NULL DEFAULT 'open',           -- open | in_progress | done | missed
  due_at              TIMESTAMPTZ,
  assigned_to_email   TEXT,                                   -- nullable for shareable items
  source_span_start   INTEGER,                                -- transcript char offset
  source_span_end     INTEGER,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  state_changed_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (meeting_id, cluster_hash)
);
CREATE INDEX IF NOT EXISTS idx_actions_user_state ON action_items(user_id, state, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_actions_missed_scan ON action_items(state, created_at) WHERE state = 'open';

-- Per-meeting cost log: Whisper minutes + GPT tokens at the model price.
CREATE TABLE IF NOT EXISTS cost_log (
  meeting_id            UUID PRIMARY KEY REFERENCES meetings(id) ON DELETE CASCADE,
  user_id               TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  whisper_minutes       NUMERIC(10, 4) NOT NULL,
  gpt_input_tokens      INTEGER NOT NULL,
  gpt_output_tokens     INTEGER NOT NULL,
  gpt_model             TEXT NOT NULL,
  total_cents           NUMERIC(12, 4) NOT NULL,
  computed_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cost_user ON cost_log(user_id, computed_at DESC);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  stripe_event_id TEXT PRIMARY KEY,
  processed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: users see only their own data.
ALTER TABLE meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE audio_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE transcripts ENABLE ROW LEVEL SECURITY;
ALTER TABLE action_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE cost_log ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id             String       @id
  email               String
  full_name           String?
  plan                String       @default("free")
  stripe_customer_id  String?      @unique
  monthly_spend_cents Int          @default(0)
  created_at          DateTime     @default(now())
  meetings            Meeting[]
  action_items        ActionItem[]
  cost_log            CostLog[]

  @@map("users")
}

model Meeting {
  id            String       @id @default(uuid())
  user_id       String
  title         String
  master_r2_key String
  duration_secs Int?
  status        String       @default("uploaded")
  recorded_at   DateTime?
  created_at    DateTime     @default(now())
  ready_at      DateTime?
  archived_at   DateTime?
  user          User         @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  audio_chunks  AudioChunk[]
  transcript    Transcript?
  action_items  ActionItem[]
  cost_log      CostLog?

  @@index([user_id, created_at(sort: Desc)])
  @@index([status])
  @@map("meetings")
}

model AudioChunk {
  id                String   @id @default(uuid())
  meeting_id        String
  r2_key            String
  start_ms          Int
  end_ms            Int
  transcript_md     String?
  whisper_minutes   Decimal? @db.Decimal(10, 4)
  status            String   @default("pending")
  qstash_message_id String?  @unique
  finished_at       DateTime?
  meeting           Meeting  @relation(fields: [meeting_id], references: [id], onDelete: Cascade)

  @@index([meeting_id, start_ms])
  @@map("audio_chunks")
}

model Transcript {
  meeting_id    String   @id
  diarized_md   String
  speakers      Json
  diarize_model String
  generated_at  DateTime @default(now())
  meeting       Meeting  @relation(fields: [meeting_id], references: [id], onDelete: Cascade)

  @@map("transcripts")
}

model ActionItem {
  id                 String   @id @default(uuid())
  meeting_id         String
  user_id            String
  description        String
  cluster_hash       String
  state              String   @default("open")
  due_at             DateTime?
  assigned_to_email  String?
  source_span_start  Int?
  source_span_end    Int?
  created_at         DateTime @default(now())
  state_changed_at   DateTime @default(now())
  meeting            Meeting  @relation(fields: [meeting_id], references: [id], onDelete: Cascade)
  user               User     @relation(fields: [user_id], references: [user_id], onDelete: Cascade)

  @@unique([meeting_id, cluster_hash])
  @@index([user_id, state, created_at(sort: Desc)])
  @@map("action_items")
}

model CostLog {
  meeting_id        String   @id
  user_id           String
  whisper_minutes   Decimal  @db.Decimal(10, 4)
  gpt_input_tokens  Int
  gpt_output_tokens Int
  gpt_model         String
  total_cents       Decimal  @db.Decimal(12, 4)
  computed_at       DateTime @default(now())
  meeting           Meeting  @relation(fields: [meeting_id], references: [id], onDelete: Cascade)
  user              User     @relation(fields: [user_id], references: [user_id], onDelete: Cascade)

  @@index([user_id, computed_at(sort: Desc)])
  @@map("cost_log")
}

model ProcessedWebhook {
  stripe_event_id String   @id
  processed_at    DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
  },
};

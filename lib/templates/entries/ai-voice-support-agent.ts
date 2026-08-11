import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 4 · AI Voice Support Agent + RAG ───────────────────────────────────────
//
// 2026-06 template refresh — Template 4 of the new 5. Complexity: High.
// See docs/Templates-Implementation-Plan-2026-06.md § 2.4 for the full spec.
//
// Architect's note focus: WHY OpenAI Whisper STT over Deepgram (one-vendor
// simplification), WHY ElevenLabs streaming TTS over OpenAI TTS (sub-second
// first-byte), WHY Pinecone over pgvector (async re-embedding via n8n cron
// without blocking the conversation thread).
export const AI_VOICE_SUPPORT_AGENT: Template = {
  template_id: 'ai-voice-support-agent',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'AI Voice Support Agent + RAG',
    description:
      'Embeddable voice support that answers from your knowledge base and escalates to a human ticket on low confidence.',
    category_tags: ['ai', 'support', 'voice', 'rag'],
    canonical_stack: ['next-js', 'supabase', 'clerk', 'openai-api', 'elevenlabs-api', 'pinecone', 'n8n', 'resend'],
    accent: '#f0e1f0',
    icon: 'Mic',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$60/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Embed widget, voice UI, RAG API routes, and webhook handlers ship in one project.',
      'supabase':
        'Postgres + RLS holds knowledge sources, conversations, messages, tickets, and escalations.',
      'clerk':
        'Verifies the embedding org identity and gates the admin console for knowledge management.',
      'openai-api':
        'Whisper transcribes voice, text-embedding-3-small indexes chunks, GPT-4o answers grounded.',
      'elevenlabs-api':
        'Streams TTS chunks back with sub-second time-to-first-byte for a natural voice loop.',
      'pinecone':
        'Per-org vector namespace; sub-100ms recall across the knowledge base for grounded answers.',
      'n8n':
        'Nightly cron re-embeds knowledge source updates and upserts fresh vectors to Pinecone.',
      'resend':
        'Sends ticket escalation emails to support engineers with the full conversation transcript.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · OpenAI API · ElevenLabs · Pinecone · n8n · Resend

## Architectural rationale
OpenAI Whisper over Deepgram for one-vendor STT + LLM cost simplification. ElevenLabs streaming TTS over OpenAI TTS for sub-second first-byte latency. Pinecone over pgvector keeps re-embedding async.

### In short
OpenAI for STT/LLM, ElevenLabs for fast streaming TTS, Pinecone with n8n nightly re-embedding.`,
    executive_blueprint_md: `## Executive Blueprint

Embeddable voice support agent. Speech is transcribed, RAG searches the Pinecone knowledge base, GPT-4o answers grounded, ElevenLabs streams the voice back. Low confidence escalates to a human ticket.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Voice WS reconnect**: WebSocket drops on flaky networks; client must reconnect mid-session.
- ⚠️ **Whisper cost**: long calls rack up STT cost fast; cap per-conversation Whisper budget.
- ⚠️ **RAG confidence**: below threshold escalate to human; never let the model hallucinate.
- ⚠️ **Knowledge versioning**: stale chunks haunt answers; tag chunks with version, purge on update.
- ⚠️ **ElevenLabs concurrency**: paid tier still has parallel stream caps; queue calls past the cap.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 4 weeks

### Sprint 1: Knowledge Ingest + RAG (Week 1)
#### Data Model, Supabase
- Provision \`users\`, \`organizations\`, \`knowledge_sources\`, \`knowledge_chunks\`, \`conversations\`, \`messages\`, \`tickets\`, \`escalations\`, \`processed_webhooks\` tables.
- RLS policies scoped by \`org_id\` from the Clerk session.
- Add per-user Pinecone namespace creation hook (idempotent).
#### Knowledge Ingest, OpenAI + Pinecone
- Build the admin console for uploading docs (PDFs, URLs, markdown).
- Chunk source into ~500-token segments; embed with \`text-embedding-3-small\`.
- Upsert vectors to Pinecone in the org namespace; track \`last_embedded_at\` per chunk.

### Sprint 2: Voice Loop (Week 2)
#### Speech-to-Text, OpenAI Whisper
- Build the embeddable widget; MediaRecorder captures 16kHz mono audio.
- Stream audio chunks to \`/api/voice-in\` over WebSocket; pipe to Whisper.
- Show interim and final transcripts in the UI as they arrive.
#### Text-to-Speech, ElevenLabs
- Connect ElevenLabs streaming TTS over the same WebSocket back to the client.
- Tune voice id + stability/similarity per brand; cache short responses client-side.

### Sprint 3: Confidence + Escalation (Week 3)
#### Confidence Gate
- Score retrieval relevance (avg top-K cosine); set threshold per org (default 0.78).
- Below threshold, branch to escalation; above, branch to GPT-4o grounded answer.
- Persist confidence score to \`messages\` for future tuning.
#### Escalation Flow
- On low confidence, create a \`tickets\` row with the full transcript and contact info.
- Resend dispatches the new-ticket email to the support-on-duty queue.
- Build the \`/admin/tickets\` page with thread view and quick-respond UI.

### Sprint 4: Nightly Re-embedding + Launch (Week 4)
#### n8n Cron, Knowledge Maintenance
- Import the provided n8n workflow scaffold (Schedule → Postgres → Embed → Pinecone Upsert).
- Set credentials: Supabase Postgres, OpenAI API, Pinecone HTTP.
- Trigger nightly at 03:00 UTC; mark chunks \`last_embedded_at\` on success.
#### Launch Polish
- Sentry breadcrumbs on every Whisper, GPT-4o, and TTS call; tag \`user_id\` + \`conversation_id\`.
- Build the admin analytics page: conversations per day, avg confidence, escalation rate.
- Run an end-to-end voice test: 10 concurrent users; verify no audio dropouts.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (15) — end-to-end voice conversation with nightly maintenance
        { id: 'visitor_start', position: { x: 0, y: 0 }, data: { label: 'Visitor Starts', subtext: 'User clicks the embedded voice button on the host site to start the conversation.' }, type: 'input', role: 'primary' },
        { id: 'user_session', position: { x: 0, y: 0 }, data: { label: 'Open Session', subtext: 'Browser opens a session; Clerk tags signed-in users, anonymous get a session_id only.' }, type: 'process', role: 'primary' },
        { id: 'record_audio', position: { x: 0, y: 0 }, data: { label: 'Record Audio', subtext: 'MediaRecorder captures 16 kHz mono audio chunks and streams them to the backend WS.' }, type: 'process', role: 'primary' },
        { id: 'transcribe', position: { x: 0, y: 0 }, data: { label: 'Whisper Transcribe', subtext: 'OpenAI Whisper transcribes the streamed chunks into a final UTF-8 question string.' }, type: 'process', role: 'primary' },
        { id: 'embed_question', position: { x: 0, y: 0 }, data: { label: 'Embed Question', subtext: 'text-embedding-3-small turns the question into a 1536-dim vector for Pinecone search.' }, type: 'process', role: 'primary' },
        { id: 'retrieve_chunks', position: { x: 0, y: 0 }, data: { label: 'Retrieve Top-K', subtext: 'Pinecone returns top-5 knowledge chunks ranked by cosine inside the org namespace.' }, type: 'process', role: 'primary' },
        { id: 'confidence_check', position: { x: 0, y: 0 }, data: { label: 'Confidence Gate', subtext: 'Server scores top-K cosine; below threshold routes to escalation, above to generation.' }, type: 'decision', role: 'primary' },
        { id: 'generate_answer', position: { x: 0, y: 0 }, data: { label: 'Generate Answer (RAG)', subtext: 'GPT-4o streams a grounded answer over retrieved chunks; system prompt forbids guesses.' }, type: 'process', role: 'primary' },
        { id: 'tts_stream', position: { x: 0, y: 0 }, data: { label: 'TTS Stream', subtext: 'ElevenLabs streams synthesized audio chunks back over the same WebSocket connection.' }, type: 'process', role: 'primary' },
        { id: 'play_voice', position: { x: 0, y: 0 }, data: { label: 'Play Voice', subtext: 'Browser plays the audio chunks as they arrive for sub-second perceived latency.' }, type: 'process', role: 'primary' },
        { id: 'persist_conversation', position: { x: 0, y: 0 }, data: { label: 'Persist Conversation', subtext: 'Question, answer, citation ids, and Whisper text get saved to the conversations table.' }, type: 'process', role: 'primary' },
        { id: 'escalation_ticket', position: { x: 0, y: 0 }, data: { label: 'Escalation Ticket', subtext: 'Server creates a ticket row with the full transcript and the user contact info.' }, type: 'process', role: 'primary' },
        { id: 'notify_support', position: { x: 0, y: 0 }, data: { label: 'Notify Support', subtext: 'Resend dispatches the new-ticket email to the on-duty support engineer queue.' }, type: 'process', role: 'primary' },
        { id: 'knowledge_maintenance', position: { x: 0, y: 0 }, data: { label: 'Knowledge Maintenance', subtext: 'n8n cron polls Supabase for KB updates; re-embeds changed chunks and upserts vectors.' }, type: 'process', role: 'primary' },
        { id: 'session_end', position: { x: 0, y: 0 }, data: { label: 'Session End', subtext: 'Browser closes the session; final message timestamp written; presence cleared.' }, type: 'output', role: 'primary' },
        // TOOL NODES (8)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_openai', position: { x: 0, y: 0 }, data: { label: 'OpenAI' }, type: 'default', role: 'tool' },
        { id: 'tool_elevenlabs', position: { x: 0, y: 0 }, data: { label: 'ElevenLabs' }, type: 'default', role: 'tool' },
        { id: 'tool_pinecone', position: { x: 0, y: 0 }, data: { label: 'Pinecone' }, type: 'default', role: 'tool' },
        { id: 'tool_n8n', position: { x: 0, y: 0 }, data: { label: 'n8n' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES — main chain plus the 'Low' alt branch from confidence_check
        { id: 'e_visit_session', source: 'visitor_start', target: 'user_session', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_session_record', source: 'user_session', target: 'record_audio', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_record_transcribe', source: 'record_audio', target: 'transcribe', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_transcribe_embed', source: 'transcribe', target: 'embed_question', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_embed_retrieve', source: 'embed_question', target: 'retrieve_chunks', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_retrieve_conf', source: 'retrieve_chunks', target: 'confidence_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_conf_gen', source: 'confidence_check', target: 'generate_answer', kind: 'flow', animated: true, label: 'Confident', dependency_slot: null },
        { id: 'e_conf_escalate', source: 'confidence_check', target: 'escalation_ticket', kind: 'flow', animated: true, label: 'Low', dependency_slot: null },
        { id: 'e_gen_tts', source: 'generate_answer', target: 'tts_stream', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_tts_play', source: 'tts_stream', target: 'play_voice', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_play_persist', source: 'play_voice', target: 'persist_conversation', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_persist_maint', source: 'persist_conversation', target: 'knowledge_maintenance', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_maint_end', source: 'knowledge_maintenance', target: 'session_end', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_escalate_notify', source: 'escalation_ticket', target: 'notify_support', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_notify_end', source: 'notify_support', target: 'session_end', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_visitor_start_0', source: 'tool_next', target: 'visitor_start', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_knowledge_maintenance_1', source: 'tool_supabase', target: 'knowledge_maintenance', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_user_session_2', source: 'tool_clerk', target: 'user_session', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_openai_transcribe_3', source: 'tool_openai', target: 'transcribe', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_openai_generate_answer_4', source: 'tool_openai', target: 'generate_answer', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_openai_persist_conversation_5', source: 'tool_openai', target: 'persist_conversation', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_elevenlabs_tts_stream_6', source: 'tool_elevenlabs', target: 'tts_stream', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_pinecone_embed_question_7', source: 'tool_pinecone', target: 'embed_question', kind: 'dependency', animated: false, label: null, dependency_slot: 'vector' },
        { id: 'd_pinecone_retrieve_chunks_8', source: 'tool_pinecone', target: 'retrieve_chunks', kind: 'dependency', animated: false, label: null, dependency_slot: 'vector' },
        { id: 'd_n8n_knowledge_maintenance_9', source: 'tool_n8n', target: 'knowledge_maintenance', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_resend_notify_support_10', source: 'tool_resend', target: 'notify_support', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors Clerk users into Postgres so foreign keys + RLS work.
CREATE TABLE IF NOT EXISTS users (
  user_id    TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Organizations mirror Clerk Organizations; each org gets a Pinecone namespace.
CREATE TABLE IF NOT EXISTS organizations (
  org_id              TEXT PRIMARY KEY,         -- Clerk org_... id
  name                TEXT NOT NULL,
  pinecone_namespace  TEXT NOT NULL UNIQUE,
  confidence_threshold DOUBLE PRECISION NOT NULL DEFAULT 0.78,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Knowledge sources: the raw documents an org has uploaded.
CREATE TABLE IF NOT EXISTS knowledge_sources (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      TEXT NOT NULL REFERENCES organizations(org_id) ON DELETE CASCADE,
  source_type TEXT NOT NULL,                   -- pdf | url | markdown
  title       TEXT NOT NULL,
  url         TEXT,
  storage_path TEXT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_kb_sources_org ON knowledge_sources(org_id);

-- Knowledge chunks: indexed segments; n8n cron re-embeds when updated_at > last_embedded_at.
CREATE TABLE IF NOT EXISTS knowledge_chunks (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id          UUID NOT NULL REFERENCES knowledge_sources(id) ON DELETE CASCADE,
  pinecone_id        TEXT NOT NULL UNIQUE,
  content            TEXT NOT NULL,
  token_count        INTEGER NOT NULL,
  version            INTEGER NOT NULL DEFAULT 1,
  last_embedded_at   TIMESTAMPTZ,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chunks_source ON knowledge_chunks(source_id);
CREATE INDEX IF NOT EXISTS idx_chunks_pending ON knowledge_chunks(last_embedded_at);

-- Conversations: one row per voice session.
CREATE TABLE IF NOT EXISTS conversations (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       TEXT NOT NULL REFERENCES organizations(org_id) ON DELETE CASCADE,
  user_id      TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  session_id   TEXT NOT NULL,
  started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_conv_org ON conversations(org_id, started_at DESC);

-- Messages: each Q+A pair stored with confidence + citation chunk ids.
CREATE TABLE IF NOT EXISTS messages (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id     UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role                TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content             TEXT NOT NULL,
  transcript          TEXT,
  audio_url           TEXT,
  citation_chunk_ids  UUID[] NOT NULL DEFAULT '{}',
  confidence_score    DOUBLE PRECISION,
  tokens_used         INTEGER,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages(conversation_id, created_at);

-- Tickets: escalation payload sent to support engineers.
CREATE TABLE IF NOT EXISTS tickets (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  org_id          TEXT NOT NULL REFERENCES organizations(org_id) ON DELETE CASCADE,
  reason          TEXT NOT NULL,                -- low_confidence | user_request | model_refusal
  status          TEXT NOT NULL DEFAULT 'open', -- open | in_progress | resolved | closed
  assigned_to     TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  transcript      TEXT NOT NULL,
  contact_info    JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_tickets_org_status ON tickets(org_id, status);

-- Escalations: audit trail for how/when a ticket was escalated.
CREATE TABLE IF NOT EXISTS escalations (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id     UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  escalated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  escalated_by  TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  reason        TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_escalations_ticket ON escalations(ticket_id);

-- Idempotency log for the n8n re-embedding cron + Stripe-style webhook dedupe.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  event_id     TEXT PRIMARY KEY,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: every read/write scoped by org_id from Clerk session.
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE escalations ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id      String         @id
  email        String
  created_at   DateTime       @default(now())
  conversations Conversation[]
  tickets      Ticket[]
  escalations  Escalation[]

  @@map("users")
}

model Organization {
  org_id               String              @id
  name                 String
  pinecone_namespace   String              @unique
  confidence_threshold Float               @default(0.78)
  created_at           DateTime            @default(now())
  knowledge_sources    KnowledgeSource[]
  conversations        Conversation[]
  tickets              Ticket[]

  @@map("organizations")
}

model KnowledgeSource {
  id           String           @id @default(uuid())
  org_id       String
  source_type  String
  title        String
  url          String?
  storage_path String?
  uploaded_at  DateTime         @default(now())
  updated_at   DateTime         @default(now())
  organization Organization     @relation(fields: [org_id], references: [org_id], onDelete: Cascade)
  chunks       KnowledgeChunk[]

  @@index([org_id])
  @@map("knowledge_sources")
}

model KnowledgeChunk {
  id                String           @id @default(uuid())
  source_id         String
  pinecone_id       String           @unique
  content           String
  token_count       Int
  version           Int              @default(1)
  last_embedded_at  DateTime?
  updated_at        DateTime         @default(now())
  source            KnowledgeSource  @relation(fields: [source_id], references: [id], onDelete: Cascade)

  @@index([source_id])
  @@index([last_embedded_at])
  @@map("knowledge_chunks")
}

model Conversation {
  id           String       @id @default(uuid())
  org_id       String
  user_id      String?
  session_id   String
  started_at   DateTime     @default(now())
  ended_at     DateTime?
  organization Organization @relation(fields: [org_id], references: [org_id], onDelete: Cascade)
  user         User?        @relation(fields: [user_id], references: [user_id], onDelete: SetNull)
  messages     Message[]
  tickets      Ticket[]

  @@index([org_id, started_at(sort: Desc)])
  @@map("conversations")
}

model Message {
  id                 String       @id @default(uuid())
  conversation_id    String
  role               String
  content            String
  transcript         String?
  audio_url          String?
  citation_chunk_ids String[]
  confidence_score   Float?
  tokens_used        Int?
  created_at         DateTime     @default(now())
  conversation       Conversation @relation(fields: [conversation_id], references: [id], onDelete: Cascade)

  @@index([conversation_id, created_at])
  @@map("messages")
}

model Ticket {
  id              String        @id @default(uuid())
  conversation_id String
  org_id          String
  reason          String
  status          String        @default("open")
  assigned_to     String?
  transcript      String
  contact_info    Json?
  created_at      DateTime      @default(now())
  resolved_at     DateTime?
  conversation    Conversation  @relation(fields: [conversation_id], references: [id], onDelete: Cascade)
  organization    Organization  @relation(fields: [org_id], references: [org_id], onDelete: Cascade)
  assignee        User?         @relation(fields: [assigned_to], references: [user_id], onDelete: SetNull)
  escalations     Escalation[]

  @@index([org_id, status])
  @@map("tickets")
}

model Escalation {
  id           String   @id @default(uuid())
  ticket_id    String
  escalated_at DateTime @default(now())
  escalated_by String?
  reason       String
  ticket       Ticket   @relation(fields: [ticket_id], references: [id], onDelete: Cascade)
  user         User?    @relation(fields: [escalated_by], references: [user_id], onDelete: SetNull)

  @@index([ticket_id])
  @@map("escalations")
}

model ProcessedWebhook {
  event_id     String   @id
  processed_at DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
    n8n_scaffolds: {
      knowledge_maintenance: {
        parent: {
          schema_version: 1,
          n8n_json: {
            nodes: [
              {
                id: 'schedule',
                name: 'Daily 3 AM Trigger',
                type: 'n8n-nodes-base.scheduleTrigger',
                typeVersion: 1.2,
                position: [200, 300],
                parameters: {
                  rule: {
                    interval: [{ field: 'hours', hoursInterval: 24 }],
                  },
                },
                notes: 'Fires once per 24 hours starting at the cron base time. Set the dashboard time zone to UTC so the run lands at 03:00 UTC.',
              },
              {
                id: 'fetch-updates',
                name: 'Fetch Updated KB',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [420, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "SELECT id, content, source_id FROM knowledge_chunks WHERE last_embedded_at IS NULL OR last_embedded_at < updated_at",
                },
                notes: 'Reads chunks where the source has been updated since the last embed. Idempotent on retry.',
              },
              {
                id: 'split-batches',
                name: 'Split Into Batches',
                type: 'n8n-nodes-base.splitInBatches',
                typeVersion: 3,
                position: [640, 300],
                parameters: { batchSize: 100 },
                notes: 'OpenAI embeddings API accepts up to ~2048 inputs per call; 100 keeps each call under ~30s.',
              },
              {
                id: 'embed',
                name: 'OpenAI Embed',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [860, 300],
                parameters: {
                  method: 'POST',
                  url: 'https://api.openai.com/v1/embeddings',
                  authentication: 'predefinedCredentialType',
                  nodeCredentialType: 'openAiApi',
                  sendBody: true,
                  bodyParameters: {
                    parameters: [
                      { name: 'model', value: 'text-embedding-3-small' },
                      { name: 'input', value: '={{ $json.content }}' },
                    ],
                  },
                },
                notes: 'Uses the OpenAI credential. Output is a 1536-dim vector under data[0].embedding.',
              },
              {
                id: 'upsert-pinecone',
                name: 'Pinecone Upsert',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [1080, 300],
                parameters: {
                  method: 'POST',
                  url: 'https://YOUR-INDEX.svc.pinecone.io/vectors/upsert',
                  authentication: 'genericCredentialType',
                  genericAuthType: 'httpHeaderAuth',
                  sendBody: true,
                  bodyParameters: {
                    parameters: [
                      { name: 'vectors', value: '={{ [{ id: $json.id, values: $json.embedding, metadata: { source_id: $json.source_id } }] }}' },
                    ],
                  },
                },
                notes: 'Replace YOUR-INDEX with your Pinecone index host. Set HTTP header credential with Api-Key.',
              },
              {
                id: 'mark-embedded',
                name: 'Mark Chunks Embedded',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [1300, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "UPDATE knowledge_chunks SET last_embedded_at = NOW() WHERE id = '{{ $json.id }}'",
                },
                notes: 'Closes the loop; next nightly run skips already-embedded chunks until they update again.',
              },
            ],
            connections: {
              'Daily 3 AM Trigger': {
                main: [[{ node: 'Fetch Updated KB', type: 'main', index: 0 }]],
              },
              'Fetch Updated KB': {
                main: [[{ node: 'Split Into Batches', type: 'main', index: 0 }]],
              },
              'Split Into Batches': {
                main: [[{ node: 'OpenAI Embed', type: 'main', index: 0 }]],
              },
              'OpenAI Embed': {
                main: [[{ node: 'Pinecone Upsert', type: 'main', index: 0 }]],
              },
              'Pinecone Upsert': {
                main: [[{ node: 'Mark Chunks Embedded', type: 'main', index: 0 }]],
              },
            },
          },
          instructional_markdown: `## Knowledge Maintenance Workflow

This n8n workflow re-embeds knowledge base chunks every night so your RAG answers always reflect the latest version of your docs.

### What it does

1. **Daily 3 AM Trigger** fires once a day at 03:00 UTC.
2. **Fetch Updated KB** reads \`knowledge_chunks\` from Supabase where \`updated_at > last_embedded_at\` (or \`last_embedded_at IS NULL\` for new chunks).
3. **Split Into Batches** chunks the queue into groups of 100 so each OpenAI call completes in under ~30 seconds.
4. **OpenAI Embed** calls \`text-embedding-3-small\` for each batch; output is the 1536-dim vector per chunk.
5. **Pinecone Upsert** writes the vector back to your Pinecone index with the chunk id as the vector id and the source id as metadata.
6. **Mark Chunks Embedded** writes \`last_embedded_at = NOW()\` to Supabase so the next run skips chunks that haven't changed.

### Credentials to set up

- **Postgres** — your Supabase database URL (use the read-write connection string from the Supabase dashboard).
- **OpenAI** — your OpenAI API key under the standard "OpenAI" credential.
- **Pinecone HTTP Header Auth** — name \`Api-Key\`, value your Pinecone API key; URL the index host.

### Operational notes

- The cron runs idempotently: if a batch fails mid-run, the next run picks it up because \`last_embedded_at\` only updates on success.
- On a fresh install with no chunks indexed yet, expect the first run to take ~30 minutes per 50K chunks.
- Cost ceiling: budget ~$0.02 per 1M tokens embedded; set an OpenAI usage cap so a runaway re-embed can't surprise you.`,
          generated_at: '2026-01-01T00:00:00.000Z',
        },
        sub_workflows: {},
      },
    },
  },
};


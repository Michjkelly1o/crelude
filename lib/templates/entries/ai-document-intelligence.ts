import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 1 · AI Document Intelligence Platform ────────────────────────────────────
//
// 2026-06 template refresh — Template 1 of the new 5. Complexity: High.
// See docs/Templates-Implementation-Plan-2026-06.md § 2.1 for the full spec.
export const AI_DOCUMENT_INTELLIGENCE: Template = {
  template_id: 'ai-document-intelligence',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'AI Document Intelligence Platform',
    description:
      'Upload PDFs and contracts, let an AI extract structured data and answer questions over the whole library with citations.',
    category_tags: ['ai', 'rag', 'saas', 'document-intelligence'],
    canonical_stack: ['next-js', 'supabase', 'clerk', 'openai-api', 'stripe', 'resend', 'pinecone'],
    accent: '#e8e4f5',
    icon: 'FileSearch',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$45/mo' },
      blind_spots: { label: 'Blind spots', value: '4' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the upload UI, chat query interface, and API routes orchestrating the parse + embed pipeline.',
      'supabase':
        'Postgres + RLS stores document metadata, extraction results, and query history per Clerk user id.',
      'clerk':
        'Verifies identity and yields the user id used to scope every Supabase row and Pinecone namespace.',
      'openai-api':
        'Powers vision parsing, text-embedding-3-small for the index, and GPT-4o for the final answer.',
      'stripe':
        'Subscription Checkout gates the expensive embedding pass so only paying users trigger token spend.',
      'resend':
        'Stripe lifecycle emails: subscription receipts, payment-failed dunning, and welcome-after-checkout messages all share one transactional API.',
      'pinecone':
        'Managed vector store with per-user namespaces; sub-100ms semantic recall across thousands of chunks.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · OpenAI API · Stripe · Resend · Pinecone

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule attached Resend the moment Stripe entered the stack: subscription receipts, payment-failed dunning, and welcome-after-checkout emails all need a transactional sender separate from product flow. Pinecone over pgvector: managed namespaces give per-user vector isolation in one call. Stripe gates the embedding pass so cost stays predictable. Clerk-scoped rows make leakage impossible.

### In short
Pinecone for tenant-isolated recall, Stripe before the embedding pass, Clerk-scoped namespaces from day one, Resend so every billing event leaves an audit trail.`,
    executive_blueprint_md: `## Executive Blueprint

Users upload PDFs; an AI pipeline parses pages with vision, embeds chunks into a per-user Pinecone namespace, and answers questions with page-level citations. Stripe gates the embedding pass and Clerk scopes every row.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **OpenAI cost runaway**: 200-page PDFs cost ~$0.04 each; rate-limit uploads or sell credits.
- ⚠️ **Pinecone blow-up**: per-user namespaces stop scaling past 10K; switch to metadata filters.
- ⚠️ **Vision API latency**: 3-8s per page; parse async via a queue, never block the upload.
- ⚠️ **RAG citation drift**: chunks across page boundaries can be off by 1; show ranges "p. 12-13".`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 4 weeks

### Sprint 1: Foundation (Week 1)
#### User Authentication, Clerk
- Wire Clerk middleware to gate every \`/app/*\` route.
- Mirror new Clerk sign-ups into a Supabase \`users\` row on first request.
- Add the per-user Pinecone namespace creation hook (idempotent).
#### Document Upload, Next.js + Supabase Storage
- Build the drag-and-drop upload UI; multipart POST to a Route Handler.
- Persist the file to Supabase Storage scoped by user id; insert a \`documents\` row with \`status: 'queued'\`.

### Sprint 2: Parsing + Embedding Pipeline (Week 2)
#### Document Parsing, OpenAI Vision
- Implement a job worker (Supabase Edge Function or Inngest) that polls for queued documents.
- For each page, extract text via OpenAI vision API; chunk by paragraph with 200-token overlap.
- Persist chunks to Supabase with \`chunk_start_page\`, \`chunk_end_page\`, \`text\`, and a placeholder \`embedding_id\`.
#### Vector Embeddings, OpenAI + Pinecone
- Batch chunks through OpenAI's text-embedding-3-small endpoint (100 chunks per request).
- Upsert vectors to Pinecone with the chunk_id as the vector id and document_id + page metadata.
- Flip \`documents.status\` to \`'indexed'\` once all chunks are upserted.

### Sprint 3: Subscription Gate + Query Interface (Week 3)
#### Subscription Gate, Stripe
- Create a Stripe Checkout subscription product (single tier: $20/mo).
- Build the \`/api/stripe/webhook\` handler with signature verify + idempotency dedupe.
- Persist subscription status to \`users.subscription_status\`; show a paywall on the query route for free-tier users.
#### Query Interface, RAG
- Build the chat-style query UI: user types a question, app shows streaming answer + cited chunks.
- Implement the RAG endpoint: embed the question, retrieve top-5 chunks from Pinecone (filtered to the user's namespace), assemble the augmented prompt, stream the GPT-4o response.
- Persist every query to \`queries\` for audit + future "search history" UI.

### Sprint 4: Polish + Production (Week 4)
#### Observability
- Tag every API-route log event with \`user_id\` and \`document_id\` for incident triage.
- Wire a cost-tracking breadcrumb on every OpenAI call so you can see token spend per user.
#### Launch Polish
- Add a "delete document" flow that removes both Supabase rows AND Pinecone namespace entries.
- Write the cancel-subscription flow + the dunning email cadence.
- Run an end-to-end load test: 10 concurrent users uploading 50-page PDFs and querying. Fix any timeouts.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (16) - phased per the architectural-order rules
        { id: 'upload', position: { x: 0, y: 0 }, data: { label: 'Document Upload', subtext: 'Drag-and-drop PDF lands in a Next.js Route Handler as multipart data.' }, type: 'input', role: 'primary' },
        { id: 'auth', position: { x: 0, y: 0 }, data: { label: 'User Authentication', subtext: 'Clerk verifies the session and exposes the user id used to scope every resource.' }, type: 'process', role: 'primary' },
        { id: 'file_validate', position: { x: 0, y: 0 }, data: { label: 'File Validation', subtext: 'Server rejects non-PDF MIME types and files over 50MB before paying for storage.' }, type: 'process', role: 'primary' },
        { id: 'subscription_check', position: { x: 0, y: 0 }, data: { label: 'Subscription Check', subtext: 'Stripe-derived user status gates the embedding and query stages.' }, type: 'decision', role: 'primary' },
        { id: 'store_raw', position: { x: 0, y: 0 }, data: { label: 'Store Raw File', subtext: 'PDF lands in a Supabase Storage bucket scoped by user id; documents row marked queued.' }, type: 'process', role: 'primary' },
        { id: 'queue_parse', position: { x: 0, y: 0 }, data: { label: 'Queue Parse Job', subtext: 'A Supabase Edge Function picks up the queued document so no request blocks on parsing.' }, type: 'process', role: 'primary' },
        { id: 'parse_pages', position: { x: 0, y: 0 }, data: { label: 'Parse Pages (Vision)', subtext: 'OpenAI vision API extracts text and layout per page; handles image-heavy PDFs.' }, type: 'process', role: 'primary' },
        { id: 'chunk', position: { x: 0, y: 0 }, data: { label: 'Chunk Document', subtext: 'Page text is split into ~500-token chunks with 200-token overlap; page metadata is kept.' }, type: 'process', role: 'primary' },
        { id: 'embed', position: { x: 0, y: 0 }, data: { label: 'Generate Embeddings', subtext: 'text-embedding-3-small produces a 1536-dim vector per chunk; batched 100 per call.' }, type: 'process', role: 'primary' },
        { id: 'upsert_vectors', position: { x: 0, y: 0 }, data: { label: 'Upsert to Pinecone', subtext: 'Vectors land in the user namespace with document_id and page metadata attached.' }, type: 'process', role: 'primary' },
        { id: 'persist_meta', position: { x: 0, y: 0 }, data: { label: 'Persist Chunk Metadata', subtext: 'A chunks row keys the canonical text by pinecone_id; document status flips to indexed.' }, type: 'process', role: 'primary' },
        { id: 'query', position: { x: 0, y: 0 }, data: { label: 'User Question', subtext: 'User types a question; the API route accepts question and an optional document_id.' }, type: 'process', role: 'primary' },
        { id: 'retrieve', position: { x: 0, y: 0 }, data: { label: 'Retrieve Top-K', subtext: 'Question is embedded with the same model; Pinecone returns top-5 chunks in the namespace.' }, type: 'process', role: 'primary' },
        { id: 'generate_answer', position: { x: 0, y: 0 }, data: { label: 'Generate Answer (RAG)', subtext: 'GPT-4o streams a citation-bearing answer; system prompt enforces grounded responses.' }, type: 'process', role: 'primary' },
        { id: 'log_query', position: { x: 0, y: 0 }, data: { label: 'Log Query', subtext: 'Question, answer, citation chunk ids, and token cost are persisted to the queries table.' }, type: 'process', role: 'primary' },
        { id: 'output', position: { x: 0, y: 0 }, data: { label: 'Stream Answer + Citations', subtext: 'Streamed response renders in the chat UI with clickable source-page citations.' }, type: 'output', role: 'primary' },
        // TOOL NODES (7)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_openai', position: { x: 0, y: 0 }, data: { label: 'OpenAI' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
        { id: 'tool_pinecone', position: { x: 0, y: 0 }, data: { label: 'Pinecone' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES (primary → primary, 16 total — covers every step transition)
        { id: 'e_upload_auth', source: 'upload', target: 'auth', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_validate', source: 'auth', target: 'file_validate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_validate_sub', source: 'file_validate', target: 'subscription_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_sub_store', source: 'subscription_check', target: 'store_raw', kind: 'flow', animated: true, label: 'Paid', dependency_slot: null },
        { id: 'e_store_queue', source: 'store_raw', target: 'queue_parse', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_queue_parse', source: 'queue_parse', target: 'parse_pages', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_parse_chunk', source: 'parse_pages', target: 'chunk', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_chunk_embed', source: 'chunk', target: 'embed', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_embed_upsert', source: 'embed', target: 'upsert_vectors', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_upsert_persist', source: 'upsert_vectors', target: 'persist_meta', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_persist_query', source: 'persist_meta', target: 'query', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_query_retrieve', source: 'query', target: 'retrieve', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_retrieve_gen', source: 'retrieve', target: 'generate_answer', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_gen_log', source: 'generate_answer', target: 'log_query', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_log_out', source: 'log_query', target: 'output', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_upload_0', source: 'tool_next', target: 'upload', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_store_raw_1', source: 'tool_supabase', target: 'store_raw', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_supabase_queue_parse_2', source: 'tool_supabase', target: 'queue_parse', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_auth_3', source: 'tool_clerk', target: 'auth', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_openai_parse_pages_4', source: 'tool_openai', target: 'parse_pages', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_openai_generate_answer_5', source: 'tool_openai', target: 'generate_answer', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_stripe_subscription_check_6', source: 'tool_stripe', target: 'subscription_check', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_resend_upload_7', source: 'tool_resend', target: 'upload', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_pinecone_upsert_vectors_8', source: 'tool_pinecone', target: 'upsert_vectors', kind: 'dependency', animated: false, label: null, dependency_slot: 'vector' },
        { id: 'd_pinecone_retrieve_9', source: 'tool_pinecone', target: 'retrieve', kind: 'dependency', animated: false, label: null, dependency_slot: 'vector' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors a Clerk user id into Postgres so foreign keys + RLS work.
CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  subscription_status TEXT NOT NULL DEFAULT 'inactive',
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  pinecone_namespace TEXT NOT NULL,   -- one namespace per user; created lazily on first upload
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Documents: one row per uploaded PDF.
CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'application/pdf',
  storage_path TEXT NOT NULL,          -- Supabase Storage bucket path
  status TEXT NOT NULL DEFAULT 'queued',  -- queued | parsing | indexed | failed
  page_count INTEGER,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  indexed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_documents_user_status ON documents(user_id, status);

-- Chunks: one row per embedded paragraph; embedding lives in Pinecone, this is
-- the canonical text + page metadata used to assemble citations.
CREATE TABLE IF NOT EXISTS chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  pinecone_id TEXT NOT NULL UNIQUE,    -- the vector id in Pinecone (same as chunk id)
  text TEXT NOT NULL,
  page_start INTEGER NOT NULL,
  page_end INTEGER NOT NULL,
  token_count INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chunks_document ON chunks(document_id);

-- Queries: one row per user question, used for audit + a future "search history" UI.
CREATE TABLE IF NOT EXISTS queries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  citation_chunk_ids UUID[] NOT NULL,  -- the top-K chunks fed to the LLM
  tokens_used INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_queries_user_created ON queries(user_id, created_at DESC);

-- Stripe webhook idempotency: dedupe by Stripe event id so retries are safe.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  stripe_event_id TEXT PRIMARY KEY,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Resend transactional email audit log: one row per send so support can
-- answer "did the user get the receipt?" without diving into Resend's
-- dashboard. resend_id is unique so a retry of the same webhook can't
-- double-insert. kind is the lifecycle event tag (receipt /
-- payment_failed / welcome / etc.) for filtering in admin.
CREATE TABLE IF NOT EXISTS emails_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                  -- 'subscription_receipt' | 'payment_failed' | 'welcome' | ...
  resend_id TEXT NOT NULL UNIQUE,      -- Resend's message id; idempotency key for webhook retries
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent', -- 'sent' | 'bounced' | 'failed'
  stripe_event_id TEXT,                -- optional link back to the Stripe event that triggered the send
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_emails_log_user_sent ON emails_log(user_id, sent_at DESC);

-- Row-level security — every read scoped to the Clerk user id.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE queries ENABLE ROW LEVEL SECURITY;
ALTER TABLE emails_log ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  user_id                String      @id
  email                  String
  subscription_status    String      @default("inactive")
  stripe_customer_id     String?
  stripe_subscription_id String?
  pinecone_namespace     String
  created_at             DateTime    @default(now())
  documents              Document[]
  queries                Query[]
  emails                 EmailsLog[]

  @@map("users")
}

model Document {
  id              String   @id @default(uuid())
  user_id         String
  filename        String
  file_size_bytes BigInt
  content_type    String   @default("application/pdf")
  storage_path    String
  status          String   @default("queued")
  page_count      Int?
  uploaded_at     DateTime @default(now())
  indexed_at      DateTime?
  user            User     @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  chunks          Chunk[]
  queries         Query[]

  @@index([user_id, status])
  @@map("documents")
}

model Chunk {
  id          String   @id @default(uuid())
  document_id String
  pinecone_id String   @unique
  text        String
  page_start  Int
  page_end    Int
  token_count Int
  created_at  DateTime @default(now())
  document    Document @relation(fields: [document_id], references: [id], onDelete: Cascade)

  @@index([document_id])
  @@map("chunks")
}

model Query {
  id                 String    @id @default(uuid())
  user_id            String
  document_id        String?
  question           String
  answer             String
  citation_chunk_ids String[]
  tokens_used        Int?
  created_at         DateTime  @default(now())
  user               User      @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  document           Document? @relation(fields: [document_id], references: [id], onDelete: SetNull)

  @@index([user_id, created_at(sort: Desc)])
  @@map("queries")
}

model ProcessedWebhook {
  stripe_event_id String   @id
  processed_at    DateTime @default(now())

  @@map("processed_webhooks")
}

model EmailsLog {
  id              String   @id @default(uuid())
  user_id         String
  kind            String
  resend_id       String   @unique
  subject         String
  status          String   @default("sent")
  stripe_event_id String?
  sent_at         DateTime @default(now())
  user            User     @relation(fields: [user_id], references: [user_id], onDelete: Cascade)

  @@index([user_id, sent_at(sort: Desc)])
  @@map("emails_log")
}`,
    },
  },
};


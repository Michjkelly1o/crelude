import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 8 · AI Translation & Localization Workspace ───────────────────────────
//
// 2026-06 template refresh — Template 8 of the extended 10.
// See docs/Templates-Implementation-Plan-2026-06.md § 2-bis for the spec.
//
// Architect's note focus: WHY OpenAI for translation (steerable via glossary
// system prompt vs Google Translate's opaque model), WHY n8n for per-language
// fan-out (resumable parallel jobs vs custom queue), WHY a glossary table is
// ground truth (so brand terms never hallucinate), WHY a human reviewer
// approval gate before publish (AI mistranslations on legal/medical copy can
// be catastrophic).
//
// Ships ONE n8n parent scaffold (per-language fan-out); no sub-workflows.
export const AI_TRANSLATION_LOCALIZATION: Template = {
  template_id: 'ai-translation-localization',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'AI Translation & Localization Workspace',
    description:
      'Marketing teams paste source content; AI translates into N languages with a brand glossary; reviewers approve per-language before publishing.',
    category_tags: ['ai', 'content', 'localization', 'saas'],
    canonical_stack: ['next-js', 'supabase', 'clerk', 'openai-api', 'cloudflare-r2', 'n8n', 'stripe', 'resend'],
    accent: '#dde7eb',
    icon: 'Languages',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$55/mo' },
      blind_spots: { label: 'Blind spots', value: '5' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the source editor, reviewer console, and n8n webhook handlers in one project.',
      'supabase':
        'Postgres + RLS holds projects, source docs, jobs, glossary, reviewers, approval state.',
      'clerk':
        'Verifies org identity; user id scopes review queues and project visibility.',
      'openai-api':
        'GPT-4o translates with a system-prompt glossary injected to preserve brand terms exactly.',
      'cloudflare-r2':
        'Hosts source assets and per-language translated files with zero egress on download.',
      'n8n':
        'Parent workflow fans out one job per target language; each step retryable per-language.',
      'stripe':
        'Subscription Checkout meters monthly word count per workspace plan tier.',
      'resend':
        'New-translation-ready and review-needed emails go through one transactional API.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · Clerk · OpenAI API · Cloudflare R2 · n8n · Stripe · Resend

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule attached Resend the moment Stripe entered the stack: subscription receipts, plan-change confirmations, and overage notices all need their own transactional sender. OpenAI over Google Translate for glossary-steerable translation. n8n over a custom queue for parallel per-language jobs with resumable retries. Glossary table keeps brand terms hallucination-free.

### In short
OpenAI for steerable AI translation, n8n for per-language fan-out, glossary table as ground truth.`,
    executive_blueprint_md: `## Executive Blueprint

Teams paste source content; OpenAI translates into N target languages with a brand glossary; n8n fans out per-language jobs; human reviewers approve each language before publish. R2 hosts source and translated assets.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Glossary collision**: brand terms can match common words; require term context per entry.
- ⚠️ **Reviewer queue**: unassigned languages stall publish; round-robin or owner gate per language.
- ⚠️ **Source versioning**: a source update mid-translation forks state; lock source during jobs.
- ⚠️ **Re-translate cost**: editing one glossary term triggers bulk re-run; preview cost first.
- ⚠️ **RTL encoding**: Arabic and Hebrew need \`dir=rtl\`; test layouts before adding the language.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 4 weeks

### Sprint 1: Foundation + Project Model (Week 1)
#### User Authentication, Clerk
- Wire Clerk middleware to gate \`/projects/*\` and \`/review/*\` routes.
- Mirror new sign-ups into a Supabase \`users\` row on first request.
- Mirror new orgs into an \`organizations\` row via Clerk's organization webhook.
#### Data Model, Supabase
- Provision \`users\`, \`organizations\`, \`projects\`, \`source_documents\`, \`target_languages\`, \`translation_jobs\`, \`translations\`, \`glossary\`, \`reviewers\`, \`approvals\`, \`processed_webhooks\` tables.
- RLS policies scoped by \`org_id\` from the Clerk session JWT.

### Sprint 2: Glossary + Translation Pipeline (Week 2)
#### Glossary, Supabase
- Build the \`/glossary\` editor: per-org terms with source language, target language, and context.
- Wire a glossary lookup that returns the system-prompt block for a given source + target language pair.
#### Translation Pipeline, OpenAI
- Build \`/api/translate\` that chunks source content + injects the glossary block into the system prompt.
- Use GPT-4o with \`response_format: { type: 'json_object' }\` for structured translation output.
- Persist translation to Supabase + upload to R2 under \`org_id/projects/project_id/lang_code/\`.

### Sprint 3: Reviewer Workflow + n8n Fan-Out (Week 3)
#### Per-Language Fan-Out, n8n
- Import the provided n8n parent scaffold (Webhook → Fetch Project → Split → Translate → Upload R2 → Mark Translated → Notify Reviewer).
- Wire \`/api/projects/[id]/translate\` to POST to the n8n webhook with \`{ project_id, languages[] }\`.
- Set credentials: Supabase Postgres, OpenAI API, Cloudflare R2 (S3-compatible HTTP).
#### Reviewer Console
- Build the \`/review\` queue: list pending translations grouped by language.
- Build the per-translation diff viewer with approve, request-changes, and reject actions.
- Persist decisions to \`approvals\` table; only approved translations progress to publish.

### Sprint 4: Publishing + Polish (Week 4)
#### Publishing, Webhook
- Build the \`/api/publish\` endpoint that fires a destination webhook with translated payloads.
- Allow per-org destination URL configuration (could be CMS, marketing platform, etc.).
- Mark translation \`published_at\` once webhook returns 2xx.
#### Billing + Launch Polish
- Subscription Checkout per workspace; plan tier controls monthly word count cap.
- Build the analytics page: words translated, per-language approval rate, avg review time.
- Run an end-to-end test: 1 source, 8 languages, 8 reviewers; verify all publish.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (16) — end-to-end translation with human-review gate
        { id: 'submit_source', position: { x: 0, y: 0 }, data: { label: 'Submit Source Content', subtext: 'User uploads source content (markdown, JSON, plain text) via the workspace editor.' }, type: 'input', role: 'primary' },
        { id: 'user_auth', position: { x: 0, y: 0 }, data: { label: 'User Authentication', subtext: 'Clerk verifies the workspace session and exposes user + org id for project scoping.' }, type: 'process', role: 'primary' },
        { id: 'subscription_check', position: { x: 0, y: 0 }, data: { label: 'Subscription Check', subtext: 'Server reads workspace word balance from Supabase; blocks if monthly cap is hit.' }, type: 'process', role: 'primary' },
        { id: 'detect_languages', position: { x: 0, y: 0 }, data: { label: 'Resolve Target Languages', subtext: 'Server reads the project config; resolves the list of target languages for this batch.' }, type: 'process', role: 'primary' },
        { id: 'upload_to_r2', position: { x: 0, y: 0 }, data: { label: 'Upload Source to R2', subtext: 'Source content uploads to R2 under workspace_id/projects/project_id/source.txt.' }, type: 'process', role: 'primary' },
        { id: 'create_jobs', position: { x: 0, y: 0 }, data: { label: 'Create Translation Jobs', subtext: 'One translation_jobs row per target language; status=queued, links to source asset.' }, type: 'process', role: 'primary' },
        { id: 'trigger_n8n', position: { x: 0, y: 0 }, data: { label: 'Trigger n8n Parent', subtext: 'Next.js webhook hands off { project_id, languages[] } to the n8n parent orchestrator.' }, type: 'process', role: 'primary' },
        { id: 'fanout_languages', position: { x: 0, y: 0 }, data: { label: 'Fan Out per Language', subtext: 'n8n parent splits into one parallel branch per language with retry on failure.' }, type: 'process', role: 'primary' },
        { id: 'lookup_glossary', position: { x: 0, y: 0 }, data: { label: 'Lookup Glossary', subtext: 'Server pulls glossary entries for the source plus target language as system prompt.' }, type: 'process', role: 'primary' },
        { id: 'translate_openai', position: { x: 0, y: 0 }, data: { label: 'Translate (GPT-4o)', subtext: 'GPT-4o translates each chunk; glossary terms are pinned via system prompt injection.' }, type: 'process', role: 'primary' },
        { id: 'store_translation', position: { x: 0, y: 0 }, data: { label: 'Store Translation', subtext: 'Translated text saves to translations table and R2 under the target_lang prefix.' }, type: 'process', role: 'primary' },
        { id: 'assign_reviewer', position: { x: 0, y: 0 }, data: { label: 'Assign Reviewer', subtext: 'Server assigns the next reviewer for that language from the workspace pool.' }, type: 'process', role: 'primary' },
        { id: 'review_decision', position: { x: 0, y: 0 }, data: { label: 'Reviewer Approves?', subtext: 'Reviewer approves, requests changes, or rejects; only approved progresses to publish.' }, type: 'decision', role: 'primary' },
        { id: 'publish_translation', position: { x: 0, y: 0 }, data: { label: 'Publish Translation', subtext: 'Approved translation flips status to published; webhook fires to destination URL.' }, type: 'process', role: 'primary' },
        { id: 'notify_team', position: { x: 0, y: 0 }, data: { label: 'Notify Team', subtext: 'Resend dispatches the per-language approval + publish notice to the project owner.' }, type: 'process', role: 'primary' },
        { id: 'project_complete', position: { x: 0, y: 0 }, data: { label: 'Project Complete', subtext: 'Dashboard shows all language statuses, reviewer attribution, and publish timestamps.' }, type: 'output', role: 'primary' },
        // TOOL NODES (8)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_clerk', position: { x: 0, y: 0 }, data: { label: 'Clerk' }, type: 'default', role: 'tool' },
        { id: 'tool_openai', position: { x: 0, y: 0 }, data: { label: 'OpenAI' }, type: 'default', role: 'tool' },
        { id: 'tool_r2', position: { x: 0, y: 0 }, data: { label: 'Cloudflare R2' }, type: 'default', role: 'tool' },
        { id: 'tool_n8n', position: { x: 0, y: 0 }, data: { label: 'n8n' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES — single chain with one decision branch (reviewer approval)
        { id: 'e_submit_auth', source: 'submit_source', target: 'user_auth', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_auth_sub', source: 'user_auth', target: 'subscription_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_sub_detect', source: 'subscription_check', target: 'detect_languages', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_detect_upload', source: 'detect_languages', target: 'upload_to_r2', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_upload_jobs', source: 'upload_to_r2', target: 'create_jobs', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_jobs_trigger', source: 'create_jobs', target: 'trigger_n8n', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_trigger_fanout', source: 'trigger_n8n', target: 'fanout_languages', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_fanout_glossary', source: 'fanout_languages', target: 'lookup_glossary', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_glossary_translate', source: 'lookup_glossary', target: 'translate_openai', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_translate_store', source: 'translate_openai', target: 'store_translation', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_store_assign', source: 'store_translation', target: 'assign_reviewer', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_assign_decision', source: 'assign_reviewer', target: 'review_decision', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_decision_publish', source: 'review_decision', target: 'publish_translation', kind: 'flow', animated: true, label: 'Approved', dependency_slot: null },
        { id: 'e_decision_notify', source: 'review_decision', target: 'notify_team', kind: 'flow', animated: true, label: 'Rejected', dependency_slot: null },
        { id: 'e_publish_notify', source: 'publish_translation', target: 'notify_team', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_notify_complete', source: 'notify_team', target: 'project_complete', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_trigger_n8n_0', source: 'tool_next', target: 'trigger_n8n', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_subscription_check_1', source: 'tool_supabase', target: 'subscription_check', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_clerk_user_auth_2', source: 'tool_clerk', target: 'user_auth', kind: 'dependency', animated: false, label: null, dependency_slot: 'auth' },
        { id: 'd_openai_translate_openai_3', source: 'tool_openai', target: 'translate_openai', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_r2_upload_to_r2_4', source: 'tool_r2', target: 'upload_to_r2', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_r2_store_translation_5', source: 'tool_r2', target: 'store_translation', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_n8n_trigger_n8n_6', source: 'tool_n8n', target: 'trigger_n8n', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_n8n_fanout_languages_7', source: 'tool_n8n', target: 'fanout_languages', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_stripe_submit_source_8', source: 'tool_stripe', target: 'submit_source', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_resend_notify_team_9', source: 'tool_resend', target: 'notify_team', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Mirrors Clerk users so foreign keys + RLS work.
CREATE TABLE IF NOT EXISTS users (
  user_id    TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Organizations mirror Clerk Organizations; plan tier controls word cap.
CREATE TABLE IF NOT EXISTS organizations (
  org_id                 TEXT PRIMARY KEY,         -- Clerk org_... id
  name                   TEXT NOT NULL,
  plan_tier              TEXT NOT NULL DEFAULT 'free',    -- free | starter | pro | scale
  monthly_word_cap       INTEGER NOT NULL DEFAULT 10000,
  current_period_words   INTEGER NOT NULL DEFAULT 0,
  current_period_ends_at TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '30 days',
  stripe_subscription_id TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Projects: a translation batch with a fixed source language.
CREATE TABLE IF NOT EXISTS projects (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          TEXT NOT NULL REFERENCES organizations(org_id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  source_language TEXT NOT NULL,                  -- ISO 639-1 code (en, es, fr, ...)
  status          TEXT NOT NULL DEFAULT 'draft',  -- draft | translating | reviewing | published
  destination_url TEXT,                            -- publish webhook target
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_projects_org ON projects(org_id, created_at DESC);

-- Source documents: R2-hosted assets the LLM translates from.
CREATE TABLE IF NOT EXISTS source_documents (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id    UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  r2_key        TEXT NOT NULL UNIQUE,
  mime_type     TEXT NOT NULL,
  bytes         BIGINT NOT NULL,
  word_count    INTEGER NOT NULL,
  version       INTEGER NOT NULL DEFAULT 1,
  uploaded_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sources_project ON source_documents(project_id, uploaded_at DESC);

-- Target languages per project.
CREATE TABLE IF NOT EXISTS target_languages (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id    UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  language_code TEXT NOT NULL,                    -- ISO 639-1
  UNIQUE (project_id, language_code)
);

-- Translation jobs: one per (source_document, target_language) pair.
CREATE TABLE IF NOT EXISTS translation_jobs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id        UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  source_doc_id     UUID NOT NULL REFERENCES source_documents(id) ON DELETE CASCADE,
  target_language   TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'queued', -- queued | running | translated | reviewing | published | failed
  openai_cost_cents INTEGER NOT NULL DEFAULT 0,
  attempts          INTEGER NOT NULL DEFAULT 0,
  started_at        TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,
  UNIQUE (source_doc_id, target_language)
);
CREATE INDEX IF NOT EXISTS idx_jobs_project_status ON translation_jobs(project_id, status);

-- Translations: the actual translated output.
CREATE TABLE IF NOT EXISTS translations (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id         UUID NOT NULL UNIQUE REFERENCES translation_jobs(id) ON DELETE CASCADE,
  content_text   TEXT NOT NULL,
  r2_key         TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected | published
  word_count     INTEGER NOT NULL,
  published_at   TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Glossary: per-org brand terms enforced via OpenAI system-prompt injection.
CREATE TABLE IF NOT EXISTS glossary (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          TEXT NOT NULL REFERENCES organizations(org_id) ON DELETE CASCADE,
  source_term     TEXT NOT NULL,
  target_language TEXT NOT NULL,
  target_term     TEXT NOT NULL,
  context_note    TEXT,                           -- e.g. "Brand name; never translate"
  UNIQUE (org_id, source_term, target_language)
);
CREATE INDEX IF NOT EXISTS idx_glossary_org_lang ON glossary(org_id, target_language);

-- Reviewers: users assigned to approve translations for specific languages.
CREATE TABLE IF NOT EXISTS reviewers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  org_id          TEXT NOT NULL REFERENCES organizations(org_id) ON DELETE CASCADE,
  language_codes  TEXT[] NOT NULL,                -- can review these languages
  UNIQUE (user_id, org_id)
);
CREATE INDEX IF NOT EXISTS idx_reviewers_org ON reviewers(org_id);

-- Approvals: reviewer decisions per translation.
CREATE TABLE IF NOT EXISTS approvals (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  translation_id UUID NOT NULL REFERENCES translations(id) ON DELETE CASCADE,
  reviewer_id    UUID NOT NULL REFERENCES reviewers(id) ON DELETE CASCADE,
  status         TEXT NOT NULL,                   -- approved | rejected | changes_requested
  notes          TEXT,
  decided_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_approvals_trans ON approvals(translation_id, decided_at DESC);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  event_id     TEXT PRIMARY KEY,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: every read/write scoped by org_id from Clerk session.
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE source_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE target_languages ENABLE ROW LEVEL SECURITY;
ALTER TABLE translation_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE glossary ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviewers ENABLE ROW LEVEL SECURITY;
ALTER TABLE approvals ENABLE ROW LEVEL SECURITY;`,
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
  created_at DateTime   @default(now())
  reviewers  Reviewer[]

  @@map("users")
}

model Organization {
  org_id                 String           @id
  name                   String
  plan_tier              String           @default("free")
  monthly_word_cap       Int              @default(10000)
  current_period_words   Int              @default(0)
  current_period_ends_at DateTime         @default(now())
  stripe_subscription_id String?
  created_at             DateTime         @default(now())
  projects               Project[]
  glossary               GlossaryEntry[]
  reviewers              Reviewer[]

  @@map("organizations")
}

model Project {
  id              String             @id @default(uuid())
  org_id          String
  name            String
  source_language String
  status          String             @default("draft")
  destination_url String?
  created_at      DateTime           @default(now())
  updated_at      DateTime           @default(now())
  organization    Organization       @relation(fields: [org_id], references: [org_id], onDelete: Cascade)
  source_docs     SourceDocument[]
  target_langs    TargetLanguage[]
  jobs            TranslationJob[]

  @@index([org_id, created_at(sort: Desc)])
  @@map("projects")
}

model SourceDocument {
  id          String           @id @default(uuid())
  project_id  String
  r2_key      String           @unique
  mime_type   String
  bytes       BigInt
  word_count  Int
  version     Int              @default(1)
  uploaded_at DateTime         @default(now())
  project     Project          @relation(fields: [project_id], references: [id], onDelete: Cascade)
  jobs        TranslationJob[]

  @@index([project_id, uploaded_at(sort: Desc)])
  @@map("source_documents")
}

model TargetLanguage {
  id            String  @id @default(uuid())
  project_id    String
  language_code String
  project       Project @relation(fields: [project_id], references: [id], onDelete: Cascade)

  @@unique([project_id, language_code])
  @@map("target_languages")
}

model TranslationJob {
  id                String         @id @default(uuid())
  project_id        String
  source_doc_id     String
  target_language   String
  status            String         @default("queued")
  openai_cost_cents Int            @default(0)
  attempts          Int            @default(0)
  started_at        DateTime?
  completed_at      DateTime?
  project           Project        @relation(fields: [project_id], references: [id], onDelete: Cascade)
  source_doc        SourceDocument @relation(fields: [source_doc_id], references: [id], onDelete: Cascade)
  translation       Translation?

  @@unique([source_doc_id, target_language])
  @@index([project_id, status])
  @@map("translation_jobs")
}

model Translation {
  id           String         @id @default(uuid())
  job_id       String         @unique
  content_text String
  r2_key       String
  status       String         @default("pending")
  word_count   Int
  published_at DateTime?
  created_at   DateTime       @default(now())
  job          TranslationJob @relation(fields: [job_id], references: [id], onDelete: Cascade)
  approvals    Approval[]

  @@map("translations")
}

model GlossaryEntry {
  id              String       @id @default(uuid())
  org_id          String
  source_term     String
  target_language String
  target_term     String
  context_note    String?
  organization    Organization @relation(fields: [org_id], references: [org_id], onDelete: Cascade)

  @@unique([org_id, source_term, target_language])
  @@index([org_id, target_language])
  @@map("glossary")
}

model Reviewer {
  id             String       @id @default(uuid())
  user_id        String
  org_id         String
  language_codes String[]
  user           User         @relation(fields: [user_id], references: [user_id], onDelete: Cascade)
  organization   Organization @relation(fields: [org_id], references: [org_id], onDelete: Cascade)
  approvals      Approval[]

  @@unique([user_id, org_id])
  @@index([org_id])
  @@map("reviewers")
}

model Approval {
  id             String      @id @default(uuid())
  translation_id String
  reviewer_id    String
  status         String
  notes          String?
  decided_at     DateTime    @default(now())
  translation    Translation @relation(fields: [translation_id], references: [id], onDelete: Cascade)
  reviewer       Reviewer    @relation(fields: [reviewer_id], references: [id], onDelete: Cascade)

  @@index([translation_id, decided_at(sort: Desc)])
  @@map("approvals")
}

model ProcessedWebhook {
  event_id     String   @id
  processed_at DateTime @default(now())

  @@map("processed_webhooks")
}`,
    },
    n8n_scaffolds: {
      trigger_n8n: {
        parent: {
          schema_version: 1,
          n8n_json: {
            nodes: [
              {
                id: 'webhook-trigger',
                name: 'Webhook from Next.js',
                type: 'n8n-nodes-base.webhook',
                typeVersion: 2,
                position: [200, 300],
                parameters: {
                  httpMethod: 'POST',
                  path: 'translate-project',
                  responseMode: 'responseNode',
                },
                notes: 'Receives { project_id, languages[] } from /api/projects/[id]/translate. Authenticate with a shared header secret.',
              },
              {
                id: 'fetch-project',
                name: 'Fetch Project + Source',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [420, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "SELECT p.id AS project_id, p.source_language, sd.r2_key, sd.id AS source_doc_id FROM projects p JOIN source_documents sd ON sd.project_id = p.id WHERE p.id = '{{ $json.body.project_id }}' ORDER BY sd.uploaded_at DESC LIMIT 1",
                },
                notes: 'Latest source document for the project. Idempotent: re-runs return the same row.',
              },
              {
                id: 'split-by-language',
                name: 'Split by Language',
                type: 'n8n-nodes-base.splitInBatches',
                typeVersion: 3,
                position: [640, 300],
                parameters: { batchSize: 1 },
                notes: 'Each downstream node processes one target language at a time; n8n retries each independently.',
              },
              {
                id: 'fetch-glossary',
                name: 'Fetch Glossary',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [860, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "SELECT source_term, target_term, context_note FROM glossary WHERE org_id = '{{ $json.org_id }}' AND target_language = '{{ $json.target_language }}'",
                },
                notes: 'Per-language glossary becomes the system-prompt anchor for OpenAI; ensures brand terms stay exact.',
              },
              {
                id: 'translate-openai',
                name: 'Translate (GPT-4o)',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [1080, 300],
                parameters: {
                  method: 'POST',
                  url: 'https://api.openai.com/v1/chat/completions',
                  authentication: 'predefinedCredentialType',
                  nodeCredentialType: 'openAiApi',
                  sendBody: true,
                  bodyParameters: {
                    parameters: [
                      { name: 'model', value: 'gpt-4o' },
                      { name: 'temperature', value: '0.2' },
                      { name: 'response_format', value: '={{ { type: "json_object" } }}' },
                    ],
                  },
                },
                notes: 'Low temperature for translation consistency. Glossary block goes into the system message.',
              },
              {
                id: 'upload-r2',
                name: 'Upload to R2',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [1300, 300],
                parameters: {
                  method: 'PUT',
                  url: 'https://YOUR-R2-ACCOUNT.r2.cloudflarestorage.com/{{ $json.target_key }}',
                  authentication: 'genericCredentialType',
                  genericAuthType: 'httpHeaderAuth',
                  sendBody: true,
                  bodyContentType: 'raw',
                },
                notes: 'S3-compatible PUT to R2. Replace YOUR-R2-ACCOUNT with your account host. Credential carries the AWS Signature v4.',
              },
              {
                id: 'mark-translated',
                name: 'Mark Job Translated',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [1520, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "UPDATE translation_jobs SET status = 'translated', completed_at = NOW() WHERE source_doc_id = '{{ $json.source_doc_id }}' AND target_language = '{{ $json.target_language }}'",
                },
                notes: 'Closes the job; the reviewer console picks it up on the next page load.',
              },
              {
                id: 'notify-reviewer',
                name: 'Notify Reviewer',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [1740, 300],
                parameters: {
                  method: 'POST',
                  url: 'https://your-app.com/api/notify-reviewer',
                  sendBody: true,
                  bodyParameters: {
                    parameters: [
                      { name: 'project_id', value: '={{ $json.project_id }}' },
                      { name: 'target_language', value: '={{ $json.target_language }}' },
                    ],
                  },
                },
                notes: 'Next.js endpoint assigns the next reviewer and dispatches the email via Resend.',
              },
            ],
            connections: {
              'Webhook from Next.js': {
                main: [[{ node: 'Fetch Project + Source', type: 'main', index: 0 }]],
              },
              'Fetch Project + Source': {
                main: [[{ node: 'Split by Language', type: 'main', index: 0 }]],
              },
              'Split by Language': {
                main: [[{ node: 'Fetch Glossary', type: 'main', index: 0 }]],
              },
              'Fetch Glossary': {
                main: [[{ node: 'Translate (GPT-4o)', type: 'main', index: 0 }]],
              },
              'Translate (GPT-4o)': {
                main: [[{ node: 'Upload to R2', type: 'main', index: 0 }]],
              },
              'Upload to R2': {
                main: [[{ node: 'Mark Job Translated', type: 'main', index: 0 }]],
              },
              'Mark Job Translated': {
                main: [[{ node: 'Notify Reviewer', type: 'main', index: 0 }]],
              },
            },
          },
          instructional_markdown: `## Per-Language Translation Fan-Out (Parent Workflow)

This n8n workflow takes a project + a list of target languages and fans out one parallel translation per language. Each per-language step is independently retryable if OpenAI or R2 fails.

### What it does

1. **Webhook from Next.js** receives \`{ project_id, languages[] }\` from your app's create-job route.
2. **Fetch Project + Source** reads the latest source document from Supabase.
3. **Split by Language** turns the languages array into one item per language so the downstream chain runs in parallel.
4. **Fetch Glossary** pulls per-org glossary entries for the target language; this becomes the system-prompt anchor for OpenAI.
5. **Translate (GPT-4o)** translates the source content with the glossary block enforcing brand terms.
6. **Upload to R2** writes the translated output under the per-language R2 key.
7. **Mark Job Translated** flips \`translation_jobs.status = 'translated'\` in Supabase.
8. **Notify Reviewer** posts back to Next.js so the reviewer assignment + email dispatch happen with full app context.

### Credentials to set up

- **Postgres** — your Supabase connection string (read-write).
- **OpenAI** — standard "OpenAI" credential with your API key.
- **Cloudflare R2 HTTP Header** — name \`Authorization\`, value \`AWS4-HMAC-SHA256 ...\` (use n8n's S3 node alternative if available in your version).

### Operational notes

- Each per-language branch retries independently; an OpenAI rate-limit on one language doesn't fail the others.
- Cost is logged via \`translation_jobs.openai_cost_cents\` — wire this via a separate Supabase trigger on the response node (not shown for brevity).
- Glossary changes do NOT auto-trigger re-translation. The app's "Re-translate from glossary" button should call this same webhook with the affected projects.`,
          generated_at: '2026-01-01T00:00:00.000Z',
        },
        sub_workflows: {},
      },
      // The `fanout_languages` primary node (audit 2026-07). Standalone
      // scaffold for the per-language fan-out step. In the parent
      // orchestrator triggered by `trigger_n8n`, this is one internal
      // stage — but authored on its own so users who want to plug the
      // fan-out into a different orchestrator can import just this
      // piece. Focus: SplitInBatches + retry-with-backoff loop.
      fanout_languages: {
        parent: {
          schema_version: 1,
          n8n_json: {
            nodes: [
              {
                id: 'trigger',
                name: 'Called By Parent',
                type: 'n8n-nodes-base.executeWorkflowTrigger',
                typeVersion: 1,
                position: [200, 300],
                parameters: {},
                notes: 'Accepts { project_id, source_lang, languages: [ "es", "de", "ja", ... ], source_text }.',
              },
              {
                id: 'split-langs',
                name: 'Split In Batches (per Language)',
                type: 'n8n-nodes-base.splitInBatches',
                typeVersion: 3,
                position: [420, 300],
                parameters: {
                  batchSize: 1,
                  options: { reset: false },
                },
                notes: 'Emits one item per target language so every downstream node runs isolated. Batch size 1 keeps ordering simple; raise it if the translate node handles arrays.',
              },
              {
                id: 'try-translate',
                name: 'Translate (retry on 429)',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [640, 260],
                parameters: {
                  method: 'POST',
                  url: 'https://api.openai.com/v1/chat/completions',
                  authentication: 'predefinedCredentialType',
                  nodeCredentialType: 'openAiApi',
                  sendBody: true,
                  options: {
                    retry: {
                      enabled: true,
                      maxTries: 4,
                      waitBetween: 3000,
                    },
                  },
                  bodyParameters: {
                    parameters: [
                      { name: 'model', value: 'gpt-4o' },
                      { name: 'temperature', value: '0.2' },
                    ],
                  },
                },
                notes: 'Retry with exponential backoff (n8n\\\'s built-in retry). Independent per language: a rate-limit on ES does not fail JA.',
              },
              {
                id: 'error-catch',
                name: 'On Failure: Log',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [640, 400],
                parameters: {
                  operation: 'executeQuery',
                  query: "INSERT INTO translation_failures (project_id, language, error, failed_at) VALUES ('{{ $json.project_id }}', '{{ $json.language }}', '{{ $json.error }}', NOW())",
                },
                notes: 'The Translate node\\\'s "Continue on Fail" toggle routes here. Never blocks other languages from continuing.',
              },
              {
                id: 'save-result',
                name: 'Save Translation',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [860, 260],
                parameters: {
                  operation: 'executeQuery',
                  query: "INSERT INTO translations (project_id, language, translated_text, model, completed_at) VALUES ('{{ $json.project_id }}', '{{ $json.language }}', $1, 'gpt-4o', NOW())",
                },
                notes: 'Wide row per (project_id, language) — swap to UPSERT if the same language may be re-translated.',
              },
              {
                id: 'merge',
                name: 'Merge All Languages',
                type: 'n8n-nodes-base.merge',
                typeVersion: 3,
                position: [1080, 300],
                parameters: { mode: 'combine' },
                notes: 'Waits until the SplitInBatches loop drains, then hands back one combined item to the parent.',
              },
            ],
            connections: {
              'Called By Parent': {
                main: [[{ node: 'Split In Batches (per Language)', type: 'main', index: 0 }]],
              },
              'Split In Batches (per Language)': {
                main: [
                  [{ node: 'Translate (retry on 429)', type: 'main', index: 0 }],
                  [{ node: 'Merge All Languages', type: 'main', index: 0 }],
                ],
              },
              'Translate (retry on 429)': {
                main: [
                  [{ node: 'Save Translation', type: 'main', index: 0 }],
                  [{ node: 'On Failure: Log', type: 'main', index: 0 }],
                ],
              },
              'Save Translation': {
                main: [[{ node: 'Split In Batches (per Language)', type: 'main', index: 0 }]],
              },
              'On Failure: Log': {
                main: [[{ node: 'Split In Batches (per Language)', type: 'main', index: 0 }]],
              },
            },
          },
          instructional_markdown: `## Per-Language Fanout with Retry (Standalone)

Takes a project + list of target languages and runs one translate call per language in isolation. A rate-limit or transient failure on one language does not block the others. This is the same shape as the fan-out stage inside \`trigger_n8n\`'s parent orchestrator — extracted so you can import just this piece.

### What it does

1. **Called By Parent** accepts \`{ project_id, source_lang, languages: [...], source_text }\`.
2. **Split In Batches (per Language)** emits one item per target language.
3. **Translate (retry on 429)** hits OpenAI with the source text + target language; n8n's built-in retry handles rate limits with backoff.
4. **On Failure: Log** catches errors (via the node's "Continue on Fail" toggle) and writes a row to \`translation_failures\` — the other languages keep going.
5. **Save Translation** persists a successful translation to Supabase.
6. Loop back to **Split In Batches** until every language is processed.
7. **Merge All Languages** waits for the loop to drain, returns one combined item.

### Credentials to set up

- **OpenAI** — standard "OpenAI" credential.
- **Postgres** — Supabase connection string with INSERT on \`translations\` + \`translation_failures\`.

### Operational notes

- Each language retries INDEPENDENTLY. A 429 on ES does not stop JA — the branches share only the trigger and the merge.
- Enable **Continue on Fail** on the Translate node so the error path logs and moves on instead of aborting the loop.
- Batch size is 1 today; raise it if you switch to a translate endpoint that accepts an array of targets per call.`,
          generated_at: '2026-01-01T00:00:00.000Z',
        },
        sub_workflows: {},
      },
    },
  },
};


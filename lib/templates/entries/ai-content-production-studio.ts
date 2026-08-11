import { TEMPLATE_SCHEMA_VERSION, type Template } from '@/lib/templates/types';

// ── 5 · Automated AI Content Production Studio ────────────────────────────
//
// 2026-06 template refresh — Template 5 of the new 5. Complexity: High.
// See docs/Templates-Implementation-Plan-2026-06.md § 2.5 for the full spec.
//
// Architect's note focus: WHY n8n as the orchestrator (visual retries +
// per-step idempotency vs DIY state machines), WHY Stability AI over
// Replicate (cheaper + tighter prompt control), WHY R2 over S3 (zero
// egress on the multi-platform publish step that re-uploads the final MP4).
//
// This is the only template that ships BOTH a parent n8n scaffold AND a
// drill-down sub-workflow (per-platform publish). The sub_workflows map
// is keyed by the Execute Workflow node id INSIDE the parent's n8n_json.
export const AI_CONTENT_PRODUCTION_STUDIO: Template = {
  template_id: 'ai-content-production-studio',
  schema_version: TEMPLATE_SCHEMA_VERSION,
  meta: {
    title: 'Automated AI Content Production Studio',
    description:
      'Topic in, multi-platform video out: AI research, script, image, voice, video, then publish to YouTube, TikTok, Instagram.',
    category_tags: ['automation', 'ai', 'content', 'multi-modal'],
    canonical_stack: ['next-js', 'supabase', 'n8n', 'openai-api', 'stability-ai', 'elevenlabs-api', 'cloudflare-r2', 'stripe', 'resend'],
    accent: '#e3eed4',
    icon: 'Wand2',
  },
  body: {
    hero_metrics: {
      complexity: { label: 'Complexity', value: 'High' },
      total_mvp_cost: { label: 'To launch', value: '~$70/mo' },
      blind_spots: { label: 'Blind spots', value: '6' },
    },
    tool_justifications: {
      'next-js':
        'Hosts the studio UI, job queue dashboard, and n8n webhook handlers in one project.',
      'supabase':
        'Postgres + RLS + Realtime for jobs, assets, cost log, and live dashboard updates.',
      'n8n':
        'Orchestrates the 6-stage pipeline; retries each step independently on failure.',
      'openai-api':
        'GPT-4o researches the topic and writes the scene-by-scene narration script.',
      'stability-ai':
        'Generates per-scene cover images with a pinned seed for style consistency.',
      'elevenlabs-api':
        'Streams the AI voiceover audio used as the video narration track.',
      'cloudflare-r2':
        'Hosts script JSON, raw images, audio, and the final MP4 with ZERO egress on publish.',
      'stripe':
        'Subscription Checkout meters monthly video credits per workspace plan tier.',
      'resend':
        'Stripe lifecycle emails: subscription receipts, plan-upgrade confirmations, and credit-exhausted warnings ride one transactional sender.',
    },
    architect_advisory: `## Recommended tools
Next.js · Supabase · n8n · OpenAI API · Stability AI · ElevenLabs · Cloudflare R2 · Stripe · Resend

## System adjustments

- **Added:** Resend

## Architectural rationale
The payment-rule attached Resend the moment Stripe entered the stack: subscription receipts, plan-upgrade confirmations, and credit-exhausted warnings all need a transactional sender separate from the production pipeline's webhook traffic. n8n over custom code: visual retries + per-step idempotency without writing state machines. Stability AI over Replicate: cheaper per image and tighter prompt control. R2 over S3 zeros video egress.

### In short
n8n for resumable orchestration, Stability AI for cheap images, R2 for zero-egress video assets.`,
    executive_blueprint_md: `## Executive Blueprint

Async pipeline that turns a topic into multi-platform video: AI research, script, image, voice, video, then publish. n8n orchestrates each step idempotently; R2 hosts assets zero-egress; cost is logged per step.`,
    technical_blind_spots_md: `## Technical Blind Spots

- ⚠️ **Step idempotency**: a restart must NOT redo a $0.50 image gen; key each step by job_id.
- ⚠️ **Cost ceiling**: runaway prompts can rack up $50 in 60s; cap per-job budget hard.
- ⚠️ **Stability prompt drift**: style consistency degrades across batched scenes; pin a seed.
- ⚠️ **ElevenLabs serialization**: paid tier still queues past cap; chunk voiceovers per scene.
- ⚠️ **Publish rate limits**: YouTube vs TikTok differ; queue per-platform with backoff.
- ⚠️ **R2 egress trap**: zero egress only to Cloudflare hops; TikTok upload still costs egress.`,
    estimated_time_to_mvp_md: `## Estimated Time-to-MVP
**Estimated Build Time:** 5 weeks

### Sprint 1: Foundation + Job Model (Week 1)
#### Data Model, Supabase
- Provision \`workspaces\`, \`workspace_billing\`, \`jobs\`, \`job_steps\`, \`assets\`, \`publications\`, \`publication_log\`, \`cost_log\`, \`processed_webhooks\` tables.
- RLS policies scoped by \`workspace_id\` from Supabase Auth session.
- Add the service-role server client for n8n webhook handlers.
#### Studio UI, Next.js
- Build the \`/studio\` topic submission form with platform pickers (YouTube / TikTok / Instagram).
- Build the \`/jobs/[id]\` live status page; subscribe to Supabase Realtime for step updates.

### Sprint 2: AI Pipeline (Week 2)
#### Research + Script, OpenAI
- Wire \`/api/jobs\` to insert a row and call n8n's webhook entry point.
- Build the n8n parent workflow: Webhook → Postgres → Research (GPT-4o) → Script (GPT-4o).
- Persist intermediate JSON to \`job_steps.output_json\` so failures resume cleanly.
#### Image Generation, Stability AI
- Add the Stability AI HTTP node per scene; pin the seed for style consistency.
- Upload generated images to R2 under \`r2://jobs/{job_id}/scenes/{scene_idx}.png\`.

### Sprint 3: Audio + Video Assembly (Week 3)
#### Voice Generation, ElevenLabs
- Chunk script by scene; queue ElevenLabs streaming TTS calls per scene.
- Save per-scene MP3 to R2; record duration in \`assets.metadata\`.
#### Video Assembly, ffmpeg
- Stand up an ffmpeg HTTP service (Fly.io or local Docker) callable from n8n.
- Concatenate scene images + audio into per-platform MP4 (YouTube 16:9, TikTok 9:16, Instagram 1:1).

### Sprint 4: Multi-Platform Publish (Week 4)
#### Publish Sub-Workflow, n8n
- Build the sub-workflow: Switch → YouTube Upload / TikTok Upload / Instagram Upload → Log Publication.
- Wire the parent's Execute Workflow node to fan out per platform with the right MP4 URL.
- Persist \`publications\` + \`publication_log\` for retry visibility.
#### Cost + Billing, Stripe
- Subscription Checkout per workspace; plan tier controls monthly video credit cap.
- Increment \`cost_log\` on every OpenAI / Stability / ElevenLabs call; block jobs that exceed budget.

### Sprint 5: Launch Polish (Week 5)
- Add Sentry breadcrumbs on every step; tag \`job_id\` + \`workspace_id\`.
- Build the analytics page: jobs per week, avg cost per video, publish success rate.
- Run an end-to-end smoke test: 5 concurrent jobs producing 60-second videos; verify all publish.`,
    workflow_graph: {
      nodes: [
        // PRIMARIES (15) — 6-stage async pipeline + multi-platform publish + cost log
        { id: 'submit_topic', position: { x: 0, y: 0 }, data: { label: 'Submit Topic', subtext: 'Creator picks a topic, target platforms, and duration via the studio dashboard form.' }, type: 'input', role: 'primary' },
        { id: 'subscription_check', position: { x: 0, y: 0 }, data: { label: 'Subscription Check', subtext: 'Server reads workspace credit balance from Supabase; blocks if monthly cap is hit.' }, type: 'process', role: 'primary' },
        { id: 'create_job', position: { x: 0, y: 0 }, data: { label: 'Create Job + Trigger n8n', subtext: 'Inserts a jobs row with topic + params; webhook hands off to n8n parent orchestrator.' }, type: 'process', role: 'primary' },
        { id: 'research', position: { x: 0, y: 0 }, data: { label: 'Research Topic', subtext: 'GPT-4o gathers facts and key talking points; saved as research_brief JSON per job.' }, type: 'process', role: 'primary' },
        { id: 'script_generate', position: { x: 0, y: 0 }, data: { label: 'Generate Script', subtext: 'GPT-4o turns the brief into a scene-by-scene script with narration and visual cues.' }, type: 'process', role: 'primary' },
        { id: 'scene_split', position: { x: 0, y: 0 }, data: { label: 'Split Scenes', subtext: 'Server splits the script into 5-12 scenes with per-scene prompt + voiceover text.' }, type: 'process', role: 'primary' },
        { id: 'image_generate', position: { x: 0, y: 0 }, data: { label: 'Generate Images', subtext: 'Stability AI renders one image per scene with a pinned seed for style consistency.' }, type: 'process', role: 'primary' },
        { id: 'voice_generate', position: { x: 0, y: 0 }, data: { label: 'Generate Voiceover', subtext: 'ElevenLabs streams TTS audio per scene; one MP3 saved per scene to R2.' }, type: 'process', role: 'primary' },
        { id: 'assemble_video', position: { x: 0, y: 0 }, data: { label: 'Assemble Video', subtext: 'ffmpeg stitches images + voiceover into per-platform MP4 (16:9, 9:16, 1:1).' }, type: 'process', role: 'primary' },
        { id: 'store_assets', position: { x: 0, y: 0 }, data: { label: 'Store Assets to R2', subtext: 'Final MP4, source images, audio, and script land in R2 under the job_id prefix.' }, type: 'process', role: 'primary' },
        { id: 'cost_log', position: { x: 0, y: 0 }, data: { label: 'Write Cost Log', subtext: 'Per-step API cost recorded to cost_log; per-job total capped per workspace plan.' }, type: 'process', role: 'primary' },
        { id: 'publish_decision', position: { x: 0, y: 0 }, data: { label: 'Auto-Publish?', subtext: 'Job config flag chooses auto-publish vs review-first; review pauses for approval.' }, type: 'decision', role: 'primary' },
        { id: 'publish_fanout', position: { x: 0, y: 0 }, data: { label: 'Publish to Platforms', subtext: 'n8n sub-workflow uploads to YouTube, TikTok, Instagram with per-platform metadata.' }, type: 'process', role: 'primary' },
        { id: 'in_app_notify', position: { x: 0, y: 0 }, data: { label: 'Notify In-App', subtext: 'Supabase Realtime pushes job status to the creator dashboard for live updates.' }, type: 'process', role: 'primary' },
        { id: 'job_complete', position: { x: 0, y: 0 }, data: { label: 'Job Complete', subtext: 'Dashboard shows the finished video, per-step costs, and live publication links.' }, type: 'output', role: 'primary' },
        // TOOL NODES (9)
        { id: 'tool_next', position: { x: 0, y: 0 }, data: { label: 'Next.js' }, type: 'default', role: 'tool' },
        { id: 'tool_supabase', position: { x: 0, y: 0 }, data: { label: 'Supabase' }, type: 'default', role: 'tool' },
        { id: 'tool_n8n', position: { x: 0, y: 0 }, data: { label: 'n8n' }, type: 'default', role: 'tool' },
        { id: 'tool_openai', position: { x: 0, y: 0 }, data: { label: 'OpenAI' }, type: 'default', role: 'tool' },
        { id: 'tool_stability', position: { x: 0, y: 0 }, data: { label: 'Stability AI' }, type: 'default', role: 'tool' },
        { id: 'tool_elevenlabs', position: { x: 0, y: 0 }, data: { label: 'ElevenLabs' }, type: 'default', role: 'tool' },
        { id: 'tool_r2', position: { x: 0, y: 0 }, data: { label: 'Cloudflare R2' }, type: 'default', role: 'tool' },
        { id: 'tool_stripe', position: { x: 0, y: 0 }, data: { label: 'Stripe' }, type: 'default', role: 'tool' },
        { id: 'tool_resend', position: { x: 0, y: 0 }, data: { label: 'Resend' }, type: 'default', role: 'tool' },
      ],
      edges: [
        // FLOW EDGES — linear chain through the 6 stages + publish decision branch
        { id: 'e_topic_sub', source: 'submit_topic', target: 'subscription_check', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_sub_job', source: 'subscription_check', target: 'create_job', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_job_research', source: 'create_job', target: 'research', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_research_script', source: 'research', target: 'script_generate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_script_split', source: 'script_generate', target: 'scene_split', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_split_image', source: 'scene_split', target: 'image_generate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_image_voice', source: 'image_generate', target: 'voice_generate', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_voice_assemble', source: 'voice_generate', target: 'assemble_video', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_assemble_store', source: 'assemble_video', target: 'store_assets', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_store_cost', source: 'store_assets', target: 'cost_log', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_cost_decision', source: 'cost_log', target: 'publish_decision', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_decision_publish', source: 'publish_decision', target: 'publish_fanout', kind: 'flow', animated: true, label: 'Auto', dependency_slot: null },
        { id: 'e_decision_notify', source: 'publish_decision', target: 'in_app_notify', kind: 'flow', animated: true, label: 'Review', dependency_slot: null },
        { id: 'e_publish_notify', source: 'publish_fanout', target: 'in_app_notify', kind: 'flow', animated: true, label: null, dependency_slot: null },
        { id: 'e_notify_done', source: 'in_app_notify', target: 'job_complete', kind: 'flow', animated: true, label: null, dependency_slot: null },
        // DEPENDENCY EDGES (tool → primary)
        { id: 'd_next_submit_topic_0', source: 'tool_next', target: 'submit_topic', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
        { id: 'd_supabase_subscription_check_1', source: 'tool_supabase', target: 'subscription_check', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_supabase_in_app_notify_2', source: 'tool_supabase', target: 'in_app_notify', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_n8n_create_job_3', source: 'tool_n8n', target: 'create_job', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_n8n_publish_fanout_4', source: 'tool_n8n', target: 'publish_fanout', kind: 'dependency', animated: false, label: null, dependency_slot: 'integration' },
        { id: 'd_openai_research_5', source: 'tool_openai', target: 'research', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_openai_script_generate_6', source: 'tool_openai', target: 'script_generate', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_stability_image_generate_7', source: 'tool_stability', target: 'image_generate', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_elevenlabs_voice_generate_8', source: 'tool_elevenlabs', target: 'voice_generate', kind: 'dependency', animated: false, label: null, dependency_slot: 'model' },
        { id: 'd_r2_voice_generate_9', source: 'tool_r2', target: 'voice_generate', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_r2_store_assets_10', source: 'tool_r2', target: 'store_assets', kind: 'dependency', animated: false, label: null, dependency_slot: 'storage' },
        { id: 'd_stripe_submit_topic_11', source: 'tool_stripe', target: 'submit_topic', kind: 'dependency', animated: false, label: null, dependency_slot: 'payment' },
        { id: 'd_resend_submit_topic_12', source: 'tool_resend', target: 'submit_topic', kind: 'dependency', animated: false, label: null, dependency_slot: 'other' },
      ],
    },
    database_schema: {
      capability: 'schema-sql',
      sql: `-- Workspaces own jobs and billing.
CREATE TABLE IF NOT EXISTS workspaces (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    UUID NOT NULL,                   -- Supabase Auth user uid
  name        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Per-workspace billing controls monthly video credit cap.
CREATE TABLE IF NOT EXISTS workspace_billing (
  workspace_id           UUID PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  stripe_subscription_id TEXT,
  plan_tier              TEXT NOT NULL DEFAULT 'free',    -- free | starter | pro | scale
  monthly_credit_cents   INTEGER NOT NULL DEFAULT 1000,   -- $10/mo free baseline
  current_period_spent_cents INTEGER NOT NULL DEFAULT 0,
  current_period_ends_at TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '30 days'
);

-- Jobs: one row per video production request.
CREATE TABLE IF NOT EXISTS jobs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  topic        TEXT NOT NULL,
  params       JSONB NOT NULL DEFAULT '{}',    -- duration, platforms, style, etc.
  status       TEXT NOT NULL DEFAULT 'queued', -- queued | running | succeeded | failed
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at   TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_jobs_ws_status ON jobs(workspace_id, status, created_at DESC);

-- Job steps: each of the 6 stages tracked separately for idempotent retries.
CREATE TABLE IF NOT EXISTS job_steps (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id       UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  step_name    TEXT NOT NULL,                  -- research | script | scene_split | image | voice | assemble | publish
  step_index   INTEGER NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending', -- pending | running | succeeded | failed
  input_json   JSONB,
  output_json  JSONB,                          -- saved for restart-resume
  cost_cents   INTEGER NOT NULL DEFAULT 0,
  attempts     INTEGER NOT NULL DEFAULT 0,
  started_at   TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  UNIQUE (job_id, step_name)
);
CREATE INDEX IF NOT EXISTS idx_steps_job ON job_steps(job_id, step_index);

-- Assets: R2 objects produced by the pipeline.
CREATE TABLE IF NOT EXISTS assets (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id     UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,                    -- script | image | audio | video
  r2_key     TEXT NOT NULL UNIQUE,
  mime_type  TEXT NOT NULL,
  bytes      BIGINT NOT NULL,
  metadata   JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_assets_job_kind ON assets(job_id, kind);

-- Publications: one row per platform per job.
CREATE TABLE IF NOT EXISTS publications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id          UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  platform        TEXT NOT NULL,               -- youtube | tiktok | instagram
  status          TEXT NOT NULL DEFAULT 'queued', -- queued | uploading | published | failed
  platform_post_id TEXT,
  platform_url    TEXT,
  published_at    TIMESTAMPTZ,
  UNIQUE (job_id, platform)
);
CREATE INDEX IF NOT EXISTS idx_pubs_status ON publications(status, published_at DESC);

-- Publication log: every event on the publish path; supports retry visibility.
CREATE TABLE IF NOT EXISTS publication_log (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  publication_id UUID NOT NULL REFERENCES publications(id) ON DELETE CASCADE,
  event          TEXT NOT NULL,                -- queued | upload_start | upload_done | failed | retry
  payload        JSONB,
  occurred_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_publog_pub ON publication_log(publication_id, occurred_at);

-- Cost log: every external API call cost recorded for per-job cap enforcement.
CREATE TABLE IF NOT EXISTS cost_log (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  job_id        UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  step_id       UUID REFERENCES job_steps(id) ON DELETE SET NULL,
  vendor        TEXT NOT NULL,                 -- openai | stability | elevenlabs | r2
  cost_cents    INTEGER NOT NULL,
  metadata      JSONB,                          -- tokens, image_count, audio_seconds, etc.
  recorded_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cost_job ON cost_log(job_id, recorded_at);

-- Stripe webhook idempotency.
CREATE TABLE IF NOT EXISTS processed_webhooks (
  event_id     TEXT PRIMARY KEY,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Resend transactional email audit log — one row per send so support can
-- answer "did the workspace owner get the receipt?" without diving into
-- Resend's dashboard. resend_id unique so a retried webhook can't
-- double-insert. kind is the lifecycle tag for filtering in admin.
CREATE TABLE IF NOT EXISTS emails_log (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL,                  -- 'subscription_receipt' | 'credits_exhausted' | 'plan_upgrade' | ...
  resend_id       TEXT NOT NULL UNIQUE,
  subject         TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'sent',   -- 'sent' | 'bounced' | 'failed'
  stripe_event_id TEXT,                           -- optional link back to the Stripe event
  sent_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_emails_log_ws_sent ON emails_log(workspace_id, sent_at DESC);

-- RLS: every read/write scoped by workspace_id from Supabase Auth.
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_billing ENABLE ROW LEVEL SECURITY;
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE publications ENABLE ROW LEVEL SECURITY;
ALTER TABLE publication_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE cost_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE emails_log ENABLE ROW LEVEL SECURITY;`,
      prisma: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model Workspace {
  id         String            @id @default(uuid())
  owner_id   String
  name       String
  created_at DateTime          @default(now())
  billing    WorkspaceBilling?
  jobs       Job[]
  cost_log   CostLog[]
  emails     EmailsLog[]

  @@map("workspaces")
}

model WorkspaceBilling {
  workspace_id               String    @id
  stripe_subscription_id     String?
  plan_tier                  String    @default("free")
  monthly_credit_cents       Int       @default(1000)
  current_period_spent_cents Int       @default(0)
  current_period_ends_at     DateTime  @default(now())
  workspace                  Workspace @relation(fields: [workspace_id], references: [id], onDelete: Cascade)

  @@map("workspace_billing")
}

model Job {
  id           String      @id @default(uuid())
  workspace_id String
  topic        String
  params       Json        @default("{}")
  status       String      @default("queued")
  created_at   DateTime    @default(now())
  started_at   DateTime?
  completed_at DateTime?
  workspace    Workspace   @relation(fields: [workspace_id], references: [id], onDelete: Cascade)
  steps        JobStep[]
  assets       Asset[]
  publications Publication[]
  cost_log     CostLog[]

  @@index([workspace_id, status, created_at(sort: Desc)])
  @@map("jobs")
}

model JobStep {
  id           String    @id @default(uuid())
  job_id       String
  step_name    String
  step_index   Int
  status       String    @default("pending")
  input_json   Json?
  output_json  Json?
  cost_cents   Int       @default(0)
  attempts     Int       @default(0)
  started_at   DateTime?
  completed_at DateTime?
  job          Job       @relation(fields: [job_id], references: [id], onDelete: Cascade)
  cost_log     CostLog[]

  @@unique([job_id, step_name])
  @@index([job_id, step_index])
  @@map("job_steps")
}

model Asset {
  id         String   @id @default(uuid())
  job_id     String
  kind       String
  r2_key     String   @unique
  mime_type  String
  bytes      BigInt
  metadata   Json     @default("{}")
  created_at DateTime @default(now())
  job        Job      @relation(fields: [job_id], references: [id], onDelete: Cascade)

  @@index([job_id, kind])
  @@map("assets")
}

model Publication {
  id               String           @id @default(uuid())
  job_id           String
  platform         String
  status           String           @default("queued")
  platform_post_id String?
  platform_url     String?
  published_at     DateTime?
  job              Job              @relation(fields: [job_id], references: [id], onDelete: Cascade)
  log              PublicationLog[]

  @@unique([job_id, platform])
  @@index([status, published_at(sort: Desc)])
  @@map("publications")
}

model PublicationLog {
  id             String      @id @default(uuid())
  publication_id String
  event          String
  payload        Json?
  occurred_at    DateTime    @default(now())
  publication    Publication @relation(fields: [publication_id], references: [id], onDelete: Cascade)

  @@index([publication_id, occurred_at])
  @@map("publication_log")
}

model CostLog {
  id           String    @id @default(uuid())
  workspace_id String
  job_id       String
  step_id      String?
  vendor       String
  cost_cents   Int
  metadata     Json?
  recorded_at  DateTime  @default(now())
  workspace    Workspace @relation(fields: [workspace_id], references: [id], onDelete: Cascade)
  job          Job       @relation(fields: [job_id], references: [id], onDelete: Cascade)
  step         JobStep?  @relation(fields: [step_id], references: [id], onDelete: SetNull)

  @@index([job_id, recorded_at])
  @@map("cost_log")
}

model ProcessedWebhook {
  event_id     String   @id
  processed_at DateTime @default(now())

  @@map("processed_webhooks")
}

model EmailsLog {
  id              String    @id @default(uuid())
  workspace_id    String
  kind            String
  resend_id       String    @unique
  subject         String
  status          String    @default("sent")
  stripe_event_id String?
  sent_at         DateTime  @default(now())
  workspace       Workspace @relation(fields: [workspace_id], references: [id], onDelete: Cascade)

  @@index([workspace_id, sent_at(sort: Desc)])
  @@map("emails_log")
}`,
    },
    n8n_scaffolds: {
      create_job: {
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
                  path: 'content-studio-job',
                  responseMode: 'responseNode',
                },
                notes: 'Receives { job_id, workspace_id } from the Next.js create-job route. Authenticate with a shared header secret.',
              },
              {
                id: 'fetch-job',
                name: 'Fetch Job + Params',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [420, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "SELECT id, topic, params FROM jobs WHERE id = '{{ $json.body.job_id }}' AND status = 'queued'",
                },
                notes: 'Idempotent: if status is already running or succeeded, downstream nodes short-circuit.',
              },
              {
                id: 'research',
                name: 'Research (GPT-4o)',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [640, 300],
                parameters: {
                  method: 'POST',
                  url: 'https://api.openai.com/v1/chat/completions',
                  authentication: 'predefinedCredentialType',
                  nodeCredentialType: 'openAiApi',
                  sendBody: true,
                  bodyParameters: {
                    parameters: [
                      { name: 'model', value: 'gpt-4o' },
                      { name: 'temperature', value: '0.7' },
                      { name: 'response_format', value: '={{ { type: "json_object" } }}' },
                    ],
                  },
                },
                notes: 'Output saved to job_steps.output_json so a restart resumes from the next step.',
              },
              {
                id: 'script',
                name: 'Script (GPT-4o)',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [860, 300],
                parameters: {
                  method: 'POST',
                  url: 'https://api.openai.com/v1/chat/completions',
                  authentication: 'predefinedCredentialType',
                  nodeCredentialType: 'openAiApi',
                  sendBody: true,
                  bodyParameters: {
                    parameters: [
                      { name: 'model', value: 'gpt-4o' },
                      { name: 'temperature', value: '0.8' },
                    ],
                  },
                },
                notes: 'Builds the per-scene script JSON the next stages read for image + voice prompts.',
              },
              {
                id: 'image',
                name: 'Image (Stability AI)',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [1080, 300],
                parameters: {
                  method: 'POST',
                  url: 'https://api.stability.ai/v2beta/stable-image/generate/core',
                  authentication: 'genericCredentialType',
                  genericAuthType: 'httpHeaderAuth',
                  sendBody: true,
                  bodyContentType: 'multipart-form-data',
                  bodyParameters: {
                    parameters: [
                      { name: 'prompt', value: '={{ $json.scene_prompt }}' },
                      { name: 'seed', value: '={{ $json.seed }}' },
                    ],
                  },
                },
                notes: 'Pin the seed (deterministic) so style stays consistent across scenes.',
              },
              {
                id: 'voice',
                name: 'Voice (ElevenLabs)',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [1300, 300],
                parameters: {
                  method: 'POST',
                  url: 'https://api.elevenlabs.io/v1/text-to-speech/{{ $json.voice_id }}',
                  authentication: 'genericCredentialType',
                  genericAuthType: 'httpHeaderAuth',
                  sendBody: true,
                  bodyParameters: {
                    parameters: [
                      { name: 'text', value: '={{ $json.scene_voiceover }}' },
                      { name: 'model_id', value: 'eleven_turbo_v2' },
                    ],
                  },
                },
                notes: 'Chunked per scene; concurrency-limited by the ElevenLabs plan tier.',
              },
              {
                id: 'assemble',
                name: 'Assemble (ffmpeg HTTP)',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [1520, 300],
                parameters: {
                  method: 'POST',
                  url: 'https://ffmpeg-svc.internal/assemble',
                  sendBody: true,
                  bodyParameters: {
                    parameters: [
                      { name: 'job_id', value: '={{ $json.job_id }}' },
                      { name: 'platforms', value: '={{ $json.params.platforms }}' },
                    ],
                  },
                },
                notes: 'Calls an internal ffmpeg service (Fly.io or Docker). Output: R2 keys per-platform MP4.',
              },
              {
                id: 'execute-publish',
                name: 'Publish (Sub-Workflow)',
                type: 'n8n-nodes-base.executeWorkflow',
                typeVersion: 1.2,
                position: [1740, 300],
                parameters: {
                  workflowId: { __rl: true, value: 'publish-fanout', mode: 'list' },
                },
                notes: 'Calls the per-platform publish sub-workflow. See the drill-down panel for its scaffold.',
              },
              {
                id: 'mark-done',
                name: 'Mark Job Complete',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [1960, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "UPDATE jobs SET status = 'succeeded', completed_at = NOW() WHERE id = '{{ $json.job_id }}'",
                },
                notes: 'Final flip. Supabase Realtime pushes the change to the creator dashboard automatically.',
              },
            ],
            connections: {
              'Webhook from Next.js': {
                main: [[{ node: 'Fetch Job + Params', type: 'main', index: 0 }]],
              },
              'Fetch Job + Params': {
                main: [[{ node: 'Research (GPT-4o)', type: 'main', index: 0 }]],
              },
              'Research (GPT-4o)': {
                main: [[{ node: 'Script (GPT-4o)', type: 'main', index: 0 }]],
              },
              'Script (GPT-4o)': {
                main: [[{ node: 'Image (Stability AI)', type: 'main', index: 0 }]],
              },
              'Image (Stability AI)': {
                main: [[{ node: 'Voice (ElevenLabs)', type: 'main', index: 0 }]],
              },
              'Voice (ElevenLabs)': {
                main: [[{ node: 'Assemble (ffmpeg HTTP)', type: 'main', index: 0 }]],
              },
              'Assemble (ffmpeg HTTP)': {
                main: [[{ node: 'Publish (Sub-Workflow)', type: 'main', index: 0 }]],
              },
              'Publish (Sub-Workflow)': {
                main: [[{ node: 'Mark Job Complete', type: 'main', index: 0 }]],
              },
            },
          },
          instructional_markdown: `## Content Production Pipeline (Parent Workflow)

This n8n workflow orchestrates the full 6-stage video production: **research → script → image → voice → assemble → publish**. It's triggered by your Next.js \`/api/jobs\` route via webhook and resumes idempotently if any step fails.

### What it does

1. **Webhook from Next.js** receives \`{ job_id, workspace_id }\` from the create-job route.
2. **Fetch Job + Params** reads the queued job from Supabase, including platforms and style params.
3. **Research (GPT-4o)** gathers facts and key talking points for the topic.
4. **Script (GPT-4o)** turns the research brief into a scene-by-scene script with narration + visual cues.
5. **Image (Stability AI)** renders one image per scene with a pinned seed for style consistency.
6. **Voice (ElevenLabs)** streams the per-scene voiceover audio.
7. **Assemble (ffmpeg HTTP)** stitches images + voiceover into per-platform MP4 (16:9, 9:16, 1:1).
8. **Publish (Sub-Workflow)** fans out to YouTube, TikTok, Instagram via the drill-down sub-workflow.
9. **Mark Job Complete** updates Supabase; Realtime pushes the change to the dashboard.

### Credentials to set up

- **Postgres** — your Supabase connection string (read-write).
- **OpenAI** — standard "OpenAI" credential with your API key.
- **Stability AI HTTP Header** — header \`Authorization\`, value \`Bearer YOUR_KEY\`.
- **ElevenLabs HTTP Header** — header \`xi-api-key\`, value your ElevenLabs key.
- **ffmpeg internal service** — no credential; uses a same-network HTTP service.

### Operational notes

- Each step writes its output to \`job_steps.output_json\` so a mid-pipeline restart skips completed steps.
- Cost is logged per HTTP call into \`cost_log\` (you'll wire this via the Supabase trigger on the http response node, not shown).
- The Execute Workflow node calls the **Publish (Sub-Workflow)** scaffold — click into it for the per-platform upload logic.`,
          generated_at: '2026-01-01T00:00:00.000Z',
        },
        sub_workflows: {
          'execute-publish': {
            schema_version: 1,
            n8n_json: {
              nodes: [
                {
                  id: 'sub-trigger',
                  name: 'When Called By Parent',
                  type: 'n8n-nodes-base.executeWorkflowTrigger',
                  typeVersion: 1,
                  position: [200, 300],
                  parameters: {},
                  notes: 'Receives { job_id, mp4_urls: { youtube, tiktok, instagram }, metadata } from the parent workflow.',
                },
                {
                  id: 'route-platform',
                  name: 'Route by Platform',
                  type: 'n8n-nodes-base.switch',
                  typeVersion: 3.2,
                  position: [420, 300],
                  parameters: {
                    rules: {
                      values: [
                        { conditions: { conditions: [{ leftValue: '={{ $json.platform }}', rightValue: 'youtube', operator: { type: 'string', operation: 'equals' } }] }, renameOutput: true, outputKey: 'youtube' },
                        { conditions: { conditions: [{ leftValue: '={{ $json.platform }}', rightValue: 'tiktok', operator: { type: 'string', operation: 'equals' } }] }, renameOutput: true, outputKey: 'tiktok' },
                        { conditions: { conditions: [{ leftValue: '={{ $json.platform }}', rightValue: 'instagram', operator: { type: 'string', operation: 'equals' } }] }, renameOutput: true, outputKey: 'instagram' },
                      ],
                    },
                  },
                  notes: 'Splits the queue into per-platform branches; each branch has its own auth + rate limit.',
                },
                {
                  id: 'youtube-upload',
                  name: 'YouTube Upload',
                  type: 'n8n-nodes-base.httpRequest',
                  typeVersion: 4.2,
                  position: [660, 200],
                  parameters: {
                    method: 'POST',
                    url: 'https://www.googleapis.com/upload/youtube/v3/videos?part=snippet,status',
                    authentication: 'predefinedCredentialType',
                    nodeCredentialType: 'youTubeOAuth2Api',
                    sendBody: true,
                    bodyContentType: 'multipart-form-data',
                  },
                  notes: 'Uses the YouTube Data API. Title + description from job.params.metadata.youtube.',
                },
                {
                  id: 'tiktok-upload',
                  name: 'TikTok Upload',
                  type: 'n8n-nodes-base.httpRequest',
                  typeVersion: 4.2,
                  position: [660, 300],
                  parameters: {
                    method: 'POST',
                    url: 'https://open.tiktokapis.com/v2/post/publish/video/init/',
                    authentication: 'genericCredentialType',
                    genericAuthType: 'httpHeaderAuth',
                    sendBody: true,
                  },
                  notes: 'TikTok requires an init call + presigned PUT; the presigned step is a separate node in real builds.',
                },
                {
                  id: 'instagram-upload',
                  name: 'Instagram Upload',
                  type: 'n8n-nodes-base.httpRequest',
                  typeVersion: 4.2,
                  position: [660, 400],
                  parameters: {
                    method: 'POST',
                    url: 'https://graph.facebook.com/v18.0/{ig-user-id}/media',
                    authentication: 'genericCredentialType',
                    genericAuthType: 'httpHeaderAuth',
                    sendBody: true,
                  },
                  notes: 'Instagram Graph API: create media container, then publish. Two-step flow.',
                },
                {
                  id: 'log-publication',
                  name: 'Log Publication',
                  type: 'n8n-nodes-base.postgres',
                  typeVersion: 2.4,
                  position: [900, 300],
                  parameters: {
                    operation: 'executeQuery',
                    query: "INSERT INTO publication_log (publication_id, event, payload) VALUES ('{{ $json.publication_id }}', 'upload_done', '{{ JSON.stringify($json) }}')",
                  },
                  notes: 'Append-only event log; query for retry history per publication row.',
                },
              ],
              connections: {
                'When Called By Parent': {
                  main: [[{ node: 'Route by Platform', type: 'main', index: 0 }]],
                },
                'Route by Platform': {
                  main: [
                    [{ node: 'YouTube Upload', type: 'main', index: 0 }],
                    [{ node: 'TikTok Upload', type: 'main', index: 0 }],
                    [{ node: 'Instagram Upload', type: 'main', index: 0 }],
                  ],
                },
                'YouTube Upload': {
                  main: [[{ node: 'Log Publication', type: 'main', index: 0 }]],
                },
                'TikTok Upload': {
                  main: [[{ node: 'Log Publication', type: 'main', index: 0 }]],
                },
                'Instagram Upload': {
                  main: [[{ node: 'Log Publication', type: 'main', index: 0 }]],
                },
              },
            },
            instructional_markdown: `## Per-Platform Publish (Sub-Workflow)

This sub-workflow is called by the parent's **Publish (Sub-Workflow)** node. It receives the finished MP4 URL plus per-platform metadata and uploads to YouTube, TikTok, and Instagram in parallel.

### What it does

1. **When Called By Parent** receives \`{ job_id, mp4_urls: { youtube, tiktok, instagram }, metadata }\`.
2. **Route by Platform** splits the work into three parallel branches.
3. **YouTube Upload** posts to the YouTube Data API with title + description from \`metadata.youtube\`.
4. **TikTok Upload** uses the TikTok Open API (init → presigned PUT in a real build).
5. **Instagram Upload** uses the Graph API (create container → publish in a real build).
6. **Log Publication** writes the result to \`publication_log\` for retry visibility.

### Credentials to set up

- **YouTube OAuth2** — Google Cloud Console OAuth client, scope \`youtube.upload\`.
- **TikTok HTTP Header** — header \`Authorization\`, value \`Bearer YOUR_TIKTOK_TOKEN\`.
- **Instagram HTTP Header** — header \`Authorization\`, value \`Bearer YOUR_LONG_LIVED_TOKEN\`.

### Operational notes

- Each platform has its own rate limit; this workflow doesn't yet implement backoff. For production, wrap each upload node in a Wait + Retry pattern.
- TikTok and Instagram both use multi-step upload flows (init → presigned PUT → publish); this scaffold shows only the entry-point call to keep the example readable.
- Failures here write a \`failed\` event to \`publication_log\` so the parent workflow can decide whether to retry the whole publish or fail the job.`,
            generated_at: '2026-01-01T00:00:00.000Z',
          },
        },
      },
      // The `publish_fanout` primary node (audit 2026-07). Same visual
      // fan-out shape as the `execute-publish` sub-workflow inside
      // `create_job`, but authored as a STANDALONE workflow so users
      // who want just the multi-platform publish step (e.g. plugging it
      // into an existing pipeline) can import this one on its own.
      publish_fanout: {
        parent: {
          schema_version: 1,
          n8n_json: {
            nodes: [
              {
                id: 'trigger',
                name: 'Webhook or Sub-Workflow Trigger',
                type: 'n8n-nodes-base.webhook',
                typeVersion: 2,
                position: [200, 300],
                parameters: {
                  httpMethod: 'POST',
                  path: 'publish-fanout',
                  responseMode: 'lastNode',
                },
                notes: 'Accepts { job_id, mp4_urls: { youtube, tiktok, instagram }, metadata }. Swap for an Execute Workflow Trigger if you call this from another n8n workflow.',
              },
              {
                id: 'split-platforms',
                name: 'Split by Platform',
                type: 'n8n-nodes-base.splitInBatches',
                typeVersion: 3,
                position: [420, 300],
                parameters: {
                  batchSize: 1,
                  options: {},
                },
                notes: 'Emits one item per platform (youtube, tiktok, instagram) so each branch below runs in isolation.',
              },
              {
                id: 'route-platform',
                name: 'Route by Platform',
                type: 'n8n-nodes-base.switch',
                typeVersion: 3.2,
                position: [640, 300],
                parameters: {
                  rules: {
                    values: [
                      { conditions: { conditions: [{ leftValue: '={{ $json.platform }}', rightValue: 'youtube', operator: { type: 'string', operation: 'equals' } }] }, renameOutput: true, outputKey: 'youtube' },
                      { conditions: { conditions: [{ leftValue: '={{ $json.platform }}', rightValue: 'tiktok', operator: { type: 'string', operation: 'equals' } }] }, renameOutput: true, outputKey: 'tiktok' },
                      { conditions: { conditions: [{ leftValue: '={{ $json.platform }}', rightValue: 'instagram', operator: { type: 'string', operation: 'equals' } }] }, renameOutput: true, outputKey: 'instagram' },
                    ],
                  },
                },
                notes: 'Fans out to per-platform branches; each keeps its own auth + rate-limit budget.',
              },
              {
                id: 'youtube-upload',
                name: 'YouTube Upload',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [860, 200],
                parameters: {
                  method: 'POST',
                  url: 'https://www.googleapis.com/upload/youtube/v3/videos?part=snippet,status',
                  authentication: 'predefinedCredentialType',
                  nodeCredentialType: 'youTubeOAuth2Api',
                  sendBody: true,
                  bodyContentType: 'multipart-form-data',
                },
                notes: 'YouTube Data API v3. Title + description from metadata.youtube; resumable upload recommended for files > 100 MB.',
              },
              {
                id: 'tiktok-init',
                name: 'TikTok Init Upload',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [860, 300],
                parameters: {
                  method: 'POST',
                  url: 'https://open.tiktokapis.com/v2/post/publish/video/init/',
                  authentication: 'genericCredentialType',
                  genericAuthType: 'httpHeaderAuth',
                  sendBody: true,
                },
                notes: 'TikTok Content Posting API step 1 of 2 — returns a presigned upload URL that the next node PUTs the MP4 bytes to.',
              },
              {
                id: 'instagram-container',
                name: 'Instagram Create Container',
                type: 'n8n-nodes-base.httpRequest',
                typeVersion: 4.2,
                position: [860, 400],
                parameters: {
                  method: 'POST',
                  url: 'https://graph.facebook.com/v18.0/{ig-user-id}/media',
                  authentication: 'genericCredentialType',
                  genericAuthType: 'httpHeaderAuth',
                  sendBody: true,
                },
                notes: 'Instagram Graph API step 1 of 2 — creates a media container; a follow-up POST to /media_publish finalizes.',
              },
              {
                id: 'merge',
                name: 'Merge Results',
                type: 'n8n-nodes-base.merge',
                typeVersion: 3,
                position: [1100, 300],
                parameters: { mode: 'combine' },
                notes: 'Collects the three branch results into one item per job so the log node writes a single unified row.',
              },
              {
                id: 'log',
                name: 'Log Publication',
                type: 'n8n-nodes-base.postgres',
                typeVersion: 2.4,
                position: [1320, 300],
                parameters: {
                  operation: 'executeQuery',
                  query: "INSERT INTO publication_log (job_id, youtube_id, tiktok_id, instagram_id, published_at) VALUES ('{{ $json.job_id }}', '{{ $json.youtube.id }}', '{{ $json.tiktok.id }}', '{{ $json.instagram.id }}', NOW())",
                },
                notes: 'One row per fanout run. A retry job re-inserts (add a UNIQUE on job_id if you want dedupe).',
              },
            ],
            connections: {
              'Webhook or Sub-Workflow Trigger': {
                main: [[{ node: 'Split by Platform', type: 'main', index: 0 }]],
              },
              'Split by Platform': {
                main: [[{ node: 'Route by Platform', type: 'main', index: 0 }]],
              },
              'Route by Platform': {
                main: [
                  [{ node: 'YouTube Upload', type: 'main', index: 0 }],
                  [{ node: 'TikTok Init Upload', type: 'main', index: 0 }],
                  [{ node: 'Instagram Create Container', type: 'main', index: 0 }],
                ],
              },
              'YouTube Upload': {
                main: [[{ node: 'Merge Results', type: 'main', index: 0 }]],
              },
              'TikTok Init Upload': {
                main: [[{ node: 'Merge Results', type: 'main', index: 1 }]],
              },
              'Instagram Create Container': {
                main: [[{ node: 'Merge Results', type: 'main', index: 2 }]],
              },
              'Merge Results': {
                main: [[{ node: 'Log Publication', type: 'main', index: 0 }]],
              },
            },
          },
          instructional_markdown: `## Multi-Platform Publish Fanout (Standalone)

Takes a finished MP4 + per-platform metadata and posts to **YouTube, TikTok, Instagram** in parallel. This is the same shape as the sub-workflow embedded inside \`create_job\`'s parent — extracted as a standalone workflow so you can import it on its own if you want to plug the publish step into a different pipeline.

### What it does

1. **Webhook or Sub-Workflow Trigger** accepts \`{ job_id, mp4_urls: { youtube, tiktok, instagram }, metadata }\`.
2. **Split by Platform** emits one item per target platform so each branch runs in isolation.
3. **Route by Platform** sends each item down the correct upload branch.
4. **YouTube / TikTok / Instagram** upload nodes hit each platform's own API with the appropriate credentials.
5. **Merge Results** joins the three branch outcomes into one item.
6. **Log Publication** writes a single row to \`publication_log\` per job.

### Credentials to set up

- **YouTube OAuth2** — Google Cloud OAuth client, scope \`youtube.upload\`.
- **TikTok HTTP Header** — header \`Authorization\`, value \`Bearer YOUR_TIKTOK_TOKEN\`.
- **Instagram HTTP Header** — header \`Authorization\`, value \`Bearer YOUR_LONG_LIVED_TOKEN\`.
- **Postgres** — Supabase connection string with INSERT on \`publication_log\`.

### Operational notes

- TikTok + Instagram both need a follow-up call (\`presigned PUT\` for TikTok, \`/media_publish\` for Instagram) after the initial init — the scaffold shows the entry-point call to keep the diagram readable.
- YouTube's resumable-upload flow is recommended for MP4s over 100 MB — swap the single HTTP node for the multi-part n8n YouTube node when you productize.
- Wrap each upload in a **Wait + Retry** loop with exponential backoff to survive platform 429s.`,
          generated_at: '2026-01-01T00:00:00.000Z',
        },
        sub_workflows: {},
      },
    },
  },
};

/**
 * The ordered list rendered in the gallery. Add new templates to the end so
 * earlier templates' rank stays stable.
 */

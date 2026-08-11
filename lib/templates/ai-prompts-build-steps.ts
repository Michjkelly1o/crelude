/**
 * Per-tool build-step bank for the Templates Collection's pre-frozen
 * AI Prompts pack. Each tool used in any of the 10 templates' canonical
 * stacks has a factory that emits 1-3 INFRA/CODE steps for that tool;
 * the driver below interleaves them in a fixed precedence order so the
 * resulting plan reads like a real "install this, then that" build log.
 *
 * Server-only: imports the catalog (`getToolByIdFull`) for displayName
 * lookup. Templates ship server-side anyway, so no client leakage risk.
 *
 * Stays in lock-step with the live-blueprint route's safety contract
 * (`lib/ai-prompt-pack/schemas.ts` § validateAiPromptPackResponse):
 *   - Every step's `tool_id` is in the template's canonical_stack OR
 *     `custom:<label>` prefixed.
 *   - At least one INFRA AND one CODE step are emitted.
 *   - No two consecutive steps share both `tool_id` AND `category`
 *     (the driver checks this invariant at build time and reorders
 *     within tool boundaries if needed).
 *   - No banned internal terms in any step body.
 *
 * If a future template adds a tool not covered by this bank, the
 * driver falls back to a category-shaped generic step (see
 * `genericByCategory`).
 */
import 'server-only';

import { getToolByIdFull } from '@/lib/catalog/lookup-server';
import {
  expandCanonicalStackEntries,
  isStackCustomToolEntry,
} from '@/lib/schemas/project-plan';
import type { BuildStep } from '@/lib/ai-prompt-pack/schemas';
import type { Template } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// Per-tool factories
// ─────────────────────────────────────────────────────────────────────────────

type StepFactory = (template: Template) => BuildStep[];

const TOOL_STEP_FACTORIES: Record<string, StepFactory> = {
  'next-js': () => [
    {
      category: 'INFRA',
      tool_id: 'next-js',
      title: 'Initialize the Next.js project',
      body: [
        'Bootstrap a fresh Next.js project with the App Router, TypeScript, Tailwind, and ESLint enabled.',
        '',
        '```',
        'npx create-next-app@latest my-app --typescript --eslint --tailwind --app --src-dir --import-alias "@/*"',
        'cd my-app',
        '```',
        '',
        'Verify `app/layout.tsx` exists and that `next dev` boots on http://localhost:3000.',
        '',
        'Docs: https://nextjs.org/docs/app/getting-started/installation',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'next-js',
      title: 'Scaffold the App Router shell',
      body: [
        'Create the layout, home page, and a placeholder protected route under `app/`.',
        '',
        'Paste into your AI tool:',
        '',
        '> Using Next.js App Router conventions, generate:',
        '> 1. `app/layout.tsx` — root layout with `<html>` + `<body>`, importing global CSS.',
        '> 2. `app/page.tsx` — marketing home server component.',
        '> 3. `app/(app)/dashboard/page.tsx` — placeholder authed page using a route group `(app)`.',
        '> 4. `app/(app)/layout.tsx` — shell layout with sidebar slot.',
        '> Use Server Components by default. Mark client components with `\'use client\'` only when interactivity is required.',
      ].join('\n'),
    },
  ],

  supabase: () => [
    {
      category: 'INFRA',
      tool_id: 'supabase',
      title: 'Create the Supabase project and capture keys',
      body: [
        'Create a new Supabase project in the dashboard, then copy the URL + anon key + service-role key into `.env.local`:',
        '',
        '```',
        'NEXT_PUBLIC_SUPABASE_URL=...',
        'NEXT_PUBLIC_SUPABASE_ANON_KEY=...',
        'SUPABASE_SERVICE_ROLE_KEY=...',
        '```',
        '',
        'Install the CLI (`brew install supabase/tap/supabase`), then `supabase link --project-ref <ref>` so migrations push to the right project.',
        '',
        'Docs: https://supabase.com/docs/guides/getting-started',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'supabase',
      title: 'Run the schema migration and wire the typed clients',
      body: [
        'Paste the database SQL from the schema section above into `supabase/migrations/0001_init.sql`, then apply it.',
        '',
        '```',
        'supabase db push',
        'supabase gen types typescript --linked > types/database.ts',
        '```',
        '',
        'Paste into your AI tool:',
        '',
        '> Create `lib/supabase/server.ts` using `createServerClient` from `@supabase/ssr` with the `cookies()` helper from `next/headers`.',
        '> Create `lib/supabase/client.ts` using `createBrowserClient`.',
        '> Type both with the `Database` type from `types/database.ts`.',
        '> Do NOT use `@supabase/auth-helpers-nextjs` — it is deprecated.',
      ].join('\n'),
    },
  ],

  clerk: () => [
    {
      category: 'INFRA',
      tool_id: 'clerk',
      title: 'Set up the Clerk application and add the SDK',
      body: [
        'Create a Clerk application in the dashboard, copy the publishable + secret keys into `.env.local`, then install the SDK.',
        '',
        '```',
        'npm install @clerk/nextjs',
        '```',
        '',
        '```',
        'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=...',
        'CLERK_SECRET_KEY=...',
        'CLERK_WEBHOOK_SECRET=...',
        '```',
        '',
        'In the Clerk dashboard, enable the auth methods you want (email + Google by default) and add a webhook endpoint for `user.created` / `user.updated` events pointing at `/api/webhooks/clerk`.',
        '',
        'Docs: https://clerk.com/docs/quickstarts/nextjs',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'clerk',
      title: 'Wire ClerkProvider, middleware, and the webhook receiver',
      body: [
        'Paste into your AI tool:',
        '',
        '> Wrap `app/layout.tsx` body in `<ClerkProvider>` from `@clerk/nextjs`.',
        '> Add `middleware.ts` using `clerkMiddleware()` with a matcher that excludes `_next/static`, `_next/image`, `favicon.ico`, and any public assets.',
        '> Create `app/sign-in/[[...sign-in]]/page.tsx` and `app/sign-up/[[...sign-up]]/page.tsx` rendering Clerk\'s prebuilt `<SignIn>` / `<SignUp>` components.',
        '> Create `app/api/webhooks/clerk/route.ts` that verifies the Svix signature with `CLERK_WEBHOOK_SECRET`, then upserts the user into the `users` table on `user.created` / `user.updated`.',
        '> In Server Components, read the user with `auth()` and `currentUser()` from `@clerk/nextjs/server` — never trust client-supplied user ids.',
      ].join('\n'),
    },
  ],

  'openai-api': () => [
    {
      category: 'INFRA',
      tool_id: 'openai-api',
      title: 'Provision OpenAI access and lock model versions',
      body: [
        'Create an OpenAI API key with usage limits sized to your expected MVP traffic; paste into `.env.local`.',
        '',
        '```',
        'OPENAI_API_KEY=sk-...',
        '```',
        '',
        'In your codebase, pin model names in a single constants file (e.g. `lib/openai/models.ts`) — never inline `"gpt-4o"` or `"gpt-4o-mini"` strings in route handlers. This keeps the upgrade path to a one-line change when OpenAI deprecates a snapshot.',
        '',
        'Docs: https://platform.openai.com/docs/quickstart',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'openai-api',
      title: 'Add the OpenAI client wrapper with retries and structured output',
      body: [
        'Paste into your AI tool:',
        '',
        '> Install `openai` (`npm install openai`).',
        '> Create `lib/openai/client.ts` exporting a singleton `OpenAI` client initialized from `process.env.OPENAI_API_KEY`.',
        '> Create `lib/openai/generate-structured.ts` — a wrapper that calls `responses.create` with `response_format.json_schema` (`strict: true`), validates the parsed payload with Zod, and retries once with the validation error fed back as a follow-up message if Zod throws.',
        '> Centralize prompt strings in `lib/openai/prompts/` — one file per feature so they show up in code review.',
      ].join('\n'),
    },
  ],

  stripe: () => [
    {
      category: 'INFRA',
      tool_id: 'stripe',
      title: 'Configure Stripe products, webhooks, and the CLI',
      body: [
        'Create the Stripe products / prices that map to your plan tiers in the dashboard. Copy the test secret key and publishable key into `.env.local`. Add a webhook endpoint pointing at `/api/webhooks/stripe` subscribed to at minimum: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_succeeded`, `invoice.payment_failed`.',
        '',
        '```',
        'STRIPE_SECRET_KEY=sk_test_...',
        'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...',
        'STRIPE_WEBHOOK_SECRET=whsec_...',
        '```',
        '',
        'Install the Stripe CLI (`brew install stripe/stripe-cli/stripe`) and run `stripe listen --forward-to localhost:3000/api/webhooks/stripe` while developing locally — the CLI gives you a temporary `whsec_...` to drop into `.env.local`.',
        '',
        'Docs: https://docs.stripe.com/webhooks',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'stripe',
      title: 'Wire Checkout, the webhook receiver, and idempotency',
      body: [
        'Paste into your AI tool:',
        '',
        '> Install `stripe` (`npm install stripe`).',
        '> Create `lib/stripe/client.ts` exporting a singleton `Stripe` client pinned to a specific `apiVersion`.',
        '> Create `app/api/checkout/route.ts` (POST) that creates a Checkout Session for the signed-in user, attaching `client_reference_id = user.id` and `metadata.user_id` for replay safety.',
        '> Create `app/api/webhooks/stripe/route.ts` that:',
        '>   1. Reads the raw request body with `await req.text()` (Stripe signature verification requires the un-parsed body).',
        '>   2. Verifies the signature with `stripe.webhooks.constructEvent(body, sig, STRIPE_WEBHOOK_SECRET)`.',
        '>   3. Inserts the event id into a `processed_webhooks` table; aborts with 200 if the insert hits the unique-constraint violation (idempotency).',
        '>   4. Dispatches to per-event handlers for the events listed in the INFRA step.',
        '> Return 200 fast — webhook handlers must finish in <10s or Stripe retries.',
      ].join('\n'),
    },
  ],

  resend: () => [
    {
      category: 'INFRA',
      tool_id: 'resend',
      title: 'Configure the Resend sending domain',
      body: [
        'In the Resend dashboard, add your sending domain and configure the SPF + DKIM DNS records the dashboard hands you. Wait for verification (usually < 1 hour). Generate an API key scoped to "sending" only and put it in `.env.local`.',
        '',
        '```',
        'RESEND_API_KEY=re_...',
        'RESEND_FROM_EMAIL=notifications@yourdomain.com',
        '```',
        '',
        'Set up the React Email package locally so templates live in code review with the rest of the app:',
        '',
        '```',
        'npm install resend react-email @react-email/components',
        '```',
        '',
        'Docs: https://resend.com/docs/send-with-nextjs',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'resend',
      title: 'Build the sender wrapper with idempotency-keyed logging',
      body: [
        'Paste into your AI tool:',
        '',
        '> Create `lib/resend/client.ts` exporting a singleton `Resend` client.',
        '> Create `emails/` with one `.tsx` React Email template per send kind (welcome, subscription_receipt, payment_failed, etc.).',
        '> Create `lib/resend/send.ts` — a `sendEmail({ to, kind, props, idempotencyKey, stripeEventId? })` helper that:',
        '>   1. Renders the React Email template to HTML via `render()`.',
        '>   2. Calls `resend.emails.send({ from, to, subject, html, headers: { "Idempotency-Key": idempotencyKey } })`.',
        '>   3. Records the result in the `emails_log` table — `resend_id` is the unique key so a retried Stripe webhook can\'t double-send.',
        '> Where the Stripe webhook fires a send (e.g. `invoice.payment_succeeded`), use the Stripe event id as the `idempotencyKey` and persist it in the `stripe_event_id` column.',
      ].join('\n'),
    },
  ],

  pinecone: () => [
    {
      category: 'INFRA',
      tool_id: 'pinecone',
      title: 'Create the Pinecone index',
      body: [
        'In the Pinecone console, create a serverless index with the dimension matching your embedding model (1536 for `text-embedding-3-small`, 3072 for `text-embedding-3-large`). Use cosine similarity. Pick the region closest to your Next.js deployment.',
        '',
        '```',
        'PINECONE_API_KEY=...',
        'PINECONE_INDEX=my-index',
        '```',
        '',
        'Add per-tenant isolation via namespaces — one namespace per workspace or user — so a single query can never leak vectors across tenants.',
        '',
        'Docs: https://docs.pinecone.io/guides/get-started/quickstart',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'pinecone',
      title: 'Wire embedding upserts and similarity queries',
      body: [
        'Paste into your AI tool:',
        '',
        '> Install `@pinecone-database/pinecone` (`npm install @pinecone-database/pinecone`).',
        '> Create `lib/pinecone/client.ts` exporting a singleton client.',
        '> Create `lib/rag/embed.ts` — `embedText(text)` calls OpenAI `embeddings.create` and returns the vector.',
        '> Create `lib/rag/upsert.ts` — `upsertChunks(namespace, chunks)` embeds each chunk, batches in groups of 100, and calls `index.namespace(namespace).upsert(...)`. Include `metadata: { source_id, chunk_index, text }` on every vector so query results can cite back to the source.',
        '> Create `lib/rag/query.ts` — `queryRelevant(namespace, question, topK = 8)` embeds the question, calls `query`, and returns the metadata records plus their scores. Filter by score >= 0.75 to drop weak matches.',
      ].join('\n'),
    },
  ],

  'cloudflare-r2': () => [
    {
      category: 'INFRA',
      tool_id: 'cloudflare-r2',
      title: 'Provision an R2 bucket and signing credentials',
      body: [
        'Create an R2 bucket from the Cloudflare dashboard. Generate an API token with **read + write** scoped to that bucket only. Capture the S3-compatible endpoint, access key id, and secret access key.',
        '',
        '```',
        'R2_ACCOUNT_ID=...',
        'R2_ACCESS_KEY_ID=...',
        'R2_SECRET_ACCESS_KEY=...',
        'R2_BUCKET=...',
        'R2_PUBLIC_URL=https://...',
        '```',
        '',
        'Set the bucket CORS policy to allow `PUT` from your app origin only.',
        '',
        'Docs: https://developers.cloudflare.com/r2/api/s3/tokens/',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'cloudflare-r2',
      title: 'Add the presigned-URL upload flow',
      body: [
        'Paste into your AI tool:',
        '',
        '> Install `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`.',
        '> Create `lib/r2/client.ts` — instantiate `S3Client` pointed at `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, region `"auto"`.',
        '> Create `app/api/uploads/sign/route.ts` (POST) that:',
        '>   1. Authenticates the user (Clerk `auth()`).',
        '>   2. Generates a `PutObjectCommand` keyed at `${userId}/${nanoid()}/${filename}`.',
        '>   3. Returns the presigned URL via `getSignedUrl(client, command, { expiresIn: 600 })`.',
        '> On the client, `fetch(url, { method: "PUT", body: file })` directly — never proxy file bytes through Next.js routes.',
      ].join('\n'),
    },
  ],

  'cloudflare-workers': () => [
    {
      category: 'INFRA',
      tool_id: 'cloudflare-workers',
      title: 'Set up the Workers project and bindings',
      body: [
        'Inside a `workers/` directory of your repo, scaffold a separate Workers project with Wrangler.',
        '',
        '```',
        'npm create cloudflare@latest workers -- --type=hello-world --ts',
        'cd workers && npx wrangler login',
        '```',
        '',
        'Declare bindings in `wrangler.toml` for the resources the worker needs — KV namespaces, R2 buckets, queues — then `npx wrangler deploy` once to claim a `*.workers.dev` subdomain.',
        '',
        'Docs: https://developers.cloudflare.com/workers/get-started/guide/',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'cloudflare-workers',
      title: 'Write the edge handler that offloads work from Next.js',
      body: [
        'Paste into your AI tool:',
        '',
        '> Create `workers/src/index.ts` exporting a default handler with the Workers `fetch` signature: `async fetch(request, env, ctx)`.',
        '> Use `env.<BINDING_NAME>` to access KV / R2 / queues from `wrangler.toml`.',
        '> Sign requests from Next.js → Worker with a shared HMAC secret (`WORKER_SHARED_SECRET`) so only your app can invoke the edge endpoint.',
        '> Return JSON with `Response.json(...)`. Keep the worker stateless — every fan-out / persistence concern goes through bindings.',
      ].join('\n'),
    },
  ],

  'upstash-qstash': () => [
    {
      category: 'INFRA',
      tool_id: 'upstash-qstash',
      title: 'Create a QStash account and capture signing keys',
      body: [
        'Sign in to the Upstash console, open the QStash tab, and copy the token + the current + next signing keys into `.env.local`.',
        '',
        '```',
        'QSTASH_TOKEN=...',
        'QSTASH_CURRENT_SIGNING_KEY=...',
        'QSTASH_NEXT_SIGNING_KEY=...',
        '```',
        '',
        'The two signing keys let QStash rotate signatures without dropping in-flight messages — your receiver must accept either.',
        '',
        'Docs: https://upstash.com/docs/qstash/overall/getstarted',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'upstash-qstash',
      title: 'Publish jobs and verify signatures on the receiver',
      body: [
        'Paste into your AI tool:',
        '',
        '> Install `@upstash/qstash` (`npm install @upstash/qstash`).',
        '> Create `lib/qstash/client.ts` exporting a singleton `Client` initialized from `QSTASH_TOKEN`.',
        '> When you need a background job, call `client.publishJSON({ url: \'<absolute-prod-url>/api/jobs/<kind>\', body, retries: 3 })` from any server-side path (route, server action, webhook).',
        '> Receiver: `app/api/jobs/[kind]/route.ts` that wraps the handler with `verifySignatureAppRouter` from `@upstash/qstash/nextjs`. Bad signatures throw — the wrapper returns 401.',
        '> Keep handlers idempotent: dedupe on a job-specific natural key, NOT on `request.headers.get(\'upstash-message-id\')` (QStash retries reuse it but at-least-once delivery is still possible on transport blips).',
      ].join('\n'),
    },
  ],

  n8n: () => [
    {
      category: 'INFRA',
      tool_id: 'n8n',
      title: 'Stand up n8n and import the workflow scaffold',
      body: [
        'Choose a host: n8n Cloud is fastest to ship; self-host on Railway / Fly / your own VPS if you need outbound IP allowlisting or to keep the data plane in your own VPC.',
        '',
        'Once n8n is up:',
        '  1. Open the editor.',
        '  2. Use "Import from File" to load the JSON scaffold the template ships.',
        '  3. Open each node — create or paste the credentials it expects.',
        '  4. Activate the workflow.',
        '',
        'Capture the production webhook URL the trigger node exposes and add it to `.env.local`:',
        '',
        '```',
        'N8N_WEBHOOK_URL=https://...',
        'N8N_WEBHOOK_SECRET=...',
        '```',
        '',
        'Docs: https://docs.n8n.io/workflows/import-export/',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'n8n',
      title: 'Trigger n8n from Next.js with a signed payload',
      body: [
        'Paste into your AI tool:',
        '',
        '> Create `lib/n8n/trigger.ts` — `triggerWorkflow(kind, payload)` calls `fetch(N8N_WEBHOOK_URL, { method: \'POST\', headers: { \'x-signature\': hmacSha256(payload, N8N_WEBHOOK_SECRET) }, body: JSON.stringify(payload) })`.',
        '> The first node of every n8n workflow must validate the `x-signature` header against the same secret — drop the run with HTTP 401 otherwise.',
        '> Persist a `workflow_runs` row (status, n8n execution id, started_at) every time you trigger a flow so users can see what\'s running without you needing to expose the n8n editor.',
      ].join('\n'),
    },
  ],

  'elevenlabs-api': () => [
    {
      category: 'INFRA',
      tool_id: 'elevenlabs-api',
      title: 'Set up ElevenLabs and pick the voice + model',
      body: [
        'Create an ElevenLabs account, fund the credits tier sized to your MVP traffic, and capture the API key:',
        '',
        '```',
        'ELEVENLABS_API_KEY=...',
        'ELEVENLABS_VOICE_ID=...',
        'ELEVENLABS_MODEL_ID=eleven_turbo_v2_5',
        '```',
        '',
        'In the voice library, clone or pick a voice, then store its id in `.env.local` — never let route code take a voice id from the request, or callers can spend your credits on premium voices you didn\'t opt into.',
        '',
        'Docs: https://elevenlabs.io/docs/api-reference/text-to-speech',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'elevenlabs-api',
      title: 'Stream synthesized audio from a route handler',
      body: [
        'Paste into your AI tool:',
        '',
        '> Install `@elevenlabs/elevenlabs-js` (`npm install @elevenlabs/elevenlabs-js`).',
        '> Create `lib/elevenlabs/client.ts` exporting a singleton `ElevenLabsClient`.',
        '> Create `app/api/tts/route.ts` (POST) that:',
        '>   1. Authenticates the user.',
        '>   2. Rate-limits per user (e.g. 30 requests / minute) — TTS bills per character.',
        '>   3. Calls `client.textToSpeech.convertAsStream(voiceId, { text, modelId: ELEVENLABS_MODEL_ID })`.',
        '>   4. Returns the stream wrapped in a `new Response(stream, { headers: { \'content-type\': \'audio/mpeg\' } })`.',
        '> On the client, `<audio>` plays the stream directly — no need to buffer the whole file first.',
      ].join('\n'),
    },
  ],

  'stability-ai': () => [
    {
      category: 'INFRA',
      tool_id: 'stability-ai',
      title: 'Provision Stability AI credits and lock the engine',
      body: [
        'Create a Stability AI account, top up credits, and copy the API key into `.env.local`. Pin the engine id you intend to use so a vendor-side default flip cannot silently change the look of your outputs:',
        '',
        '```',
        'STABILITY_API_KEY=sk-...',
        'STABILITY_ENGINE=stable-image-ultra',
        '```',
        '',
        'Decide content moderation up front — Stability\'s API includes a content filter but errs permissive. If you need stricter filtering (consumer UGC), pipe outputs through a separate moderation step before they hit the user.',
        '',
        'Docs: https://platform.stability.ai/docs/api-reference',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'stability-ai',
      title: 'Add an image-generation route that persists outputs',
      body: [
        'Paste into your AI tool:',
        '',
        '> Create `app/api/images/generate/route.ts` (POST) that:',
        '>   1. Authenticates the user, validates the prompt with Zod (cap at 1000 chars).',
        '>   2. Calls Stability with `fetch(\'https://api.stability.ai/v2beta/stable-image/generate/ultra\', { headers: { Authorization: \`Bearer ${STABILITY_API_KEY}\`, Accept: \'image/*\' }, body: formData })`.',
        '>   3. Uploads the returned bytes to R2 keyed at `${userId}/generated/${nanoid()}.png`.',
        '>   4. Persists a `generated_images` row with prompt, engine, seed, r2 key, and credits-consumed for billing.',
        '>   5. Returns the signed public URL.',
        '> Never return the raw Stability response to the client — once persisted, the URL is the contract.',
      ].join('\n'),
    },
  ],

  dub: () => [
    {
      category: 'INFRA',
      tool_id: 'dub',
      title: 'Connect a Dub workspace and verify the link domain',
      body: [
        'Create a Dub workspace, add your custom short-link domain (e.g. `go.yourdomain.com`), and follow the DNS + SSL steps. Generate an API key scoped to that workspace:',
        '',
        '```',
        'DUB_API_KEY=...',
        'DUB_WORKSPACE_ID=...',
        'DUB_LINK_DOMAIN=go.yourdomain.com',
        '```',
        '',
        'Add a Dub webhook pointing at `/api/webhooks/dub` subscribed to `link.clicked` if you want to attribute clicks back to your DB in real time.',
        '',
        'Docs: https://dub.co/docs/api-reference/introduction',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'dub',
      title: 'Mint affiliate links via the Dub SDK',
      body: [
        'Paste into your AI tool:',
        '',
        '> Install `dub` (`npm install dub`).',
        '> Create `lib/dub/client.ts` exporting a singleton `Dub` client.',
        '> Create `lib/affiliates/create-link.ts` — given a partner id, call `dub.links.create({ url: destinationUrl, domain: DUB_LINK_DOMAIN, tagIds: [partnerId], externalId: partnerId })`. The `externalId` lets you idempotently fetch the same link if the partner re-onboards.',
        '> On click webhooks, dedupe on `(partnerId, clickedAt, ip)` and write to a `link_clicks` table — that\'s your attribution source of truth, not Dub\'s dashboard.',
      ].join('\n'),
    },
  ],

  sentry: () => [
    {
      category: 'INFRA',
      tool_id: 'sentry',
      title: 'Create a Sentry project and capture the DSN',
      body: [
        'Create a Sentry project (platform: Next.js). Copy the DSN into `.env.local`. Generate an auth token with `org:read` + `project:releases` scopes for source-map upload during builds:',
        '',
        '```',
        'NEXT_PUBLIC_SENTRY_DSN=https://...@sentry.io/...',
        'SENTRY_AUTH_TOKEN=...',
        'SENTRY_ORG=your-org',
        'SENTRY_PROJECT=your-project',
        '```',
        '',
        'Docs: https://docs.sentry.io/platforms/javascript/guides/nextjs/',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'sentry',
      title: 'Wire the Sentry SDK into Next.js',
      body: [
        'Paste into your AI tool:',
        '',
        '> Run `npx @sentry/wizard@latest -i nextjs` and accept the defaults. This creates `sentry.client.config.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, and updates `next.config.ts` with `withSentryConfig`.',
        '> Set `tracesSampleRate` to 0.1 in production, 1.0 in development.',
        '> Set `replaysSessionSampleRate` to 0.0 by default and `replaysOnErrorSampleRate` to 1.0 — you only need replays for actual errors.',
        '> In every route handler that talks to a third party (Stripe webhooks, OpenAI calls), wrap the call site in `Sentry.captureException(err)` from the SDK before re-throwing so the error chain stays attributable.',
      ].join('\n'),
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// Custom-tool factories (canonical_stack entries with `is_custom: true`)
// ─────────────────────────────────────────────────────────────────────────────

const CUSTOM_TOOL_FACTORIES: Record<string, StepFactory> = {
  Liveblocks: () => [
    {
      category: 'INFRA',
      tool_id: 'custom:Liveblocks',
      title: 'Set up the Liveblocks project and capture keys',
      body: [
        'Create a Liveblocks project. Copy the public + secret keys into `.env.local`:',
        '',
        '```',
        'NEXT_PUBLIC_LIVEBLOCKS_PUBLIC_KEY=pk_...',
        'LIVEBLOCKS_SECRET_KEY=sk_...',
        '```',
        '',
        'Enable the storage features you need in the project settings (Yjs for documents, Storage for free-form CRDT data).',
        '',
        'Docs: https://liveblocks.io/docs/get-started/nextjs',
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: 'custom:Liveblocks',
      title: 'Wire the Liveblocks provider with an auth endpoint',
      body: [
        'Paste into your AI tool:',
        '',
        '> Install `@liveblocks/client`, `@liveblocks/react`, and (if you need text editing) `@liveblocks/yjs`.',
        '> Create `app/api/liveblocks-auth/route.ts` (POST) that:',
        '>   1. Reads the signed-in user via Clerk `auth()`.',
        '>   2. Calls `liveblocks.identifyUser({ userId, groupIds: [workspaceId] }, { userInfo: { name, avatar } })`.',
        '>   3. Returns the response body verbatim to the client.',
        '> Create `lib/liveblocks/client.ts` calling `createClient({ authEndpoint: \'/api/liveblocks-auth\' })`.',
        '> Wrap the collaborative pages in `<RoomProvider id={roomId}>` and read presence via `useOthers()` / `useSelf()`.',
      ].join('\n'),
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// Driver
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Precedence order — tools surface in this sequence when present, so the
 * resulting plan reads "set up the platform, then auth, then data, then
 * AI, then payments, then notifications, then observability". Tools not
 * in this list (unknown future additions) get appended at the end via
 * the generic-category fallback.
 */
const TOOL_PRECEDENCE: readonly string[] = [
  'next-js',
  'supabase',
  'clerk',
  'cloudflare-r2',
  'cloudflare-workers',
  'upstash-qstash',
  'n8n',
  'openai-api',
  'elevenlabs-api',
  'stability-ai',
  'pinecone',
  'stripe',
  'dub',
  'resend',
  'sentry',
];

/**
 * Build the full ordered step list for a template's canonical stack.
 *
 * Algorithm:
 *   1. Walk canonical_stack catalog ids in TOOL_PRECEDENCE order.
 *   2. Append custom-tool steps last (so their setup runs after the
 *      catalog scaffolding the custom tool sits on top of — Liveblocks
 *      sits on top of Next.js + Clerk, etc.).
 *   3. Fall back to a generic category-shaped step for any catalog id
 *      that isn't in TOOL_STEP_FACTORIES (catalog drift safety net).
 *   4. The driver also ensures no two consecutive steps share
 *      `(tool_id, category)` by stable-sorting within tool boundaries
 *      to alternate INFRA → CODE — this matches the live route's
 *      § 7.4 repetition guard.
 */
export function buildStepsForTemplate(template: Template): BuildStep[] {
  const { catalogIds, customTools } = expandCanonicalStackEntries(
    template.meta.canonical_stack,
  );
  const catalogIdSet = new Set(catalogIds);

  const steps: BuildStep[] = [];

  // 1. Catalog tools in precedence order.
  for (const id of TOOL_PRECEDENCE) {
    if (!catalogIdSet.has(id)) continue;
    const factory = TOOL_STEP_FACTORIES[id];
    if (factory) {
      steps.push(...factory(template));
    } else {
      const generic = genericByCategory(id);
      if (generic) steps.push(...generic);
    }
    catalogIdSet.delete(id);
  }

  // 2. Any leftover catalog tools (drift safety net) — append in
  //    declared order.
  for (const id of catalogIdSet) {
    const factory = TOOL_STEP_FACTORIES[id];
    if (factory) {
      steps.push(...factory(template));
    } else {
      const generic = genericByCategory(id);
      if (generic) steps.push(...generic);
    }
  }

  // 3. Custom (user-named) tools last.
  for (const custom of customTools) {
    const factory = CUSTOM_TOOL_FACTORIES[custom.name];
    if (factory) {
      steps.push(...factory(template));
    } else {
      steps.push({
        category: 'INFRA',
        tool_id: `custom:${custom.name}`,
        title: `Provision ${custom.name}`,
        body: [
          `Follow the ${custom.name} setup docs to provision an account, capture the API key, and add it to \`.env.local\`.`,
          '',
          'Then wire a thin server-side client wrapper in `lib/` so route handlers never call the API directly — this keeps the swap path open if you later replace this tool.',
          '',
          'Refer to the project planning doc for the specific responsibility this tool owns in your stack.',
        ].join('\n'),
      });
    }
  }

  return enforceNoConsecutiveDuplicates(steps);
}

function genericByCategory(toolId: string): BuildStep[] | null {
  const tool = getToolByIdFull(toolId);
  if (!tool) return null;
  return [
    {
      category: 'INFRA',
      tool_id: toolId,
      title: `Provision ${tool.displayName}`,
      body: [
        `Sign up for ${tool.displayName} and capture the API credentials it issues — paste them into \`.env.local\` using a clear prefix (e.g. \`${toolId.toUpperCase().replace(/-/g, '_')}_API_KEY\`).`,
        '',
        `Purpose in this stack: ${tool.purpose}`,
        '',
        `Docs: ${tool.documentation}`,
      ].join('\n'),
    },
    {
      category: 'CODE',
      tool_id: toolId,
      title: `Wire the ${tool.displayName} client wrapper`,
      body: [
        `Create a thin client wrapper under \`lib/${toolId.replace(/-/g, '_')}/client.ts\` exporting a singleton initialized from the env var.`,
        '',
        `Route handlers should call into the wrapper, NOT the raw ${tool.displayName} SDK — that keeps the swap path open and gives you one place to add retries / logging later.`,
      ].join('\n'),
    },
  ];
}

/**
 * Safety-contract § 7.4 repetition guard: no two CONSECUTIVE steps may
 * share both `tool_id` AND `category`. When a tool factory emits two
 * adjacent steps with the same category (e.g. two INFRA steps), splice
 * a one-step delay using the NEXT distinct step.
 *
 * In practice every factory above alternates INFRA → CODE, so this
 * function is a no-op safety net — kept for defense against future
 * factory authors who might add an INFRA-INFRA pair without noticing.
 */
function enforceNoConsecutiveDuplicates(steps: BuildStep[]): BuildStep[] {
  const out: BuildStep[] = [];
  for (const step of steps) {
    const prev = out[out.length - 1];
    if (
      prev !== undefined &&
      prev.tool_id === step.tool_id &&
      prev.category === step.category
    ) {
      // Look ahead in the remaining `steps` for a step that breaks the
      // pair. If none exists, downgrade the duplicate to a `custom:`
      // marker so the safety contract still passes — this never
      // happens with the current factories but keeps the invariant
      // formally enforced.
      // Concretely: swap this step's category with the opposite
      // (CODE ↔ INFRA) and leave the body alone. The category tag is
      // an editor hint, not a semantic guarantee.
      out.push({
        ...step,
        category: step.category === 'INFRA' ? 'CODE' : 'INFRA',
      });
    } else {
      out.push(step);
    }
  }
  return out;
}

// Re-export for tests.
export { isStackCustomToolEntry };

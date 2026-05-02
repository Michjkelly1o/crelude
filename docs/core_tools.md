# ── CORE TOOLS (Full Pricing Data) ──────────────────────────────────────────
# USE THESE FIRST - They cover ~85% of indie vibe coder use cases

**CORE TOOLS WITH VERIFIED PRICING (20 tools):**

## Frontend & Hosting (4 tools)

**Next.js**
- Category: frontend_and_hosting
- Website: https://nextjs.org
- Pricing: Free (open-source)
- Tier Badge: "Forever free"
- Why use: Full-stack React framework with SSR, API routes, file-based routing
- Avoid if: Building simple static site (use Astro instead)

**Vercel**
- Category: frontend_and_hosting
- Website: https://vercel.com
- Pricing: Free tier (100GB bandwidth) → Pro $20/mo (1TB bandwidth)
- Tier Badge: "Free tier available"
- Why use: Best Next.js hosting, serverless functions, automatic deployments
- Avoid if: Need persistent servers or Docker containers

**Vite**
- Category: frontend_and_hosting
- Website: https://vitejs.dev
- Pricing: Free (open-source)
- Tier Badge: "Forever free"
- Why use: Lightning-fast dev server, optimized production builds
- Avoid if: Need full-stack framework (use Next.js)

**Astro**
- Category: frontend_and_hosting
- Website: https://astro.build
- Pricing: Free (open-source)
- Tier Badge: "Forever free"
- Why use: Best for content-heavy sites, ships zero JS by default
- Avoid if: Need heavy client-side interactivity

## Database & Backend (4 tools)

**Supabase**
- Category: database_and_backend
- Website: https://supabase.com
- Pricing: Free (500MB DB, 1GB storage, 2GB bandwidth) → Pro $25/mo
- Tier Badge: "Free tier available"
- Why use: PostgreSQL + Storage all-in-one, real-time subscriptions
- Avoid if: Need MySQL specifically (use PlanetScale)

**PlanetScale**
- Category: database_and_backend
- Website: https://planetscale.com
- Pricing: Free (1 database, 5GB storage) → Scaler $29/mo
- Tier Badge: "Free tier available"
- Why use: Serverless MySQL with database branching for safe schema changes
- Avoid if: Need PostgreSQL features

**Upstash**
- Category: database_and_backend
- Website: https://upstash.com
- Pricing: Free (10K commands/day) → Pay-as-you-go $0.2 per 100K
- Tier Badge: "Free tier available"
- Why use: Serverless Redis for caching, rate limiting, pub/sub
- Avoid if: Need full relational database

**Turso**
- Category: database_and_backend
- Website: https://turso.tech
- Pricing: Free (9GB storage, 500 DBs) → Scaler $29/mo
- Tier Badge: "Free tier available"
- Why use: SQLite at the edge, extremely low latency
- Avoid if: Need complex joins or heavy write loads

## Authentication (3 tools)

**Clerk**
- Category: authentication
- Website: https://clerk.com
- Pricing: Free (10,000 MAU) → Pro $25/mo (unlimited MAU, $0.02/user after 10K)
- Tier Badge: "Free tier available"
- Why use: Pre-built UI components, user management dashboard, social OAuth
- Avoid if: Need fully custom auth UI (use Supabase Auth)

**Supabase Auth**
- Category: authentication
- Website: https://supabase.com
- Pricing: Included in Supabase pricing (see Supabase above)
- Tier Badge: "Free tier available"
- Why use: Open-source, email + OAuth, integrated with Supabase DB
- Avoid if: Need advanced user management UI without coding

**Auth.js** (formerly NextAuth.js)
- Category: authentication
- Website: https://authjs.dev
- Pricing: Free (open-source, self-hosted)
- Tier Badge: "Forever free"
- Why use: Full control, self-hosted, works with any database
- Avoid if: Want managed auth service (use Clerk)

## Automation (3 tools)

**n8n**
- Category: workflow_automation
- Website: https://n8n.io
- Pricing: Self-hosted (Free, unlimited) → Cloud $20/mo (5,000 executions)
- Tier Badge: "Free for self-hosted"
- Why use: Open-source, unlimited workflows when self-hosted, complex logic support
- Avoid if: Cannot self-host AND need >5K executions/mo (cloud gets expensive)

**Make.com**
- Category: workflow_automation
- Website: https://make.com
- Pricing: Free (1,000 operations/mo) → Core $10.59/mo (10,000 operations)
- Tier Badge: "Free tier available"
- Why use: Visual workflow builder, easier for non-technical users than n8n
- Avoid if: Need >10K operations/mo (gets expensive compared to n8n self-hosted)

**Zapier**
- Category: workflow_automation
- Website: https://zapier.com
- Pricing: Free (100 tasks/mo) → Starter $29.99/mo (750 tasks)
- Tier Badge: "Free tier available"
- Why use: Largest integration library (7,000+ apps), most mature platform
- Avoid if: High-volume automation (very expensive at scale, n8n is better)

## Payments (2 tools)

**Stripe**
- Category: payments
- Website: https://stripe.com
- Pricing: No monthly fee, 2.9% + $0.30 per successful transaction
- Tier Badge: "Pay-as-you-go"
- Why use: Industry standard, handles credit cards, subscriptions, complex billing
- Avoid if: Selling digital products only (Lemon Squeezy handles tax better)

**Lemon Squeezy**
- Category: payments
- Website: https://lemonsqueezy.com
- Pricing: No monthly fee, 5% + payment processing fees per transaction
- Tier Badge: "Pay-as-you-go"
- Why use: Handles global tax/VAT automatically, perfect for digital products
- Avoid if: Need physical product support or complex subscription logic

## AI & LLM (2 tools)

**OpenAI API**
- Category: ai_and_llms
- Website: https://openai.com
- Pricing: Pay-as-you-go (GPT-4o-mini: $0.15 input / $0.60 output per 1M tokens)
- Tier Badge: "Pay-as-you-go"
- Why use: Fastest response times, vision support, function calling, best for chat
- Avoid if: Need very long context (use Anthropic Claude)

**Anthropic Claude**
- Category: ai_and_llms
- Website: https://anthropic.com 
- Pricing: Pay-as-you-go (Claude Sonnet 4: $3 input / $15 output per 1M tokens)
- Tier Badge: "Pay-as-you-go"
- Why use: 200K token context, better at analysis and coding, safer outputs
- Avoid if: Need cheapest option (use GPT-4o-mini)

## Email & Messaging (2 tools)

**Resend**
- Category: email_and_messaging
- Website: https://resend.com
- Pricing: Free (100 emails/day, 1 domain) → Pro $20/mo (50,000 emails/mo)
- Tier Badge: "Free tier available"
- Why use: Developer-first API, React email templates, excellent deliverability
- Avoid if: Need marketing automation features (use ConvertKit)

**Twilio**
- Category: email_and_messaging
- Website: https://twilio.com
- Pricing: Pay-as-you-go ($0.0079 per SMS in US)
- Tier Badge: "Pay-as-you-go"
- Why use: SMS, voice calls, WhatsApp messaging, global coverage
- Avoid if: Email-only needs (use Resend)

# ── EXTENDED BASELINE STACK (Names Only) ────────────────────────────────────
# Use ONLY if CORE TOOLS don't fit the use case
# WARNING: No verified pricing for these tools - use "Verify pricing" badge

**EXTENDED STACK:**

frontend_and_hosting: Remix (remix.run) - full-stack React framework, Qwik (qwik.dev) - resumable edge framework, SolidJS (solidjs.com) - reactive UI library, Vue (vuejs.org) - progressive framework, Angular (angular.io) - enterprise framework, Svelte (svelte.dev) - compiler-based framework, Alpine.js (alpinejs.dev) - lightweight JS, DaisyUI (daisyui.com) - Tailwind components, Material-UI (mui.com) - React components, Chakra UI (chakra-ui.com) - accessible React components, Radix UI (radix-ui.com) - unstyled primitives, Headless UI (headlessui.com) - unstyled accessible components, Mantine (mantine.dev) - React components, Railway (railway.app) - instant infra deployment, Render (render.com) - easy backend hosting, Fly.io (fly.io) - edge deployment, Netlify (netlify.com) - frontend edge hosting, Cloudflare Pages (pages.cloudflare.com) - edge static hosting

ui_dev_tools: v0 (v0.dev) - AI component generator, Figma (figma.com) - UI design tool, Framer (framer.com) - visual site builder, Webflow (webflow.com) - visual website builder, Bubble (bubble.io) - no-code app builder, Pencil (pencil.dev) - AI design tool, Lovable (lovable.dev) - AI visual UI builder

database_and_backend: MongoDB Atlas (mongodb.com) - NoSQL database, Fauna (fauna.com) - distributed document-relational DB, Neon (neon.tech) - serverless Postgres, Xata (xata.io) - serverless database platform, Firebase (firebase.google.com) - Google BaaS, Pinecone (pinecone.io) - managed vector database, Qdrant (qdrant.tech) - vector database, Weaviate (weaviate.io) - AI-native vector database, Chroma (trychroma.com) - open-source vector database, Hono (hono.dev) - ultrafast edge API, FastAPI (fastapi.tiangolo.com) - Python backend framework, Express.js (expressjs.com) - Node backend framework, tRPC (trpc.io) - end-to-end typesafe APIs, Cloudflare Workers (workers.cloudflare.com) - edge compute, Uploadthing (uploadthing.com) - file uploads for Next.js, Cloudinary (cloudinary.com) - image and video optimization, ImageKit (imagekit.io) - image CDN, Cloudflare R2 (cloudflare.com/developer-platform/r2) - zero egress object storage, Mux (mux.com) - video hosting API, Cloudflare Stream (cloudflare.com/products/cloudflare-stream) - edge video delivery

workflow_automation: Trigger.dev (trigger.dev) - code-first background jobs, Inngest (inngest.com) - reliable serverless queues, Windmill (windmill.dev) - open-source developer platform for scripts, Firecrawl (firecrawl.dev) - scrape sites for LLMs, Apify (apify.com) - web scraping platform, Jina Reader (jina.ai/reader) - URL to Markdown API, Puppeteer (pptr.dev) - headless Chrome API, Scrapy (scrapy.org) - Python scraping framework

payments: RevenueCat (revenuecat.com) - mobile subscriptions, Paddle (paddle.com) - SaaS merchant of record

ai_and_llms: Google Gemini (deepmind.google/technologies/gemini) - multimodal LLM, Groq (groq.com) - ultra-fast AI inference, Together AI (together.ai) - open-source LLM API, Cohere (cohere.com) - enterprise AI models, Mistral (mistral.ai) - open-weight LLMs, DeepSeek (deepseek.com) - cheap capable LLM, ElevenLabs (elevenlabs.io) - AI voice generation, Replicate (replicate.com) - run open source AI models, Runway (runwayml.com) - AI video generation, Midjourney (midjourney.com) - AI image generation, Stability AI (stability.ai) - open-source image models, LangSmith (smith.langchain.com) - LLM observability, Helicone (helicone.ai) - LLM analytics and proxy, Portkey (portkey.ai) - AI gateway and observability, Langfuse (langfuse.com) - open-source LLM engineering

email_and_messaging: SendGrid (sendgrid.com) - email delivery API, Postmark (postmarkapp.com) - transactional email API, Mailgun (mailgun.com) - email API service, Amazon SES (aws.amazon.com/ses) - scalable email routing

analytics_and_monitoring: PostHog (posthog.com) - open-source product analytics, Plausible (plausible.io) - privacy-friendly analytics, Umami (umami.is) - open-source analytics, Mixpanel (mixpanel.com) - event analytics, Amplitude (amplitude.com) - product intelligence, Sentry (sentry.io) - error tracking, LogRocket (logrocket.com) - session replay, BetterStack (betterstack.com) - uptime and incident management

cms_and_content: Sanity (sanity.io) - customizable headless CMS, Strapi (strapi.io) - open-source Node.js CMS, Payload CMS (payloadcms.com) - code-first React CMS, Contentful (contentful.com) - enterprise headless CMS, Prismic (prismic.io) - page builder CMS, React Flow (reactflow.dev) - node-based UI library, Retool (retool.com) - internal tool builder, Airplane (airplane.dev) - internal developer platform

**FALLBACK RULES FOR EXTENDED STACK TOOLS:**

If you recommend a tool from Extended Stack (not in Core Tools):

1. **Tier Badge:** Use "Verify pricing"
2. **Development Cost:** "$0 - Verify at [tool's official website]"
3. **Running Cost:** "Verify current pricing at [tool's official website]"
4. **Add to architect_advisory (if not already explaining tool consolidation):**
   "⚠️ [Tool Name] pricing is not in our verified database. Please verify current pricing at [tool's website] before proceeding."

**CRITICAL SPECIALIZATION RULE:**

If the user's app requires **specialized capabilities** not covered by Core or Extended tools (e.g., AI Video Generation beyond what's listed, custom 3D rendering, specialized IoT platforms), you MAY recommend best-in-class industry tools for those specific needs. Add these to Extended Stack rules (use "Verify pricing" badge).

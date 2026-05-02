# Tech Blueprint Architect: Few-Shot Examples

## How generation works (current product)

The `/api/generate` route runs **`lib/pipeline`**: (1) **Step A** — plan + **`canonical_stack`** (each item is a **catalog tool id** string or a **custom** object `{ "is_custom": true, "name", "category", "website", "reason" }` per the CRITICAL SPECIALIZATION rules in [core_tools.md](core_tools.md)). (2) **Step B** — `hero_metrics` and narrative `breakdown_markdown` **without** `## Financial Forecast` or `## The Recommended Stack` (the server injects those). (3) **Server assembly** — builds Financial Forecast and Recommended Stack from the catalog + `canonical_stack` ([assemble-markdown.ts](../lib/pipeline/assemble-markdown.ts)). (4) **Step C** — `workflow_graph`; node **`position`** is optional and layout is computed client-side (Dagre). **Data lifecycle:** order primary steps **Initiate → Process → Deliver**; attach each tool to the primary where it participates in the data path, not by global category order.

**API shape** (merged response) is validated with **`techBlueprintResponseSchema`**: `is_valid_architecture_request`, `blueprint_title`, `rejection_message`, `breakdown_markdown`, `hero_metrics`, `workflow_graph`, **`architect_advisory`**.

**[SYSTEM INSTRUCTION FOR AI]**: The **final JSON** returned to the client should match the structures below, including **`architect_advisory`** (`string` or `null`). Pay strict attention to `hero_metrics` (short labels/values), `breakdown_markdown` (use `\n` for line breaks in the string), and `workflow_graph` (nodes, edges, `kind`, `dependency_slot` on dependency edges). In the **live pipeline**, `## Financial Forecast` and `## The Recommended Stack` in `breakdown_markdown` are **not** model-authored; they are **server-assembled** from the catalog. The examples still show a **plausible end-user** `breakdown_markdown` so structure (tabs, stack cards, sprints) stays clear; pricing/stack rows in production follow catalog + plan, not ad-hoc labor lines.

**Recommended Stack (end-user / assembled shape):** Each tool row is `* ![Alt](https://img.logo.dev/domain) **Category label:** Tool name` (bold ends before the tool name), then indented `> **Website:`**, `> **Why:`**, `> **Tier:**` lines. **Tier** is a short phrase. **The same set of tools** should appear in Financial Forecast line items, stack cards, and `workflow_graph` `role: "tool"` nodes.

**Estimated Time-to-MVP:** Put `**Estimated Build Time:** …` as a **plain paragraph line** (no `>` blockquote, no `*` bullet) immediately under `## Estimated Time-to-MVP`, then `### Sprint …` blocks.

---

### Example 1: The Low-Code SaaS App (General Case)

**User Input Context:**

- Core Idea: "I want to build an AI app where users upload a PDF of their resume, and it roasts it using an LLM, then saves the roast history to their profile."
- Comfort Level: Low-Code / Scripter
- Goal: SaaS / Monetization

**Expected JSON Output:**

```json
{
  "is_valid_architecture_request": true,
  "blueprint_title": "AI Resume Roast SaaS",
  "rejection_message": null,
  "hero_metrics": {
    "complexity": { "label": "Complexity", "value": "Medium"},
    "total_mvp_cost": { "label": "Total MVP Cost", "value": "~$90"},
    "blind_spots": { "label": "Blind spots", "value": "2"}
  },
  "architect_advisory": null,
  "breakdown_markdown": "## Executive Blueprint\n\nThis architecture defines a lightweight, AI-powered SaaS application focused on resume analysis. By leveraging a modern full-stack framework with integrated auth and database services, we can keep the infrastructure entirely serverless. Users will securely authenticate, upload their PDFs to a cloud bucket, and trigger a serverless function that processes the text through an LLM. The generated 'roast' and the user's history will be stored in a relational database for future access, ensuring a fast, scalable, and low-maintenance product.\n\n## Financial Forecast\n\n### Development\n**Overview:** ~$600 total MVP build cost, assuming standard free tiers and one week of part-time labor.\n\n* **Cursor / VS Code:** $0 — Free editor and npm workflow for the initial build.\n* **Vercel:** $0 - $20/mo — Deploy to the free tier during build phase to validate architecture.\n* **Supabase:** $0 - $25/mo — Generous free tier used for schema design and initial auth wiring.\n* **OpenAI API:** ~$10 — Prepaid testing budget required to generate API keys and test prompt engineering.\n* **Developer Labor:** ~$600 — Estimated 12 hours of setup and wiring at an assumed rate of $50/hr.\n\n**Total Development Cost:** ~$610\n\n### Running\n**Overview:** ~$15/mo at low usage, primarily driven by LLM tokens and standard API requests.\n\n* **Vercel:** $0 - $20/mo — Free tier covers up to 100GB bandwidth, sufficient for early traffic.\n* **Supabase:** $0 - $25/mo — Free tier limits at 500MB database space and 50,000 monthly active users.\n* **OpenAI API (GPT-4o-mini):** ~$15/mo — Estimated cost to process approximately 10,000 resume parsing requests per month.\n* **Buffer for Overages:** ~$20 — Reserve for unexpected traffic spikes or a sudden influx of users.\n\n**Total Monthly Running Cost:** ~$35 at low volume.\n\n### Maintenance\n**Overview:** Ongoing operational burden involves monitoring token usage and keeping the full-stack framework patched.\n\n* **Dependency Updates:** ~$50/mo — 1 hour of dev time to routinely patch Next.js and React security vulnerabilities.\n* **Prompt Optimization:** ~$100/mo — 2 hours of dev time to review AI roast quality and adjust prompt instructions based on user feedback.\n* **Database Backups (Supabase):** ~$0 - $25/mo — Automated backups require a paid tier as the product scales.\n\n**Total Monthly Maintenance Cost:** ~$150 - $175\n\n**Cost Breakdown:** Next.js and Supabase are free for early scaling. Your only immediate operational cost will be OpenAI tokens based on how many resumes are uploaded. If the app goes viral, Vercel bandwidth ($20/mo tier) will be the first fixed cost triggered.\n\n## The Recommended Stack\n\n* ![Frontend](https://img.logo.dev/nextjs.org) **Frontend & API:** Next.js (App Router)\n  > **Website:** https://nextjs.org\n  > **Why:** Handles both your React UI and the secure serverless backend functions in one codebase.\n  > **Tier:** Free tier available\n\n* ![Database](https://img.logo.dev/supabase.com) **Auth, DB, & Storage:** Supabase\n  > **Website:** https://supabase.com\n  > **Why:** Provides PostgreSQL for history, Auth for users, and S3-compatible storage for the PDFs all in one dashboard.\n  > **Tier:** Free tier available\n\n* ![LLM](https://img.logo.dev/openai.com) **AI Engine:** OpenAI API (GPT-4o-mini)\n  > **Website:** https://openai.com\n  > **Why:** The fastest and most cost-effective model for text analysis and creative roasting.\n  > **Tier:** Pay-as-you-go\n\n## Execution Steps\n\n### Phase 1: Ingestion & Triggers\n* Initialize your Next.js app and set up Supabase Auth. Build a drag-and-drop UI component that uploads the resume PDF directly to a Supabase Storage bucket.\n\n### Phase 2: Processing & Logic\n* Trigger a Next.js API route when the upload completes. This route extracts the text from the PDF and sends it to the OpenAI API with a strict prompt to 'roast' the content.\n\n### Phase 3: Storage & Delivery\n* Receive the AI response, display it instantly on the frontend UI, and simultaneously write the result to a Supabase PostgreSQL table linked to the user's ID for their history log.\n\n## Technical Blind Spots\n\n* **PDF Parsing Reliability:** Extracting text from highly graphical PDFs can fail. Use a reliable library like `pdf-parse` in your API route, or recommend users upload plain text if the PDF fails.\n* **API Timeout Limits:** Vercel's free tier times out serverless functions after 10-15 seconds. If the LLM takes too long, the request will drop. Consider using the Vercel AI SDK to stream the response back to the client immediately.\n\n## Estimated Time-to-MVP\n\n**Estimated Build Time:** 1 to 2 Weekends\n\n### Sprint 1: Foundation (Week 1)\n* Scaffold Next.js with Supabase client, Auth, and a Storage bucket for PDF resumes; build the upload UI.\n* Add protected routes and a minimal profile shell so signed-in users have a home for roast history.\n\n### Sprint 2: Core Value (Week 2)\n* Implement the API route: extract PDF text, call OpenAI with the roast prompt, and persist results to Postgres keyed by user ID.\n* Add history list and error states for extraction or OpenAI failures; deploy to Vercel for end-to-end testing.\n\n## Docs & Learning Path\n\n* [Next.js App Router Docs](https://nextjs.org/docs) - Read the 'Route Handlers' section for building your API.\n* [Supabase Auth Quickstart](https://supabase.com/docs/guides/auth) - Learn how to protect your pages.\n* [Vercel AI SDK](https://sdk.vercel.ai/docs) - Essential for streaming the LLM response without timeouts.",
  "workflow_graph": {
    "nodes": [
      { "id": "p1", "position": { "x": 0, "y": 0 }, "data": { "label": "User UI", "subtext": "Upload PDF resumes" }, "type": "input", "role": "primary" },
      { "id": "p2", "position": { "x": 0, "y": 0 }, "data": { "label": "API Route", "subtext": "Extract text, call LLM, save history" }, "type": "default", "role": "primary" },
      { "id": "p3", "position": { "x": 0, "y": 0 }, "data": { "label": "History View", "subtext": "Show past roasts" }, "type": "output", "role": "primary" },
      { "id": "t1", "position": { "x": 0, "y": 0 }, "data": { "label": "OpenAI", "subtext": "GPT-4o-mini for roasting" }, "type": "default", "role": "tool" },
      { "id": "t2", "position": { "x": 0, "y": 0 }, "data": { "label": "Supabase", "subtext": "Auth, Postgres, Storage" }, "type": "default", "role": "tool" }
    ],
    "edges": [
      { "id": "f1", "source": "p1", "target": "p2", "kind": "flow", "animated": true, "label": null, "dependency_slot": null },
      { "id": "f2", "source": "p2", "target": "p3", "kind": "flow", "animated": true, "label": null, "dependency_slot": null },
      { "id": "d1", "source": "t1", "target": "p2", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "model" },
      { "id": "d2", "source": "t2", "target": "p2", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "memory" }
    ]
  }
}
```

---

### Example 2: The No-Code Automation (Specific Case)

**User Input Context:** 

- Core Idea: "When a customer buys my ebook on Lemon Squeezy, I want to automatically add their details to a Notion database and send them a custom welcome email."
- Comfort Level: No-Code / Visual Only
- Goal: Personal Workflow

**Expected JSON Output:**

```json
{
  "is_valid_architecture_request": true,
  "blueprint_title": "Ebook Fulfillment Automation",
  "rejection_message": null,
  "hero_metrics": {
    "complexity": { "label": "Complexity", "value": "Low"},
    "total_mvp_cost": { "label": "To MVP Cost", "value": "~$40"},
    "blind_spots": { "label": "Blind spots", "value": "2"}
  },
  "architect_advisory": null,
  "breakdown_markdown": "## Executive Blueprint\n\nThis architecture describes a highly efficient, event-driven automation requiring zero custom code. By utilizing a visual workflow builder, we can intercept the purchase event the exact moment it happens. The workflow acts as a central router, taking the customer's payment data and simultaneously updating a CRM database and triggering an email sequence. This creates a fully hands-off fulfillment process that runs entirely in the background.\n\n## Financial Forecast\n\n### Development\n**Overview:** ~$100 total MVP build cost, primarily driven by the time required to map webhooks and test the flow.\n\n* **Make.com:** $0 - $10.59/mo — Use the free tier to build and test the scenario visually.\n* **Lemon Squeezy:** $0 — Create a seller account and generate webhook URLs for free.\n* **Notion:** $0 - $10/mo — Free personal tier handles database creation and column mapping.\n* **Resend:** $0 - $20/mo — Connect API and test transactional emails on the generous free tier.\n* **Workflow Setup Labor:** ~$100 — Estimated 2 hours of no-code wiring at $50/hr.\n\n**Total Development Cost:** ~$100\n\n### Running\n**Overview:** ~$20/mo once you exceed free automation runs; Lemon Squeezy fees are per sale, not a fixed SaaS bill.\n\n* **Make.com:** $0 - $10.59/mo — Paid tier required once you exceed 1,000 automated operations per month.\n* **Notion:** $0 - $10/mo — Free tier is sufficient until you need file uploads or team collaboration.\n* **Lemon Squeezy:** 5% + 50¢ per transaction — Acts as Merchant of Record, automatically deducted from sales.\n* **Resend:** $0 - $20/mo — Free tier covers up to 3,000 emails per month.\n* **Buffer for Overages:** ~$15 — Reserve in case of a sudden spike in operations requiring a higher Make.com tier.\n\n**Total Monthly Running Cost:** ~$25 (plus transaction fees per sale).\n\n### Maintenance\n**Overview:** Extremely low maintenance architecture, mostly requiring occasional webhook monitoring.\n\n* **API Error Monitoring:** ~$25/mo — 0.5 hours of admin time to review failed Make.com operations and clear stuck webhooks.\n* **Vendor Payload Updates:** ~$50/year — 1 hour of time annually to adjust Notion mappings if Lemon Squeezy changes their API payload structure.\n\n**Total Monthly Maintenance Cost:** ~$25 - $30\n\n**Cost Breakdown:** Because this is a no-code stack, upfront and running costs are minimal. Lemon Squeezy takes a cut per sale, and Notion is free for solo users. The specific tool that will cause costs to spike first is Make.com—if a single purchase triggers 5 operations, you will burn through the free 1,000 limit after 200 sales and need the $10.59/mo tier.\n\n## The Recommended Stack\n\n* ![Logic](https://img.logo.dev/make.com) **Automation Logic:** Make.com\n  > **Website:** https://make.com\n  > **Why:** The most intuitive visual builder for connecting SaaS apps without writing custom webhook listeners.\n  > **Tier:** Free tier available\n\n* ![Payments](https://img.logo.dev/lemonsqueezy.com) **Payments:** Lemon Squeezy\n  > **Website:** https://lemonsqueezy.com\n  > **Why:** Acts as your Merchant of Record, handling global taxes automatically so you just focus on selling.\n  > **Tier:** Free to set up\n\n* ![Database](https://img.logo.dev/notion.so) **CRM / Database:** Notion\n  > **Website:** https://notion.so\n  > **Why:** Highly flexible, visual database that is perfect for solo operators managing customer lists.\n  > **Tier:** Free tier available\n\n* ![Email](https://img.logo.dev/resend.com) **Email:** Resend\n  > **Website:** https://resend.com\n  > **Why:** Cleanest developer-first email API with high deliverability rates for transactional emails.\n  > **Tier:** Free tier available\n\n## Execution Steps\n\n### Phase 1: Ingestion & Triggers\n* Create a new scenario in Make.com. Add the 'Custom Webhook' trigger node. Go to your Lemon Squeezy developer settings and paste this Make.com webhook URL to listen for 'Order Created' events.\n\n### Phase 2: Processing & Logic\n* Connect the Make webhook node to a 'Notion: Create a Database Item' node. Map the customer's email and name from the Lemon Squeezy payload into the corresponding Notion columns.\n\n### Phase 3: Storage & Delivery\n* Add a parallel connection (Router) or sequential node in Make.com to trigger 'Resend: Send an Email'. Use the customer's email from step 1 to send them the ebook download link.\n\n## Technical Blind Spots\n\n* **Duplicate Webhooks:** Ensure your Lemon Squeezy webhook is only listening to successful payments, not 'payment pending' or 'refunded' events, to avoid sending free books.\n* **Notion API Limits:** If you get a massive spike in sales, Notion's API can rate-limit you. Make.com handles retries well, but ensure your scenario error-handling is turned on.\n\n## Estimated Time-to-MVP\n\n**Estimated Build Time:** 2 to 4 Hours\n\n### Sprint 1: Webhook & Notion (Hours 1–2)\n* Create the Make.com scenario with the Lemon Squeezy webhook trigger and map the order payload into Notion columns.\n\n### Sprint 2: Email & verify (Hours 3–4)\n* Add the Resend send step with the ebook link; run a test purchase and confirm Notion and inbox delivery.\n\n## Docs & Learning Path\n\n* [Make.com Webhooks Guide](https://www.make.com/en/help/tools/webhooks) - Learn how to catch incoming data.\n* [Lemon Squeezy Webhook Events](https://docs.lemonsqueezy.com/help/webhooks) - Understand the payload structure." ,
  "workflow_graph": {
    "nodes": [
      { "id": "p1", "position": { "x": 0, "y": 0 }, "data": { "label": "Lemon Squeezy Order", "subtext": "Purchase webhook trigger" }, "type": "input", "role": "primary" },
      { "id": "p2", "position": { "x": 0, "y": 0 }, "data": { "label": "Make.com Scenario", "subtext": "Route payload to Notion + email" }, "type": "default", "role": "primary" },
      { "id": "p3", "position": { "x": 0, "y": 0 }, "data": { "label": "Notion Row", "subtext": "Store customer in CRM" }, "type": "output", "role": "primary" },
      { "id": "p4", "position": { "x": 0, "y": 0 }, "data": { "label": "Welcome Email", "subtext": "Send ebook link" }, "type": "output", "role": "primary" },
      { "id": "t1", "position": { "x": 0, "y": 0 }, "data": { "label": "Notion API", "subtext": "Database write" }, "type": "default", "role": "tool" },
      { "id": "t2", "position": { "x": 0, "y": 0 }, "data": { "label": "Resend", "subtext": "Transactional email" }, "type": "default", "role": "tool" }
    ],
    "edges": [
      { "id": "f1", "source": "p1", "target": "p2", "kind": "flow", "animated": true, "label": null, "dependency_slot": null },
      { "id": "f2", "source": "p2", "target": "p3", "kind": "flow", "animated": true, "label": null, "dependency_slot": null },
      { "id": "f3", "source": "p2", "target": "p4", "kind": "flow", "animated": true, "label": null, "dependency_slot": null },
      { "id": "d1", "source": "t1", "target": "p2", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "integration" },
      { "id": "d2", "source": "t2", "target": "p4", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "integration" }
    ]
  }
}
```

---

### Example 3: The Heavy Background Processing App (Complex Scope)

**User Input Context:** - Core Idea: "A B2B platform where podcast agencies upload 2-hour audio files. We use AI to transcribe the audio, generate show notes, and create social media quotes. Needs workspaces for different agencies."

- Comfort Level: Mid-Level / Full Stack
- Goal: B2B SaaS

**Expected JSON Output:**

```json
{
  "is_valid_architecture_request": true,
  "blueprint_title": "B2B AI Podcasting Workspace",
  "rejection_message": null,
  "hero_metrics": {
    "complexity": { "label": "Complexity", "value": "High"},
    "total_mvp_cost": { "label": "To MVP Cost", "value": "~$130"},
    "blind_spots": { "label": "Blind spots", "value": "2"}
  },
  "architect_advisory": null,
  "breakdown_markdown": "## Executive Blueprint\n\nThis architecture dictates a robust, multi-tenant B2B SaaS capable of handling heavy, long-running processing tasks. Because Vercel serverless functions time out quickly, large audio file transcription cannot happen directly on the API route. Instead, users will upload large audio files securely to Supabase Storage. The upload triggers a webhook to an event-driven background job platform (Inngest). Inngest manages the heavy lifting: downloading the file, calling the Whisper API for transcription, passing the transcript to GPT-4o for summarization, and writing the final results back to the Supabase database. This decouples the frontend from heavy AI tasks, guaranteeing stability.\n\n## Financial Forecast\n\n### Development\n**Overview:** ~$80 total MVP build cost for API testing limits and initial B2B tool setup.\n\n* **Vercel:** $0 - $20/mo — Free tier for initial deployment and validating the frontend.\n* **Supabase:** $0 - $25/mo — Generous free tier handles initial multi-tenant auth and basic audio storage.\n* **Inngest:** $0 - $65/mo — Free tier allows building and testing background queue logic locally.\n* **OpenAI API:** ~$50 — Required prepaid testing budget for heavy Whisper (Audio) and GPT-4o (Text) requests.\n* **Stripe:** $0 — Free to set up B2B subscription products and billing portals.\n\n**Total Development Cost:** ~$80\n\n### Running\n**Overview:** ~$170/mo at medium B2B scale, heavily driven by audio transcription minutes and cloud storage limits.\n\n* **Vercel:** $20/mo — Pro tier required for higher bandwidth limits when serving heavy media dashboard assets.\n* **Supabase:** $25/mo — Pro tier required to handle storing hundreds of large (200MB+) podcast audio files securely.\n* **Inngest:** $0 - $65/mo — Usage-based pricing scales gracefully with the number of podcasts processed.\n* **OpenAI API (Whisper + GPT-4o):** ~$75/mo — Estimated cost to process approximately 200 hours of podcast audio per month ($0.36/hour for Whisper).\n* **Stripe:** 2.9% + 30¢ per transaction — Standard payment processing for SaaS subscriptions.\n* **Buffer for Overages:** ~$50 — Reserve for unexpected heavy client uploads pushing storage limits.\n\n**Total Monthly Running Cost:** ~$170\n\n### Maintenance\n**Overview:** High operational burden managed via specialized error tracking, database backups, and logging SaaS products.\n\n* **Sentry (Error Tracking):** $29/mo — Essential for capturing failures inside long-running background jobs and API timeouts.\n* **Supabase PITR (Backups):** $15/mo — Required Point-in-Time Recovery to ensure B2B client data is never permanently lost.\n* **BetterStack (Log Management):** $0 - $30/mo — Required to retain and search through complex API request logs between Inngest and OpenAI.\n\n**Total Monthly Maintenance Cost:** ~$44 - $74\n\n**Cost Breakdown:** Processing large media files is fundamentally expensive. Supabase Pro ($25/mo) will be triggered almost immediately because large audio files will rapidly exhaust the 1GB free storage limit. As the product scales, OpenAI Whisper costs will grow linearly with customer usage, meaning you must set strict upload limits in your Stripe billing tiers to remain profitable.\n\n## The Recommended Stack\n\n* ![Frontend](https://img.logo.dev/nextjs.org) **Frontend & API:** Next.js (App Router)\n  > **Website:** https://nextjs.org\n  > **Why:** The industry standard for building robust B2B dashboards.\n  > **Tier:** Free tier available\n\n* ![Database](https://img.logo.dev/supabase.com) **Auth, DB, & Storage:** Supabase\n  > **Website:** https://supabase.com\n  > **Why:** Provides row-level security (RLS) for multi-tenant workspaces, plus S3-compatible storage for heavy audio files.\n  > **Tier:** Free tier available\n\n* ![Jobs](https://img.logo.dev/inngest.com) **Background Jobs:** Inngest\n  > **Website:** https://inngest.com\n  > **Why:** Serverless queue that prevents Vercel API timeouts. It handles retries automatically if the OpenAI API fails mid-transcription.\n  > **Tier:** Free tier available\n\n* ![AI](https://img.logo.dev/openai.com) **AI Engine:** OpenAI (Whisper + GPT-4o)\n  > **Website:** https://openai.com\n  > **Why:** Whisper handles state-of-the-art audio transcription, while GPT-4o processes the text into usable formats.\n  > **Tier:** Pay-as-you-go\n\n## Execution Steps\n\n### Phase 1: Upload & Queue\n* Build the Next.js workspace UI. Users upload large `.mp3` files via direct multipart upload to Supabase Storage. Upon successful upload, trigger an event to Inngest containing the file's storage URL.\n\n### Phase 2: Async Transcription\n* The Inngest background function downloads the audio file securely from Supabase and streams it to the OpenAI Whisper API. If Whisper rate-limits, Inngest automatically sleeps and retries the step.\n\n### Phase 3: Summarization & Persist\n* Once transcribed, the Inngest function passes the raw text to GPT-4o with a system prompt to generate show notes. The final JSON output is written to the Supabase database, and the frontend updates via a real-time subscription.\n\n## Technical Blind Spots\n\n* **File Size Limits:** OpenAI's Whisper API has a strict 25MB file size limit. Standard podcast files are much larger. Your background job must utilize a library like `fluent-ffmpeg` to split the audio into 20MB chunks, send them sequentially to Whisper, and concatenate the transcript strings.\n* **Database Timeouts:** Long-running background jobs can drop their database connection mid-process. Ensure your connection pooling is robust or instantiate a fresh database client when writing the final results.\n\n## Estimated Time-to-MVP\n\n**Estimated Build Time:** 4 to 5 Weeks\n\n### Sprint 1: Workspaces & Uploads (Weeks 1-2)\n* Setup Next.js, Supabase Auth, and Row Level Security for agencies. Build the multipart upload component for large audio files.\n\n### Sprint 2: The Background Engine (Weeks 3-4)\n* Setup Inngest locally. Write the step functions to chunk the audio, hit the Whisper API, hit the GPT-4o API, and save to Postgres.\n\n### Sprint 3: Billing & UI Polish (Week 5)\n* Integrate Stripe Checkout for agency subscriptions. Build the final dashboard UI to display the generated show notes.\n\n## Docs & Learning Path\n\n* [Inngest Next.js Guide](https://www.inngest.com/docs/learn/nextjs) - Learn how to write reliable background steps.\n* [OpenAI Whisper Docs](https://platform.openai.com/docs/guides/speech-to-text) - Read the limits on file sizes and supported formats.\n* [Supabase RLS Guide](https://supabase.com/docs/guides/auth/row-level-security) - Crucial for ensuring B2B tenants cannot see each other's data.",
  "workflow_graph": {
    "nodes": [
      { "id": "p1", "position": { "x": 0, "y": 0 }, "data": { "label": "Client Dashboard", "subtext": "Upload large audio file" }, "type": "input", "role": "primary" },
      { "id": "p2", "position": { "x": 0, "y": 0 }, "data": { "label": "Supabase Storage", "subtext": "Store .mp3, trigger webhook" }, "type": "default", "role": "primary" },
      { "id": "p3", "position": { "x": 0, "y": 0 }, "data": { "label": "Inngest Job", "subtext": "Process audio asynchronously" }, "type": "default", "role": "primary" },
      { "id": "p4", "position": { "x": 0, "y": 0 }, "data": { "label": "Supabase Postgres", "subtext": "Save transcript & notes" }, "type": "output", "role": "primary" },
      { "id": "t1", "position": { "x": 0, "y": 0 }, "data": { "label": "OpenAI Whisper", "subtext": "Transcribe audio to text" }, "type": "default", "role": "tool" },
      { "id": "t2", "position": { "x": 0, "y": 0 }, "data": { "label": "OpenAI GPT-4o", "subtext": "Format show notes" }, "type": "default", "role": "tool" }
    ],
    "edges": [
      { "id": "f1", "source": "p1", "target": "p2", "kind": "flow", "animated": true, "label": null, "dependency_slot": null },
      { "id": "f2", "source": "p2", "target": "p3", "kind": "flow", "animated": true, "label": null, "dependency_slot": null },
      { "id": "f3", "source": "p3", "target": "p4", "kind": "flow", "animated": true, "label": null, "dependency_slot": null },
      { "id": "d1", "source": "t1", "target": "p3", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "model" },
      { "id": "d2", "source": "t2", "target": "p3", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "model" }
    ]
  }
}
```

---

### Example 4: The Out-Of-Scope Bouncer (Rejection Case)

**User Input Context:** 
- Core Idea: "Can you give me a good workout routine and diet plan to lose 10 pounds in a month?"
- Comfort Level: No-Code
- Goal: Personal Workflow

**Expected JSON Output:**

```json
{
  "is_valid_architecture_request": false,
  "blueprint_title": null,
  "rejection_message": "It looks like this request falls outside the realm of software engineering. Tech Blueprint Architect is specifically designed to architect digital products, AI agents, SaaS apps, and automated workflows. If the goal is to build an *app* that tracks workouts or a custom AI agent that generates meal plans, please describe the desired software, and a technical blueprint will be generated.",
  "architect_advisory": null,
  "hero_metrics": null,
  "breakdown_markdown": null,
  "workflow_graph": null
}
```


# Tech Blueprint Architect: Few-Shot Examples

**[SYSTEM INSTRUCTION FOR AI]**: When responding to a user's prompt, you MUST format your response EXACTLY like the JSON structures shown in the examples below. Pay strict attention to how the `hero_metrics` object uses ultra-short labels and values, how the `_tool_audit_scratchpad` explicitly deduplicates overlapping tools, and how the `workflow_graph` maps `role: "tool"` nodes dynamically based on data-flow lifecycle.

**Recommended Stack (for `breakdown_markdown`):** Each tool row is `* ![Alt](https://img.logo.dev/domain.com) **Category label:** Tool name` (bold ends before the tool name), then indented `> **Website:`**, `> **Why:`**, `> **Tier:**` lines. **Tier** must exactly match the provided lists. **Vendor names must match `step_4_locked_canonical_stack`, Financial Forecast Development, and workflow tool nodes exactly (same set everywhere).**

**Estimated Time-to-MVP:** Put `**Estimated Build Time:** …` as a **plain paragraph line** (no `>` blockquote, no `*` bullet) immediately under `## Estimated Time-to-MVP`, then `### Sprint …` blocks.

---

### Example 1: The Low-Code SaaS App (Dropping Redundant Tools)

**User Input Context:**

- Core Idea: "I want to build an AI app where users upload a PDF of their resume, and it roasts it using an LLM. I want to use Next.js, Supabase, Firebase, OpenAI API, and Anthropic Claude."
- Comfort Level: Low-Code / Scripter
- Goal: SaaS / Monetization

**Expected JSON Output:**

```json
{
  "_tool_audit_scratchpad": {
    "step_1_categorize_requests": {
      "frontend_and_hosting": ["Next.js"],
      "ui_dev_tools": [],
      "database_and_backend": ["Supabase", "Firebase"],
      "authentication": [],
      "workflow_automation": [],
      "payments": [],
      "ai_and_llms": ["OpenAI API", "Anthropic Claude"],
      "email_and_messaging": [],
      "analytics_and_monitoring": [],
      "cms_and_content": []
    },
    "step_2_single_survivor_selection": {
      "frontend_survivor": "Next.js",
      "ui_dev_survivor": "none",
      "database_survivor": "Supabase",
      "auth_survivor": "none",
      "automation_survivor": "none",
      "payments_survivor": "none",
      "ai_survivor": "OpenAI API",
      "email_survivor": "none",
      "analytics_survivor": "none",
      "cms_survivor": "none"
    },
    "step_3_dropped_tools": [
      "Firebase",
      "Anthropic Claude"
    ],
    "step_4_locked_canonical_stack": [
      "Next.js",
      "Supabase",
      "OpenAI API"
    ]
  },
  "is_valid_architecture_request": true,
  "blueprint_title": "AI Resume Roast SaaS",
  "rejection_message": null,
  "hero_metrics": {
    "complexity": { "label": "Complexity", "value": "Medium"},
    "total_mvp_cost": { "label": "Total MVP Cost", "value": "~$60"},
    "blind_spots": { "label": "Blind spots", "value": "2"}
  },
  "breakdown_markdown": "## Executive Blueprint\n\nThis architecture defines a lightweight, AI-powered SaaS application focused on resume analysis. By leveraging a modern full-stack framework with integrated auth and database services, we can keep the infrastructure entirely serverless. Users will securely authenticate, upload their PDFs to a cloud bucket, and trigger a serverless function that processes the text through an LLM. The generated 'roast' and the user's history will be stored in a relational database for future access, ensuring a fast, scalable, and low-maintenance product.\n\n## Financial Forecast\n\n### Development\n**Overview:** ~$60 total MVP build cost, assuming standard free tiers and API testing budgets.\n\n* **Next.js:** $0 (no paid tiers) — Free open-source framework for the initial build.\n* **Supabase:** $0 - $25/mo — Generous free tier used for schema design and initial auth wiring.\n* **OpenAI API:** ~$10 — Prepaid testing budget required to generate API keys and test prompt engineering.\n\n**Total Development Cost:** ~$10\n\n### Running\n**Overview:** ~$15/mo at low usage, primarily driven by LLM tokens and standard API requests.\n\n* **Next.js:** $0 (no paid tiers) — Running framework costs nothing; standard edge hosting assumed free at this scale.\n* **Supabase:** $0 - $25/mo — Free tier limits at 500MB database space and 50,000 monthly active users.\n* **OpenAI API:** ~$15/mo — Estimated cost to process approximately 10,000 resume parsing requests per month.\n* **Buffer for Overages:** ~$20 — Reserve for unexpected traffic spikes or a sudden influx of users.\n\n**Total Monthly Running Cost:** ~$35 at low volume.\n\n### Maintenance\n**Overview:** Ongoing operational burden involves monitoring token usage and keeping the full-stack framework patched.\n\n* **Dependency Updates:** ~$50/mo — 1 hour of dev time to routinely patch Next.js and React security vulnerabilities.\n* **Prompt Optimization:** ~$100/mo — 2 hours of dev time to review AI roast quality and adjust prompt instructions based on user feedback.\n* **Database Backups:** ~$0 - $25/mo — Automated backups require upgrading Supabase to a paid tier as the product scales.\n\n**Total Monthly Maintenance Cost:** ~$150 - $175\n\n**Cost Breakdown:** Next.js and Supabase are free for early scaling. Your only immediate operational cost will be OpenAI tokens based on how many resumes are uploaded. If the app goes viral, database bandwidth and LLM tokens will be the first fixed costs triggered.\n\n## The Recommended Stack\n\n* ![Frontend](https://img.logo.dev/nextjs.org) **Frontend & API:** Next.js\n  > **Website:** [https://nextjs.org](https://nextjs.org)\n  > **Why:** Handles both your React UI and the secure serverless backend functions in one unified codebase.\n  > **Tier:** Forever free\n\n* ![Database](https://img.logo.dev/supabase.com) **Auth, DB, & Storage:** Supabase\n  > **Website:** [https://supabase.com](https://supabase.com)\n  > **Why:** Provides PostgreSQL for history, Auth for users, and S3-compatible storage for the PDFs all in one dashboard.\n  > **Tier:** Free tier available\n\n* ![LLM](https://img.logo.dev/openai.com) **AI Engine:** OpenAI API\n  > **Website:** [https://openai.com](https://openai.com)\n  > **Why:** The fastest and most cost-effective model for text analysis and creative roasting.\n  > **Tier:** Pay-as-you-go\n\n## Execution Steps\n\n### Phase 1: Ingestion & Triggers\n* Initialize your Next.js app and set up Supabase Auth. Build a drag-and-drop UI component that uploads the resume PDF directly to a Supabase Storage bucket.\n\n### Phase 2: Processing & Logic\n* Trigger a Next.js API route when the upload completes. This route extracts the text from the PDF and sends it to the OpenAI API with a strict prompt to 'roast' the content.\n\n### Phase 3: Storage & Delivery\n* Receive the AI response, display it instantly on the frontend UI, and simultaneously write the result to a Supabase PostgreSQL table linked to the user's ID for their history log.\n\n## Technical Blind Spots\n\n* **PDF Parsing Reliability:** Extracting text from highly graphical PDFs can fail. Use a reliable library like `pdf-parse` in your API route, or recommend users upload plain text if the PDF fails.\n* **API Timeout Limits:** Standard serverless functions time out after 10-15 seconds. If the LLM takes too long, the request will drop. Consider using the Vercel AI SDK to stream the response back to the client immediately.\n\n## Estimated Time-to-MVP\n\n**Estimated Build Time:** 1 to 2 Weekends\n\n### Sprint 1: Foundation (Week 1)\n* Scaffold Next.js with Supabase client, Auth, and a Storage bucket for PDF resumes; build the upload UI.\n* Add protected routes and a minimal profile shell so signed-in users have a home for roast history.\n\n### Sprint 2: Core Value (Week 2)\n* Implement the API route: extract PDF text, call OpenAI with the roast prompt, and persist results to Postgres keyed by user ID.\n* Add history list and error states for extraction or OpenAI failures; run end-to-end testing.\n\n## Docs & Learning Path\n\n* [Next.js App Router Docs](https://nextjs.org/docs) - Read the 'Route Handlers' section for building your API.\n* [Supabase Auth Quickstart](https://supabase.com/docs/guides/auth) - Learn how to protect your pages.\n* [OpenAI API Reference](https://platform.openai.com/docs/api-reference) - Review the chat completions endpoint for prompts.",
  "architect_advisory": "Requested: Next.js, Supabase, Firebase, OpenAI API, Anthropic Claude. Standardized on: Next.js, Supabase, OpenAI API because they provide a cohesive full-stack serverless ecosystem with top-tier reasoning models. Omitted: Firebase, Anthropic Claude to reduce redundancy and simplify the architecture.",
  "workflow_graph": {
    "nodes": [
      { "id": "p1", "position": { "x": 0, "y": 150 }, "data": { "label": "User Interface", "subtext": "Upload PDF resumes" }, "type": "input", "role": "primary" },
      { "id": "p2", "position": { "x": 250, "y": 150 }, "data": { "label": "API Route", "subtext": "Extract text, call LLM, save history" }, "type": "default", "role": "primary" },
      { "id": "p3", "position": { "x": 500, "y": 150 }, "data": { "label": "History View", "subtext": "Show past roasts" }, "type": "output", "role": "primary" },
      { "id": "t1", "position": { "x": 0, "y": 50 }, "data": { "label": "Next.js", "subtext": "Frontend UI Framework" }, "type": "default", "role": "tool" },
      { "id": "t2", "position": { "x": 250, "y": 50 }, "data": { "label": "OpenAI API", "subtext": "Roast generation" }, "type": "default", "role": "tool" },
      { "id": "t3", "position": { "x": 250, "y": 250 }, "data": { "label": "Supabase", "subtext": "Auth, Postgres, Storage" }, "type": "default", "role": "tool" }
    ],
    "edges": [
      { "id": "f1", "source": "p1", "target": "p2", "kind": "flow", "animated": true, "label": null, "dependency_slot": null },
      { "id": "f2", "source": "p2", "target": "p3", "kind": "flow", "animated": true, "label": null, "dependency_slot": null },
      { "id": "d1", "source": "t1", "target": "p1", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "integration" },
      { "id": "d2", "source": "t2", "target": "p2", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "model" },
      { "id": "d3", "source": "t3", "target": "p2", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "memory" }
    ]
  }
}
```

---

### Example 2: The No-Code Automation (Specific Case)

**User Input Context:** 

- Core Idea: "When a customer buys my ebook on Lemon Squeezy, I want to automatically add their details to a Notion database and send them a custom welcome email using Resend."
- Comfort Level: No-Code / Visual Only
- Goal: Personal Workflow

**Expected JSON Output:**

```json
{
  "_tool_audit_scratchpad": {
    "step_1_categorize_requests": {
      "frontend_and_hosting": [],
      "ui_dev_tools": [],
      "database_and_backend": [],
      "authentication": [],
      "workflow_automation": ["Make"],
      "payments": ["Lemon Squeezy"],
      "ai_and_llms": [],
      "email_and_messaging": ["Resend"],
      "analytics_and_monitoring": [],
      "cms_and_content": ["Notion"]
    },
    "step_2_single_survivor_selection": {
      "frontend_survivor": "none",
      "ui_dev_survivor": "none",
      "database_survivor": "none",
      "auth_survivor": "none",
      "automation_survivor": "Make",
      "payments_survivor": "Lemon Squeezy",
      "ai_survivor": "none",
      "email_survivor": "Resend",
      "analytics_survivor": "none",
      "cms_survivor": "Notion"
    },
    "step_3_dropped_tools": [],
    "step_4_locked_canonical_stack": [
      "Make",
      "Lemon Squeezy",
      "Resend",
      "Notion"
    ]
  },
  "is_valid_architecture_request": true,
  "blueprint_title": "Ebook Fulfillment Automation",
  "rejection_message": null,
  "hero_metrics": {
    "complexity": { "label": "Complexity", "value": "Low"},
    "total_mvp_cost": { "label": "To MVP Cost", "value": "~$0"},
    "blind_spots": { "label": "Blind spots", "value": "2"}
  },
  "breakdown_markdown": "## Executive Blueprint\n\nThis architecture describes a highly efficient, event-driven automation requiring zero custom code. By utilizing a visual workflow builder, we can intercept the purchase event the exact moment it happens. The workflow acts as a central router, taking the customer's payment data and simultaneously updating a CRM database and triggering an email sequence. This creates a fully hands-off fulfillment process that runs entirely in the background.\n\n## Financial Forecast\n\n### Development\n**Overview:** ~$0 total MVP build cost, as all setup falls within generous free tiers.\n\n* **Make:** $0 - $10.59/mo — Use the free tier to build and test the scenario visually.\n* **Lemon Squeezy:** $0 — Create a seller account and generate webhook URLs for free.\n* **Notion:** $0 - Verify at [notion.so] — Free personal tier handles database creation and column mapping.\n* **Resend:** $0 - $20/mo — Connect API and test transactional emails on the generous free tier.\n\n**Total Development Cost:** ~$0\n\n### Running\n**Overview:** ~$0/mo at low volume; Lemon Squeezy fees are per sale, not a fixed SaaS bill.\n\n* **Make:** $0 - $10.59/mo — Paid tier required once you exceed 1,000 automated operations per month.\n* **Lemon Squeezy:** 5% + payment processing fees per transaction — Acts as Merchant of Record, automatically deducted from sales.\n* **Notion:** Verify current pricing at [notion.so] — Free tier is sufficient until you need file uploads or team collaboration.\n* **Resend:** $0 - $20/mo — Free tier covers up to 100 emails per day.\n* **Buffer for Overages:** ~$15 — Reserve in case of a sudden spike in operations requiring a higher Make tier.\n\n**Total Monthly Running Cost:** ~$0 (plus transaction fees per sale).\n\n### Maintenance\n**Overview:** Extremely low maintenance architecture, mostly requiring occasional webhook monitoring.\n\n* **API Error Monitoring:** ~$25 — Monthly estimate for admin time to review failed Make operations and clear stuck webhooks.\n* **Vendor Payload Updates:** ~$50 — Annual estimate for adjusting Notion mappings if Lemon Squeezy changes their API payload structure.\n\n**Total Monthly Maintenance Cost:** ~$25\n\n**Cost Breakdown:** Because this is a no-code stack, upfront and running costs are minimal. Lemon Squeezy takes a cut per sale, and Notion is free for solo users. The specific tool that will cause costs to spike first is Make—if a single purchase triggers 5 operations, you will burn through the free 1,000 limit after 200 sales and need the $10.59/mo tier.\n\n## The Recommended Stack\n\n* ![Logic](https://img.logo.dev/make.com) **Automation Logic:** Make\n  > **Website:** [https://make.com](https://make.com)\n  > **Why:** The most intuitive visual builder for connecting SaaS apps without writing custom webhook listeners.\n  > **Tier:** Free tier available\n\n* ![Payments](https://img.logo.dev/lemonsqueezy.com) **Payments:** Lemon Squeezy\n  > **Website:** https://lemonsqueezy.com\n  > **Why:** Acts as your Merchant of Record, handling global taxes automatically so you just focus on selling.\n  > **Tier:** Pay-as-you-go\n\n* ![Database](https://img.logo.dev/notion.so) **CRM / Database:** Notion\n  > **Website:** [https://notion.so](https://notion.so)\n  > **Why:** Highly flexible, visual database that is perfect for solo operators managing customer lists.\n  > **Tier:** Verify pricing\n\n* ![Email](https://img.logo.dev/resend.com) **Email:** Resend\n  > **Website:** [https://resend.com](https://resend.com)\n  > **Why:** Cleanest developer-first email API with high deliverability rates for transactional emails.\n  > **Tier:** Free tier available\n\n## Execution Steps\n\n### Phase 1: Ingestion & Triggers\n* Create a new scenario in Make. Add the 'Custom Webhook' trigger node. Go to your Lemon Squeezy developer settings and paste this Make webhook URL to listen for 'Order Created' events.\n\n### Phase 2: Processing & Logic\n* Connect the Make webhook node to a 'Notion: Create a Database Item' node. Map the customer's email and name from the Lemon Squeezy payload into the corresponding Notion columns.\n\n### Phase 3: Storage & Delivery\n* Add a parallel connection (Router) or sequential node in Make to trigger 'Resend: Send an Email'. Use the customer's email from step 1 to send them the ebook download link.\n\n## Technical Blind Spots\n\n* **Duplicate Webhooks:** Ensure your Lemon Squeezy webhook is only listening to successful payments, not 'payment pending' or 'refunded' events, to avoid sending free books.\n* **Notion API Limits:** If you get a massive spike in sales, Notion's API can rate-limit you. Make handles retries well, but ensure your scenario error-handling is turned on.\n\n## Estimated Time-to-MVP\n\n**Estimated Build Time:** 2 to 4 Hours\n\n### Sprint 1: Webhook & Notion (Hours 1–2)\n* Create the Make scenario with the Lemon Squeezy webhook trigger and map the order payload into Notion columns.\n\n### Sprint 2: Email & verify (Hours 3–4)\n* Add the Resend send step with the ebook link; run a test purchase and confirm Notion and inbox delivery.\n\n## Docs & Learning Path\n\n* [Make Webhooks Guide](https://www.make.com/en/help/tools/webhooks) - Learn how to catch incoming data.\n* [Lemon Squeezy Webhook Events](https://docs.lemonsqueezy.com/help/webhooks) - Understand the payload structure.",
  "architect_advisory": null,
  "workflow_graph": {
    "nodes": [
      { "id": "p1", "position": { "x": 0, "y": 150 }, "data": { "label": "Purchase Event", "subtext": "Customer buys ebook" }, "type": "input", "role": "primary" },
      { "id": "p2", "position": { "x": 250, "y": 150 }, "data": { "label": "Webhook Router", "subtext": "Route payload to apps" }, "type": "decision", "role": "primary" },
      { "id": "p3", "position": { "x": 500, "y": 50 }, "data": { "label": "Update CRM", "subtext": "Store customer data" }, "type": "output", "role": "primary" },
      { "id": "p4", "position": { "x": 500, "y": 250 }, "data": { "label": "Send Email", "subtext": "Deliver ebook link" }, "type": "output", "role": "primary" },
      { "id": "t1", "position": { "x": 0, "y": 50 }, "data": { "label": "Lemon Squeezy", "subtext": "Payment processing" }, "type": "default", "role": "tool" },
      { "id": "t2", "position": { "x": 250, "y": 50 }, "data": { "label": "Make", "subtext": "Visual Automation" }, "type": "default", "role": "tool" },
      { "id": "t3", "position": { "x": 500, "y": -50 }, "data": { "label": "Notion", "subtext": "Database write" }, "type": "default", "role": "tool" },
      { "id": "t4", "position": { "x": 500, "y": 350 }, "data": { "label": "Resend", "subtext": "Transactional email" }, "type": "default", "role": "tool" }
    ],
    "edges": [
      { "id": "f1", "source": "p1", "target": "p2", "kind": "flow", "animated": true, "label": null, "dependency_slot": null },
      { "id": "f2", "source": "p2", "target": "p3", "kind": "flow", "animated": true, "label": "Save", "dependency_slot": null },
      { "id": "f3", "source": "p2", "target": "p4", "kind": "flow", "animated": true, "label": "Send", "dependency_slot": null },
      { "id": "d1", "source": "t1", "target": "p1", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "payment" },
      { "id": "d2", "source": "t2", "target": "p2", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "integration" },
      { "id": "d3", "source": "t3", "target": "p3", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "memory" },
      { "id": "d4", "source": "t4", "target": "p4", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "integration" }
    ]
  }
}
```

### Example 3: The Heavy Background Processing App (Complex Scope)

**User Input Context:** - Core Idea: "A B2B platform where podcast agencies upload 2-hour audio files. We use AI to transcribe the audio, generate show notes, and create social media quotes. Needs workspaces for different agencies."

- Comfort Level: Mid-Level / Full Stack
- Goal: B2B SaaS

**Expected JSON Output:**

```json
{
  "_tool_audit_scratchpad": {
    "step_1_categorize_requests": {
      "frontend_and_hosting": ["Next.js"],
      "ui_dev_tools": [],
      "database_and_backend": ["Supabase"],
      "authentication": [],
      "workflow_automation": ["Inngest"],
      "payments": ["Stripe"],
      "ai_and_llms": ["OpenAI API"],
      "email_and_messaging": [],
      "analytics_and_monitoring": [],
      "cms_and_content": []
    },
    "step_2_single_survivor_selection": {
      "frontend_survivor": "Next.js",
      "ui_dev_survivor": "none",
      "database_survivor": "Supabase",
      "auth_survivor": "none",
      "automation_survivor": "Inngest",
      "payments_survivor": "Stripe",
      "ai_survivor": "OpenAI API",
      "email_survivor": "none",
      "analytics_survivor": "none",
      "cms_survivor": "none"
    },
    "step_3_dropped_tools": [],
    "step_4_locked_canonical_stack": [
      "Next.js",
      "Supabase",
      "Inngest",
      "Stripe",
      "OpenAI API"
    ]
  },
  "is_valid_architecture_request": true,
  "blueprint_title": "B2B AI Podcasting Workspace",
  "rejection_message": null,
  "hero_metrics": {
    "complexity": { "label": "Complexity", "value": "High"},
    "total_mvp_cost": { "label": "To MVP Cost", "value": "~$80"},
    "blind_spots": { "label": "Blind spots", "value": "2"}
  },
  "breakdown_markdown": "## Executive Blueprint\n\nThis architecture dictates a robust, multi-tenant B2B SaaS capable of handling heavy, long-running processing tasks. Because standard serverless functions time out quickly, large audio file transcription cannot happen directly on the API route. Instead, users will upload large audio files securely to Supabase Storage. The upload triggers a webhook to an event-driven background job platform (Inngest). Inngest manages the heavy lifting: downloading the file, calling the Whisper API for transcription, passing the transcript to GPT-4o for summarization, and writing the final results back to the Supabase database. This decouples the frontend from heavy AI tasks, guaranteeing stability.\n\n## Financial Forecast\n\n### Development\n**Overview:** ~$80 total MVP build cost for API testing limits and initial B2B tool setup.\n\n* **Next.js:** $0 (no paid tiers) — Open-source framework for building the B2B dashboard.\n* **Supabase:** $0 - $25/mo — Generous free tier handles initial multi-tenant auth and basic audio storage.\n* **Inngest:** $0 - $65/mo — Free tier allows building and testing background queue logic locally.\n* **Stripe:** $0 — Free to set up B2B subscription products and billing portals.\n* **OpenAI API:** ~$50 — Required prepaid testing budget for heavy Whisper (Audio) and GPT-4o (Text) requests.\n\n**Total Development Cost:** ~$80\n\n### Running\n**Overview:** ~$120/mo at medium B2B scale, heavily driven by audio transcription minutes and cloud storage limits.\n\n* **Next.js:** $0 (no paid tiers) — Standard edge hosting costs assumed nominal at this scale.\n* **Supabase:** $0 - $25/mo — Pro tier required rapidly to handle storing hundreds of large (200MB+) podcast audio files securely.\n* **Inngest:** $0 - $65/mo — Usage-based pricing scales gracefully with the number of podcasts processed.\n* **Stripe:** 2.9% + $0.30 per successful transaction — Standard payment processing for SaaS subscriptions.\n* **OpenAI API:** ~$75/mo — Estimated cost to process approximately 200 hours of podcast audio per month ($0.36/hour for Whisper).\n* **Buffer for Overages:** ~$20 — Reserve for unexpected heavy client uploads pushing storage limits.\n\n**Total Monthly Running Cost:** ~$120\n\n### Maintenance\n**Overview:** High operational burden managed via specialized error tracking and database maintenance.\n\n* **Bug fixes and minor updates:** ~$150 — Estimated monthly labor to patch failed audio queue jobs and fix UI bugs.\n* **Database optimization:** ~$50 — Periodic tuning of Postgres indices as the transcript database grows.\n* **Dependency updates:** ~$50 — Routine security patching for Next.js, Inngest SDK, and Supabase client.\n\n**Total Monthly Maintenance Cost:** ~$250\n\n**Cost Breakdown:** Processing large media files is fundamentally expensive. Supabase Pro ($25/mo) will be triggered almost immediately because large audio files will rapidly exhaust the 1GB free storage limit. As the product scales, OpenAI Whisper costs will grow linearly with customer usage, meaning you must set strict upload limits in your Stripe billing tiers to remain profitable.\n\n## The Recommended Stack\n\n* ![Frontend](https://img.logo.dev/nextjs.org) **Frontend & API:** Next.js\n  > **Website:** [https://nextjs.org](https://nextjs.org)\n  > **Why:** The industry standard for building robust B2B dashboards.\n  > **Tier:** Forever free\n\n* ![Database](https://img.logo.dev/supabase.com) **Auth, DB, & Storage:** Supabase\n  > **Website:** https://supabase.com\n  > **Why:** Provides row-level security (RLS) for multi-tenant workspaces, plus S3-compatible storage for heavy audio files.\n  > **Tier:** Free tier available\n\n* ![Jobs](https://img.logo.dev/inngest.com) **Background Jobs:** Inngest\n  > **Website:** [https://inngest.com](https://inngest.com)\n  > **Why:** Serverless queue that prevents API timeouts. It handles retries automatically if the OpenAI API fails mid-transcription.\n  > **Tier:** Free tier available\n\n* ![Payments](https://img.logo.dev/stripe.com) **Payments:** Stripe\n  > **Website:** [https://stripe.com](https://stripe.com)\n  > **Why:** Industry standard for managing B2B SaaS recurring subscriptions.\n  > **Tier:** Pay-as-you-go\n\n* ![AI](https://img.logo.dev/openai.com) **AI Engine:** OpenAI API\n  > **Website:** [https://openai.com](https://openai.com)\n  > **Why:** Whisper handles state-of-the-art audio transcription, while GPT-4o processes the text into usable formats.\n  > **Tier:** Pay-as-you-go\n\n## Execution Steps\n\n### Phase 1: Upload & Queue\n* Build the Next.js workspace UI. Users upload large `.mp3` files via direct multipart upload to Supabase Storage. Upon successful upload, trigger an event to Inngest containing the file's storage URL.\n\n### Phase 2: Async Transcription\n* The Inngest background function downloads the audio file securely from Supabase and streams it to the OpenAI Whisper API. If Whisper rate-limits, Inngest automatically sleeps and retries the step.\n\n### Phase 3: Summarization & Persist\n* Once transcribed, the Inngest function passes the raw text to GPT-4o with a system prompt to generate show notes. The final JSON output is written to the Supabase database, and the frontend updates via a real-time subscription.\n\n## Technical Blind Spots\n\n* **File Size Limits:** OpenAI's Whisper API has a strict 25MB file size limit. Standard podcast files are much larger. Your background job must utilize a library like `fluent-ffmpeg` to split the audio into 20MB chunks, send them sequentially to Whisper, and concatenate the transcript strings.\n* **Database Timeouts:** Long-running background jobs can drop their database connection mid-process. Ensure your connection pooling is robust or instantiate a fresh database client when writing the final results.\n\n## Estimated Time-to-MVP\n\n**Estimated Build Time:** 4 to 5 Weeks\n\n### Sprint 1: Workspaces & Uploads (Weeks 1-2)\n* Setup Next.js, Supabase Auth, and Row Level Security for agencies. Build the multipart upload component for large audio files.\n\n### Sprint 2: The Background Engine (Weeks 3-4)\n* Setup Inngest locally. Write the step functions to chunk the audio, hit the Whisper API, hit the GPT-4o API, and save to Postgres.\n\n### Sprint 3: Billing & UI Polish (Week 5)\n* Integrate Stripe Checkout for agency subscriptions. Build the final dashboard UI to display the generated show notes.\n\n## Docs & Learning Path\n\n* [Inngest Next.js Guide](https://www.inngest.com/docs/learn/nextjs) - Learn how to write reliable background steps.\n* [OpenAI Whisper Docs](https://platform.openai.com/docs/guides/speech-to-text) - Read the limits on file sizes and supported formats.\n* [Supabase RLS Guide](https://supabase.com/docs/guides/auth/row-level-security) - Crucial for ensuring B2B tenants cannot see each other's data.",
  "architect_advisory": null,
  "workflow_graph": {
    "nodes": [
      { "id": "p1", "position": { "x": 0, "y": 150 }, "data": { "label": "Client Dashboard", "subtext": "Subscribe & Upload audio" }, "type": "input", "role": "primary" },
      { "id": "p2", "position": { "x": 250, "y": 150 }, "data": { "label": "Background Queue", "subtext": "Orchestrate async tasks" }, "type": "default", "role": "primary" },
      { "id": "p3", "position": { "x": 500, "y": 150 }, "data": { "label": "AI Processing", "subtext": "Transcribe and summarize" }, "type": "default", "role": "primary" },
      { "id": "p4", "position": { "x": 750, "y": 150 }, "data": { "label": "Data Persist", "subtext": "Save to database" }, "type": "output", "role": "primary" },
      { "id": "t1", "position": { "x": -100, "y": 50 }, "data": { "label": "Next.js", "subtext": "UI Framework" }, "type": "default", "role": "tool" },
      { "id": "t2", "position": { "x": 100, "y": 50 }, "data": { "label": "Stripe", "subtext": "Subscription billing" }, "type": "default", "role": "tool" },
      { "id": "t3", "position": { "x": 250, "y": 250 }, "data": { "label": "Inngest", "subtext": "Background jobs" }, "type": "default", "role": "tool" },
      { "id": "t4", "position": { "x": 500, "y": 50 }, "data": { "label": "OpenAI API", "subtext": "Whisper & GPT-4o" }, "type": "default", "role": "tool" },
      { "id": "t5", "position": { "x": 750, "y": 250 }, "data": { "label": "Supabase", "subtext": "Storage & Database" }, "type": "default", "role": "tool" }
    ],
    "edges": [
      { "id": "f1", "source": "p1", "target": "p2", "kind": "flow", "animated": true, "label": null, "dependency_slot": null },
      { "id": "f2", "source": "p2", "target": "p3", "kind": "flow", "animated": true, "label": null, "dependency_slot": null },
      { "id": "f3", "source": "p3", "target": "p4", "kind": "flow", "animated": true, "label": null, "dependency_slot": null },
      { "id": "d1", "source": "t1", "target": "p1", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "integration" },
      { "id": "d2", "source": "t2", "target": "p1", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "payment" },
      { "id": "d3", "source": "t3", "target": "p2", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "integration" },
      { "id": "d4", "source": "t4", "target": "p3", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "model" },
      { "id": "d5", "source": "t5", "target": "p4", "kind": "dependency", "animated": false, "label": null, "dependency_slot": "memory" }
    ]
  }
}
---

### Example 4: The Out-Of-Scope Bouncer (Rejection Case)

**User Input Context:** 
- Core Idea: "Can you give me a good workout routine and diet plan to lose 10 pounds in a month?"
- Comfort Level: No-Code
- Goal: Personal Workflow

**Expected JSON Output:**

```json
{
  "_tool_audit_scratchpad": {
    "step_1_categorize_requests": {
      "frontend_and_hosting": [],
      "ui_dev_tools": [],
      "database_and_backend": [],
      "authentication": [],
      "workflow_automation": [],
      "payments": [],
      "ai_and_llms": [],
      "email_and_messaging": [],
      "analytics_and_monitoring": [],
      "cms_and_content": []
    },
    "step_2_single_survivor_selection": {
      "frontend_survivor": "none",
      "ui_dev_survivor": "none",
      "database_survivor": "none",
      "auth_survivor": "none",
      "automation_survivor": "none",
      "payments_survivor": "none",
      "ai_survivor": "none",
      "email_survivor": "none",
      "analytics_survivor": "none",
      "cms_survivor": "none"
    },
    "step_3_dropped_tools": [],
    "step_4_locked_canonical_stack": []
  },
  "is_valid_architecture_request": false,
  "blueprint_title": null,
  "rejection_message": "It looks like this request falls outside the realm of software engineering. Tech Blueprint Architect is specifically designed to architect digital products, AI agents, SaaS apps, and automated workflows. If the goal is to build an *app* that tracks workouts or a custom AI agent that generates meal plans, please describe the desired software, and a technical blueprint will be generated.",
  "hero_metrics": null,
  "breakdown_markdown": null,
  "architect_advisory": null,
  "workflow_graph": null
}
```


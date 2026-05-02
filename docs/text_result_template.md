# Tech Blueprint Architect: Text Result Template
**[GLOBAL FRONTEND UI NOTE]**: The frontend will parse this markdown. The `##` (H2) headers will be used to populate a sticky left-hand navigation outline. The content beneath them will be rendered in the main right-hand view, transforming the markdown elements into custom React components based on the notes below.
**[GLOBAL AI INSTRUCTION]**: When generating the `breakdown_markdown` string, you MUST strictly follow the exact structure, headers, and markdown formatting (like blockquotes `>` and bold text `**`) shown below. Do not change the `##` headers. Replace the bracketed text `[like this]` with your generated content. Keep the tone encouraging, highly strategic, and easy to understand for a solo builder.

## Executive Blueprint
**[FRONTEND UI NOTE]**: Render this section as standard, clean paragraph text with good line height for readability.
*(AI INSTRUCTION: Provide a detailed yet concise, 4-to-6 sentence summary of the architecture. Explain what is being built, how it achieves the user's goal efficiently, and the overarching logic of the system.)*
[Write the executive summary here as standard text.]

## Financial Forecast
**[FRONTEND UI NOTE]**: Render this section as **three tabs** — **Development**, **Running**, and **Maintenance**. Each tab shows an **Overview** summary card at the top, then **line-item cards** (item name + description on the left, cost on the right). After the tabs, render the **Cost Breakdown** bullet as a short footnote-style note.
*(AI INSTRUCTION: Use exactly three H3 headings: `### Development`, `### Running`, `### Maintenance` (in that order). Under each, add one line `**Summary:** …` then 2–5 bullets in this exact pattern: `* **Item name** — **Cost:** $X — Description.` End the section with `* **Cost Breakdown:** …` tying the three tabs together.)*
### Development
**Summary:** [One sentence on one-time / MVP dev cost.]
* **[Vendor or cost line]** — **Cost:** [amount] — [What it pays for in the build.]
### Running
**Summary:** [One sentence on monthly burn and drivers.]
* **[Vendor or cost line]** — **Cost:** [amount] — [Usage-based vs flat.]
### Maintenance
**Summary:** [One sentence on ongoing ops.]
* **[Vendor or cost line]** — **Cost:** [amount] — [Ongoing fee or $0 if time-only.]

* **Cost Breakdown:** [1-2 sentences: which cost hits first as the product scales.]

## The Recommended Stack
**[FRONTEND UI NOTE]**: Render as a responsive grid of cards: each card shows a logo, category and tool on separate lines, a compact tier pill, and the Why text.
*(AI INSTRUCTION: List specific tools from the Architecture Guidelines. Use Logo.dev logos (`https://img.logo.dev/domain`, no query string). Each tool row MUST look like: `* ![Alt](https://img.logo.dev/domain.com) **Category label:** Tool name` (bold ends before the tool name), then indented lines `  > **Website:** …`, `  > **Why:** …`, `  > **Tier:** …`. **Tier** must be one short phrase—e.g. `Free tier available`, `Pay-as-you-go`, `Paid tier only`—not a long sentence.)*
* ![Frontend](https://img.logo.dev/nextjs.org) **Frontend & API:** Next.js (App Router)
  > **Website:** https://official-product-homepage.com
  > **Why:** [Write 2 to 3 detailed sentences explaining exactly WHY this tool was chosen and HOW it connects to the overall architecture].
  > **Tier:** [e.g., Free tier available]
* ![Database](https://img.logo.dev/supabase.com) **Database:** Supabase
  > **Website:** https://supabase.com
  > **Why:** [Brief 1-sentence justification].
  > **Tier:** [e.g., Generous free tier]

## Execution Steps
**[FRONTEND UI NOTE]**: Render these H3 (`###`) phases and bullet points as a connected Vertical Stepper component to visually guide the user through the process step-by-step.
*(AI INSTRUCTION: Provide a chronological guide broken into 3 or 4 logical phases. For each step, write 2-3 detailed sentences explaining exactly what the developer needs to do, how the data moves, and the specific data payload expected. Example: "Create an 'expenses' table in Supabase with columns for vendor_name, amount, tax_category, and the raw OpenAI JSON response.")*
### Phase 1: Ingestion & Triggers
* [Explain how the system starts or data enters the workflow.]
### Phase 2: Processing & Logic
* [Explain the core engine of the app and data transformation.]
### Phase 3: Storage & Delivery
* [Explain where the final data ends up or how the user sees it.]

## Technical Blind Spots

**[FRONTEND UI NOTE]**: Render these bullet points as soft Alert Cards to act as helpful "Pro Tips" or warnings without being alarming.
*(AI INSTRUCTION: Provide 3 to 5 highly specific technical warnings, edge cases, or hard limits. Do not use generic warnings. Cite actual constraints such as 'The OpenAI Vision API has a 20MB payload limit per image' or 'File uploads over 5MB require client-side compression before hitting the Next.js API route'. (no emoji).)*
* **[Risk Area 1, e.g., API Rate Limits]:** [2-4 sentences explaining the risk and how to mitigate it.]
* **[Risk Area 2, e.g., Data Formatting]:** [2-4 sentences explaining the risk and how to mitigate it.]

## Estimated Time-to-MVP
**[FRONTEND UI NOTE]**: Render **Estimated Build Time** as a normal paragraph line (bold label + value), not a blockquote or bullet. Beneath it, render each `### Sprint N: …` block as a sub-card with a title and bullet list.
*(AI INSTRUCTION: On the line immediately after this H2, output a plain paragraph: `**Estimated Build Time:** [e.g., 1 Weekend, 2 Weeks]` with no `>` or `*` prefix. Then add 3–5 sprints. Each sprint uses `### Sprint N: Phase name (Week or time range)` followed by 2–4 `*` bullets. Do not add a `* **Why:**` line.)*
**Estimated Build Time:** [e.g., 1 Weekend, 2 Weeks]
### Sprint 1: Foundation (Week 1)
* [Concrete deliverable]
* [Concrete deliverable]
### Sprint 2: Core Value (Week 2)
* [Concrete deliverable]
* [Concrete deliverable]

## Docs & Learning Path
**[FRONTEND UI NOTE]**: Render these links as clickable, full-width Resource Link row cards with a hover effect and an external link icon. The text following the dash will be the sentence explanation inside the card.
*(AI INSTRUCTION: Provide Markdown links to the official documentation or quickstart guides for the core tools you recommended.)*
* [[Tool Name] Quickstart Guide](https://link-to-docs.com) - [Brief note on what to read first, e.g., "Read the routing section to start."]
* [[Tool Name] API Reference](https://link-to-docs.com) - [Brief note on why they need this reference.]

# Implementation Plan: 1000+ Tools Fuse.js Integration & UI Hardening

This plan dictates that we complete the architectural foundation (Track B) before doing the immediate cosmetic UI fixes (Track A).

## Track B: Fuse.js Search Architecture (First Priority)

To support 1000+ tools without hitting token limits, we will implement local fuzzy searching. We will augment your dataset (currently mapped out in `docs/core_tools.md`) with explicit `purpose` and `tags` fields to guarantee intelligent search matches.

### 1. Catalog Type Enrichment
- Modify `CatalogTool` in `lib/catalog/types.ts` to include:
  - `purpose: string` (e.g. "In-app chatbot and live chat customer service platform")
  - `tags: string[]` (e.g. `["support", "chat", "messenger"]`)
  - `mvpCostEstimate: string` (e.g. `"$0-$25/mo"`)

### 2. Catalog Data Population
- Update `lib/catalog/core-data.ts` and `extended-data.ts` to populate the new `purpose`, `tags`, and `mvpCostEstimate` fields for the existing tools based on their descriptions in `docs/core_tools.md`.

### 3. Fuse.js Implementation
- Install `fuse.js`.
- Create a new utility function `lib/catalog/search.ts` -> `searchTopTools(userPrompt: string): string[]`. This function will match the user's prompt keywords against the `displayName`, `category`, `purpose`, and `tags` fields using `fuse.js` to return the Top 20 most relevant tool IDs.

### 4. Dynamic Prompt Injection
- Update `lib/pipeline/generate-blueprint.ts`. Currently, it passes `CATALOG_ID_LIST.join(', ')` (all tools) to the OpenAI Step A prompt. 
- We will replace that with `searchTopTools(inputText).join(', ')`, ensuring OpenAI only sees the 20 most mathematically relevant tools to choose from, eliminating token limits permanently.

---

## Track A: UI Fixes & Prompt Bouncer (Second Priority)

Once Track B is functioning and the data logic is solid, we will execute the immediate cosmetic fixes.

### 1. Hero Metrics & Bold Text Fixing
- Hardcode `HeroMetricsCards.tsx` labels to universally display **COMPLEXITY**, **TOTAL MVP COST**, and **BLIND SPOTS**.
- Update the regex parser in `TextBlueprint.tsx` for the Recommended Stack to automatically strip any rogue bold `**` syntax from category names.

### 2. Streamlined Financial Formatting
- Update `financialCostDescription` in `lib/pipeline/assemble-markdown.ts` to read our new `mvpCostEstimate` field (e.g. `$0-$25/mo`) instead of printing massive paragraphs (e.g. "Free (500mb...) -> Pro $25").

### 3. "Expert Bouncer" Logic (Step A Prompts)
- Modify `PIPELINE_STEP_A_SYSTEM` to instruct the AI: *"Do not reject the prompt if the user requests too many tools. Act as a CTO: filter the requested stack down to the minimal essential tools within scope, and use `architect_advisory` to explain what you stripped out."*

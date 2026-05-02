# Blueprint Architecture Refinement Plan

Based on the 6 detailed issues identified during edge-case testing and your vital risk-management overrides, here is the execution plan to enforce strict consistency and logic across the generation pipeline.

## 1. UI Polish (Loading State)
- **Target File:** `components/BlueprintLoadingSkeleton.tsx`
- **Action:** Remove the `<SpiralAnimation />` import and component instance entirely. This will leave just the static pipeline list and dynamic text loader, achieving the minimalist design you requested.

## 2. Strict Deduplication (Step A & Server-Side Filtering) 
- **Target File:** `lib/pipeline/prompts.ts`, `lib/pipeline/generate-blueprint.ts`
- **Action:** 
  - Add forceful constraint to Step A's prompt directing the AI to act as a ruthless deduper.
  - **Deterministic Defense:** Text prompts alone aren't enough. We will implement robust deterministic backend validation in `generate-blueprint.ts` that intercepts the LLM's `canonical_stack` answer. It will enforce a `Category Map` to ruthlessly drop duplicate tools inside the same category natively *before* passing the list to Step B or Step C.

## 3. Dynamic Architect Advisory Formatting
- **Target File:** `lib/pipeline/prompts.ts` (Step A System)
- **Action:** Enforce a strict Markdown template for the `architect_advisory` field when deduplication occurs.
  - *Template Required:* "Requested: [Tools]. Standardized on: [Tools] because [Reason]. Omitted: [Tools] to simplify architecture."

## 4. Purpose-Driven Selection Routing
- **Target File:** `lib/pipeline/generate-blueprint.ts`
- **Action:** Enhance `buildStepAUserMessage()`. Currently, it only passes the `[id_list]` from `searchTopTools` to the LLM. I will modify it to pass the fully hydrated tool metadata block: `ID, Category, Purpose, Best For`, and `Tags`. This forces the AI to map the user's specific request to the `bestFor` fields rather than blindly grabbing the first tool in a category.

## 5. Dynamic Node Topology (Step C)
- **Target File:** `lib/pipeline/prompts.ts` (Step C System)
- **Action:** 
  - Remove the rigid "3 primary nodes" instruction. The AI will be instructed to construct a scalable graph matching true application logic utilizing `decision`, `process`, `input`, and `output` nodes.
  - **Constraint Rule:** We will strictly inject the rule: *"Maximum 3 tools per node"* so the graph doesn't become visually clustered. We will also enforce attaching tool dependencies *only* to the distinct logic step where execution happens.

## 6. Programmatic Financial Consistency (No RegEx allowed)
- **Target Files:** `lib/catalog/types.ts`, `lib/catalog/data.ts`, `lib/pipeline/response-schemas.ts`, `lib/pipeline/generate-blueprint.ts`
- **Action:** 
  1. Add a `baseCost: number` property to `CatalogTool` globally. Update your 100+ catalog item records to implement absolute integer mapping reflecting their MVP starting cost (e.g. `$25/mo` -> `baseCost: 25`).
  2. Remove `total_mvp_cost` completely from `PIPELINE_STEP_B_JSON_SCHEMA` so the LLM loses all math hallucination abilities. 
  3. Instead of regex string parsing, `computeTotalMvpCost(stack)` will perform secure mathematical integer `reduce/sum` on the new `baseCost` records assigned to the final `canonical_stack` array, cleanly injecting `"$X - $Y /mo"` back into the Hero Metrics response.

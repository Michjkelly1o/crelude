# Maintainer guide — Tech Blueprint Architect

How to update the product catalog, prompts, examples, and guardrails without breaking the pipeline. Read this after onboarding to the repo.

---

## 1. Product catalog (`lib/catalog/data.ts`)

This file is the **source of truth** for tools the app can recommend, resolve from user text, and price in the Financial Forecast.

### Shape

Each entry must satisfy [`CatalogTool`](../lib/catalog/types.ts):

| Field | Purpose |
|--------|---------|
| `id` | Stable **kebab-case** slug (e.g. `next-js`). Must be **globally unique** — enforced by `assertUniqueIds()` at the bottom of `data.ts`. |
| `displayName` | Human label (shown in UI, markdown, workflow nodes). |
| `category` | One of [`TOOL_CATEGORIES`](../lib/catalog/types.ts) — drives survivor/dedup fields and architect rules. |
| `website` / `documentation` | Public URLs; docs power **Docs & Learning Path** (server-injected). |
| `tier`, `tierBadge`, `pricing` | Markdown / UI copy. |
| `estimatedCost` `{ min, middle, max }` | Used for MVP cost sums and assembled Financial Forecast (USD integers). |
| `capabilities` | Technical traits — **architect rules** and ranking use these (with `ruleProfiles`). |
| `ruleProfiles` | Policy labels for rule engine prioritization. |
| `tags`, `purpose`, `bestFor` | Search / UX / prompts context. |
| `aliases` | Optional phrases for [`resolveToolMention`](../lib/catalog/lookup.ts) — **critical** for user wording that does not substring-match `displayName`. |

### Adding or editing a tool

1. Copy an existing row in the same **category section** for consistency.
2. Ensure **`id` is unique** across the whole array.
3. Add **`aliases`** for common variants (e.g. `"deepseek ai"` for DeepSeek API).
4. Run **`npm run test`** — catalog and lookup tests catch many regressions.
5. Run **`npm run build`** before release.

### Related code (when you add categories or behaviors)

- [`lib/catalog/lookup.ts`](../lib/catalog/lookup.ts) — id + alias resolution.
- [`lib/catalog/survivors.ts`](../lib/catalog/survivors.ts) — category lock / survivor fields.
- [`lib/catalog/normalize-stack.ts`](../lib/catalog/normalize-stack.ts) — Step A string resolution, supplements, filters (`SUPPRESS_FUZZY_FOR_RAW`, etc.).
- [`lib/pipeline/architect-rules.ts`](../lib/pipeline/architect-rules.ts) — stack mutations from policy (may need new capabilities / profiles).

### Optional: Supabase sync

[`scripts/sync-catalog.ts`](../scripts/sync-catalog.ts) can **overwrite** `data.ts` from a Supabase `tools` table. The checked-in file is **hand-curated** with `assertUniqueIds`; if you use sync, align the DB schema with `CatalogTool` and re-run tests. [`scripts/migrate-catalog.ts`](../scripts/migrate-catalog.ts) uses the **service role** — never expose that key client-side.

---

## 2. Pipeline prompts (`lib/pipeline/prompts.ts`)

Defines **system prompts** for the **split pipeline**:

| Export | Step | Role |
|--------|------|------|
| `PIPELINE_STEP_A_SYSTEM` | A | Extractor: validity, `requested_tools_raw`, capabilities, dropped tools — **no final stack authority**. |
| `PIPELINE_STEP_B_SYSTEM` | B | Narrative: hero metrics shape, `breakdown_markdown`, optional advisory polish. |
| `PIPELINE_STEP_C_SYSTEM` | C | Workflow graph JSON aligned to canonical stack. |
| `buildStepARepairUserMessage` | A repair | One-shot repair when Step A JSON fails validation. |

**Rules:**

- Prompts reference behavior that **must match** [`lib/pipeline/response-schemas.ts`](../lib/pipeline/response-schemas.ts) (OpenAI JSON Schema) and [`lib/schemas/blueprint.ts`](../lib/schemas/blueprint.ts) (Zod). If you change instructions, confirm the **schema** still matches what you ask the model to output.
- Stack changes are **server-side**: [`architect-rules.ts`](../lib/pipeline/architect-rules.ts) + [`normalize-stack.ts`](../lib/catalog/normalize-stack.ts). Prompts should not contradict deterministic notes ([`architect-note.ts`](../lib/pipeline/architect-note.ts)).

---

## 3. JSON schemas (`lib/pipeline/response-schemas.ts`)

OpenAI **`response_format: json_schema`** for Steps A / B / C. If you add fields to the model output:

1. Update **`PIPELINE_STEP_*_JSON_SCHEMA`**.
2. Update matching Zod in [`generate-blueprint.ts`](../lib/pipeline/generate-blueprint.ts) (step raw schemas) and [`lib/schemas/blueprint.ts`](../lib/schemas/blueprint.ts) for the merged API response.

---

## 4. Few-shot and static docs loaded at runtime

[`lib/openai.ts`](../lib/openai.ts) **reads files from disk** when the module loads:

| File | Purpose |
|------|---------|
| [`docs/few_shot_examples.md`](few_shot_examples.md) | Full few-shot examples for markdown shape / tone (single file to edit for “examples”). |
| [`docs/core_tools.md`](core_tools.md) | Core tools summary injected into prompt context. |

**Edit these Markdown files only** — do not scatter few-shot text in TypeScript unless you are refactoring `openai.ts`.

Other Markdown under `docs/` is **not** read by [`lib/openai.ts`](../lib/openai.ts) at startup. Treat them as **maintainer reference** (keep in sync when you change shapes or taxonomy):

- [`text_result_template.md`](text_result_template.md) — narrative shape reference.
- [`json_schema_spec.md`](json_schema_spec.md) — aligns conceptually with [`lib/types.ts`](../lib/types.ts) (see file header comment).
- [`taxonomy_rulebook.md`](taxonomy_rulebook.md) — taxonomy notes; not automatically injected into prompts.

---

## 5. User-facing errors (`lib/guardrails/`)

- [`messages.ts`](../lib/guardrails/messages.ts) — copy for `INPUT_BLOCKED`, `OUTPUT_INVALID`, `OPENAI_KEY_MISSING`, etc. Change wording here for UX consistency.
- [`prompt-injection.ts`](../lib/guardrails/prompt-injection.ts) — length and injection heuristics for `inputText`.

---

## 6. Workflow diagram contract

- [`lib/workflow-contract.ts`](../lib/workflow-contract.ts) — dependency slot enums and React Flow handle IDs. Adding a slot requires updates here + [`WorkflowDiagram`](../components/WorkflowDiagram.tsx) / node handles + prompts Step C.
- [`lib/workflow-repair.ts`](../lib/workflow-repair.ts) — deterministic edge repair caps.
- [`lib/workflow-normalize.ts`](../lib/workflow-normalize.ts) — align graph labels to canonical stack after generation.

---

## 7. Assembly & costs (`lib/pipeline/assemble-markdown.ts`)

Server builds **Financial Forecast** and **Recommended Stack** sections from the catalog. Buffer/overages line and catalog sums live here — change pricing display without trusting the LLM for math.

---

## 8. Tests you should run after edits

```bash
npm run test
npm run build
```

Targeted: `tests/normalize-stack.test.ts`, `tests/architect-rules.test.ts`, `tests/architect-acceptance.test.ts`, `tests/workflow-repair.test.ts`, `tests/assemble-markdown.test.ts`.

---

## 9. Environment variables (ops, not code)

Document in deployment README / Vercel: `OPENAI_API_KEY`, optional Supabase, Clerk, Logo.dev keys — see root [`README.md`](../README.md).

---

## Quick “who edits what” checklist

| Goal | Primary files |
|------|----------------|
| New vendor / pricing / MVP band | `lib/catalog/data.ts`, `lib/catalog/types.ts` if new category |
| User mention → tool matching | `data.ts` **aliases**, `normalize-stack.ts`, `lookup.ts` |
| Pipeline behavior / wording | `lib/pipeline/prompts.ts` + schemas |
| Markdown examples for the model | `docs/few_shot_examples.md`, `docs/core_tools.md` |
| API error messages | `lib/guardrails/messages.ts` |
| Stack dedup / swaps | `lib/pipeline/architect-rules.ts`, `lib/pipeline/rule-events.ts` |
| Workflow edges / slots | `lib/workflow-contract.ts`, Step C prompt, `WorkflowDiagram.tsx` |

---
name: Blueprint pipeline refactor
overview: "Refactor generation from a single monolithic JSON call into a pipeline with a code-owned tool catalog (core + extended), Step A union of catalog ids plus structured custom tools for specializations, multi-step LLM calls, Zod invariants and optional repair, topology-only model graph (client Dagre). Tests; optional Vercel AI SDK; Vitest."
todos:
  - id: catalog-source
    content: Add structured core_tools catalog (TS/JSON) + resolver/aliases and category lock helper; align with existing bucket list from openai schema
    status: completed
  - id: post-call-normalize
    content: "After generate: normalize tool ids through catalog; optional logging or soft-enforcement before UI"
    status: completed
  - id: simplify-position
    content: Default/strip model positions; update BLUEPRINT_JSON_SCHEMA, workflowNodeSchema, SYSTEM_PROMPT (remove x/y instructions)
    status: completed
  - id: zod-invariants
    content: "Extend Zod: ProjectPlan type; superRefine tool nodes and edges vs canonical stack; optional repair retry loop in route"
    status: completed
  - id: step-a-canonical-union
    content: "Step A Zod/JSON: canonical_tools as union of catalog id (enum+refine) + structured custom tool; align with core_tools.md CRITICAL SPECIALIZATION RULE"
    status: completed
  - id: split-pipeline
    content: "Implement lib/pipeline orchestrator: step A plan, step B markdown, step C topology; reduce core_tools in prompt; wire route.ts"
    status: completed
  - id: assemble-markdown
    content: "Programmatic Financial Forecast: server builds ### Development and ### Running from ProjectPlan + catalog; LLM only non-price sections; template extended/unknown; inject Recommended Stack from ProjectPlan"
    status: completed
  - id: step-c-lifecycle-prompt
    content: "Step C system prompt: explicit data lifecycle (Initiate→Process→Deliver), map by execution order not category order"
    status: completed
  - id: catalog-extended-coverage
    content: "Structured catalog must include core + Extended Baseline Stack (~80) from core_tools.md (id, displayName, website, category)"
    status: completed
  - id: docs-fewshot
    content: Update docs/few_shot_examples.md to match new pipeline and schemas
    status: completed
  - id: vitest
    content: Add Vitest + unit tests for catalog, repair, invariants, golden fixtures
    status: completed
  - id: ux-phases
    content: "Optional: phased loading or streaming for markdown (AI SDK) after API shape is stable"
    status: completed
  - id: todo-1776877645817-6sknijfkm
    content: Add a short internal doc describing pipeline steps and failure codes — per user rules, do not add unsolicited markdown unless the team wants it; alternatively keep comments in the orchestrator.
    status: completed
isProject: false
---

# Blueprint architect: improvement plan

## Current state (relevant facts)

- **Single call:** [`app/api/generate/route.ts`](app/api/generate/route.ts) — one `chat.completions` with large [`SYSTEM_PROMPT` + `BLUEPRINT_JSON_SCHEMA`](lib/openai.ts) (`max_tokens: 5000`, `json_schema` strict), then `techBlueprintResponseSchema.safeParse`.
- **Layout is already client-side:** [`components/WorkflowDiagram.tsx`](components/WorkflowDiagram.tsx) rebuilds primary positions with **Dagre** and places tool nodes under their primary; final positions do **not** depend on the model’s `x`/`y` (see `buildLayoutedGraph` + `posById`). The model is still **forced** to output `position` in the JSON schema ([`lib/openai.ts` ~L579–612](lib/openai.ts)), which wastes attention and tokens.
- **Scratchpad vs Zod:** `_tool_audit_scratchpad` is required by the API JSON schema but is **not** part of [`techBlueprintResponseSchema`](lib/schemas/blueprint.ts) — Zod `strip`s unknown keys, so the server does not validate or use the scratchpad as a first-class type today.
- **Repair:** [`lib/workflow-repair.ts`](lib/workflow-repair.ts) adds missing dependency edges for tools; the UI also normalizes edge kinds and orphan tools get fallback positions.

## Target architecture

```mermaid
flowchart LR
  subgraph inputs [Inputs]
    User[User form]
  end
  subgraph catalog [Deterministic]
    CoreCatalog[core_tools as structured catalog]
    Resolver[Name resolve and category lock]
  end
  subgraph llm [LLM steps]
    S1[Scope and plan / tool picks]
    S2[Markdown and narrative]
    S3[Workflow topology]
  end
  subgraph post [Server post]
    Zod[Zod invariants and cross checks]
    Repair[workflow-repair and normalizers]
    Store[Blueprint record]
  end
  User --> S1
  CoreCatalog --> Resolver
  S1 --> Resolver
  Resolver --> S2
  Resolver --> S3
  S2 --> Zod
  S3 --> Zod
  Zod --> Repair
  Repair --> Store
```

**Principle:** The **canonical list of tools** (ids + display names + categories) lives in **code or generated TS from a single source**; the LLM **proposes**; **code** assigns categories, dedupes “one survivor per category,” and feeds **locked** lists into later steps. Markdown sections that must match (stack list, line-item tools) are either **templated from the plan** or **checked** against it — not trusted as free text alone.

## Implementation guardrails

Non-negotiable details so implementation does not reintroduce the failure modes in [docs/Architectural Reflection Report.md](docs/Architectural%20Reflection%20Report.md) (category smuggling, orphan costs, diagram shortcuts).

### 1. Financial Forecast markdown (Step B and final assembly)

- **Do not** let the LLM write **dollar amounts, tier strings, or per-tool pricing lines** for tools that exist in the catalog with **verified** pricing. Those lines must be **assembled on the server** by iterating `ProjectPlan` tool ids and reading pricing/tier copy from the structured catalog (same data that today lives in [docs/core_tools.md](docs/core_tools.md) for core tools).
- **Extended** catalog entries (no verified numbers): use **fixed templates** from catalog fields (`displayName`, `website`) — e.g. “Verify at [official site]” — not model-generated prices. Align with existing fallback copy in [docs/core_tools.md](docs/core_tools.md) (Extended / unknown rules ~L204–216).
- **LLM-appropriate** content: Executive Blueprint, Execution Steps, Technical Blind Spots, and other **non-pricing** narrative; optionally hero metric **labels** or qualitative fields where you keep LLM authorship.
- **Recommended Stack** and financial line items: prefer **injection** from `ProjectPlan` + catalog so markdown cannot drift from the graph and hero cards.

### 2. Step C — workflow topology (data lifecycle, not rigid category order)

- The **Step C** system (and user) prompt must **spell out** the **data-lifecycle** rule: order primaries and `flow` edges by **Initiate → Process → Deliver** (or equivalent: input / transform / output), and attach **tools** to the primary where they **participate in the data path**, not by a fixed global order (e.g. “UI always first,” “payments always last”).
- Require explicit tie to `ProjectPlan`: “use only listed tools; `dependency` edges and `dependency_slot` describe **how** the tool supports that step, not the tool’s **category**.” This avoids the “rigid rules” trap described in the reflection report while keeping JSON shape constraints.

### 3. Full catalog coverage (core + extended baseline)

- The resolver and `ProjectPlan` **must** recognize **all** product-supported tools, not only the **~20 core** entries. The **Extended Baseline Stack** in [docs/core_tools.md](docs/core_tools.md) (from `# EXTENDED BASELINE STACK` through the per-category lists ~L180–203) must appear in structured form: at minimum **`id`**, **`displayName`**, **`website`**, **`category`** (same enums as the scratchpad buckets). **SendGrid**, **Fauna**, etc. must resolve; otherwise the resolver fails open and smuggling returns.
- **Shape:** one merged catalog (e.g. `tier: "core" | "extended"`) or split files (`core-tools.ts` + `extended-tools.ts`) re-exporting a **single lookup map** — implementation choice; **coverage** is the requirement. Extended rows drive templated financial lines, not exact pricing.

### 4. Out-of-catalog and specialized tools (Step A “escape hatch”)

- [docs/core_tools.md](docs/core_tools.md) **CRITICAL SPECIALIZATION RULE** (~L214–216) allows best-in-class tools **not** in Core or Extended when the use case requires it (e.g. niche 3D, IoT). A **closed enum only** of catalog ids in Step A would **block** that and cause Zod failures for valid outputs.
- **Do:** Model `ProjectPlan` canonical tools as a **discriminated union** (in Zod and in OpenAI `json_schema` for that step if used):
  - **Catalog id:** a string that **must** exist in the catalog — use `z.enum([...])` or `z.string().refine` against the catalog set, **not** a bare unbounded `z.string()` for the catalog branch.
  - **Custom / specialized object:** e.g. `{ is_custom: true, name, category, website, reason }` where `category` is the **same bucket enum** as scratchpad categories (not free text), `website` is URL-validated, and string fields are length-capped. Downstream, merge into one resolved stack list; apply **templated** financial lines and advisory (“verify pricing”) for custom entries per existing rules.
- **Do not:** Rely on `z.string()` alone for “catalog” tools — that reopens hallucination and smuggling. The escape hatch is the **object branch**, not arbitrary strings in the id slot.

## Phase 1 — Structured catalog and resolver (no LLM change yet, or minimal)

- Add a **machine-readable** representation of the tool universe (e.g. [`lib/catalog/core-tools.ts`](lib/catalog/core-tools.ts) or JSON loaded at build time) with at least: `id`, `displayName`, `category`, `website`, pricing labels used for copy — **including the Extended Baseline** per **Implementation guardrails §3**.
- **Source of truth strategy (pick one in implementation):** (A) hand-maintain TS/JSON and treat [`docs/core_tools.md`](docs/core_tools.md) as generated or secondary; or (B) one-time / scripted extraction from the markdown. Goal: no duplicate conflicting categories between doc and code.
- Implement **`resolveToolMentions(text): CatalogToolId[]`** (fuzzy match + alias table) and **`applyCategoryLocks(selectedIds): ProjectPlan`**: deterministic one-per-category rules aligned with your existing bucket list in [`BLUEPRINT_JSON_SCHEMA` scratchpad](lib/openai.ts) (`step_2_single_survivor_selection`).
- **Optional interim:** After the existing single call, run the **resolver** on the model’s chosen stack to **reconcile** display names to catalog ids and **log** or **soft-fix** smuggling (category from catalog, not from model). This alone improves consistency before splitting calls.

**Dependencies:** None beyond existing `zod` / TypeScript.

## Phase 2 — Split the generation pipeline (multi-step LLM)

- Introduce an orchestrator module (e.g. [`lib/pipeline/generate-blueprint.ts`](lib/pipeline/generate-blueprint.ts)) called from [`app/api/generate/route.ts`](app/api/generate/route.ts) instead of inline OpenAI call.
- **Step A — Validity + `ProjectPlan`:** Smaller `response_format` (or `json_schema` per step) returning: `is_valid`, `title`, **canonical tool list** (array), `dropped[]`, `architect_advisory` seed. **Implementation guardrails §4:** each array element is either a **known catalog id** (strictly validated) **or** a **structured custom-tool object** for specialized / out-of-list recommendations. Do **not** use a single closed enum for the whole array without the union; merge resolved entries in code for Steps B and C. OpenAI per-step `json_schema` can use `oneOf` to mirror the Zod union.
- **Step B — Narrative + metrics:** Input = **user message + `ProjectPlan` only** (include comfort/goal). Output = `breakdown_markdown` sections that **do not** repeat an unconstrained “Recommended Stack” list if you **inject** that block from the plan in a final assembly step, OR output structured sections the server assembles. [`hero_metrics`](lib/schemas/blueprint.ts) can mix **code-computed** strings (e.g. cost from catalog tiers) with LLM (complexity, blind_spots) if desired. Follow **Implementation guardrails §1** (programmatic Financial Forecast where pricing is catalog-backed).
- **Step C — Workflow topology:** Input = `ProjectPlan` + short instruction. Output = `nodes`/`edges` **without** requiring meaningful coordinates (see Phase 3). Focus prompts on: primary chain, `flow` vs `dependency`, `dependency_slot`, max tools per primary. Follow **Implementation guardrails §2** (data lifecycle, not category order).

- **Error policy:** If Zod fails at any step, **targeted retry** (append validation errors to a short repair message) with a cap (e.g. 1–2 retries) before returning [`OUTPUT_INVALID`](lib/guardrails/messages).

**New optional dependency (OSS):** [`ai`](https://github.com/vercel/ai) + [`@ai-sdk/openai`](https://www.npmjs.com/package/@ai-sdk/openai) (Apache-2.0) — not mandatory; the same can be done with the existing `openai` package. Add only if you want `generateObject`, streaming later, and cleaner step helpers.

**Tradeoff:** Wall-clock time may **increase** with sequential steps; mitigate with **smaller** prompts, **no** huge `core_tools` blob in every call (catalog in code + short tool list in prompt), and optional **caching** for repeated system strings.

## Phase 3 — Simplify `workflow_graph` contract for the model

- **Server normalization:** Before/after Zod, set every node `position` to `{ x: 0, y: 0 }` (or make `position` optional in schema and default in code) so the model does not need spatial reasoning.
- Update [`BLUEPRINT_JSON_SCHEMA`](lib/openai.ts) and [`workflowNodeSchema`](lib/schemas/blueprint.ts) to match (optional `position` with default, or keep required but document “always zeros”).
- Trim prompt sections that describe **x/y layout** in [`SYSTEM_PROMPT`](lib/openai.ts) (lines around node positioning) — the UI already layouts via Dagre in [`WorkflowDiagram.tsx`](components/WorkflowDiagram.tsx).

**Note:** `elkjs` is in [`package.json`](package.json) but unused in TS sources today; **no need to add** unless you hit Dagre limits on complex parallel graphs. Prefer staying on Dagre until a concrete layout gap appears.

## Phase 4 — Zod: cross-section invariants and typed scratchpad

- Add **`ProjectPlan` schema** (Zod) and optionally include `_tool_audit_scratchpad` only if you still want an LLM “thinking” block with **strict** types (use `.strict()` on the part you care about).
- Implement **`superRefine`** on the **assembled** result (or per-step):
  - Every `role: "tool"` node matches an entry in the **resolved** ProjectPlan tool set (catalog ids + custom tools: compare by stable id or normalized `name` / label rules). See **Implementation guardrails §4** for the merged notion of “allowed stack,” not a single string id list only.
  - Edge rules already partially enforced; extend if needed for “every stack tool has ≥1 dependency edge” (or accept `repairWorkflowGraph` as today).
- Avoid relying on **regex of markdown** for tool names unless necessary; prefer **structure-first** (injected stack block) to eliminate entire classes of mismatch.

**Dependencies:** existing `zod` only.

## Phase 5 — Docs, examples, and developer experience

- Update [`docs/few_shot_examples.md`](docs/few_shot_examples.md) to reflect **multi-step outputs** or the final assembled shape (per your report’s “Alignment of Truths”).
- Add a short **internal** doc (only if you want) describing pipeline steps and failure codes — per user rules, do not add unsolicited markdown unless the team wants it; alternatively keep comments in the orchestrator.

## Phase 6 — Tests and CI (scalability and regression)

- Add **Vitest** (MIT) as a dev dependency.
- Tests for: catalog resolver (aliases, category lock), `repairWorkflowGraph`, optional `normalize` for graph, and **golden** JSON fixtures for “valid assembled blueprint.”
- Run `vitest` in CI if/when you add a GitHub Action (optional in first pass).

## Phase 7 — UX (after pipeline is stable)

- **Phased loading** in the client: e.g. show “Planning stack… → Writing report… → Drawing workflow…” if the API returns partial progress (requires **streaming** or **multi-request** / job id pattern). Simpler win: keep single user-facing request but return only when all steps complete, and add **indeterminate** step labels that match server phases via `Server-Timing` or a `phase` field in a **future** streaming endpoint.
- Optional: use AI SDK **streaming** for `breakdown_markdown` to improve **perceived** latency (one long step only).

## What this fixes vs. what remains

| Area | Expected improvement |
|------|----------------------|
| Categorization / smuggling | Code-owned categories; resolver is source of truth |
| Specialized tools (outside catalog) | Step A **union** (§4); templated pricing + advisory; not a dead-end enum |
| Diagram logic | Smaller, targeted prompts; no fake x/y; existing Dagre + repair |
| Cross-section consistency | `ProjectPlan` + Zod invariants + templating where possible |
| “Dynamic” reasoning | Preserved in narrative step; **rules** in code |
| Edge cases | Retry + tests; not 100% elimination |

## Execution order (recommended)

1. Catalog + resolver (Phase 1) and wire **normalization** after current single call.
2. Simplify graph `position` + prompt trim (Phase 3) — quick win, aligns with real UI behavior.
3. Zod invariants and optional retry (Phase 4, partial) on current single call.
4. Split pipeline (Phase 2) and fold scratchpad into typed plan.
5. Vitest (Phase 6) + docs (Phase 5) + UX (Phase 7) as follow-ups.

This ordering **de-risks** by hardening data and validation **before** you pay the complexity cost of multiple API calls.

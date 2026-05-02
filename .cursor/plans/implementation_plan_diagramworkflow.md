# Dynamic Workflow Engine — Implementation Plan (single source of truth)

This document is the authoritative spec for overhauling workflow diagram generation so it is deterministic, aligned with the canonical tool stack and user prompt, and **non-breaking** for saved blueprints and API consumers.

---

## How to use this doc

- Implement in **phases**; do not ship architect-rule or catalog payload changes in the same PR as the core diagram pipeline unless explicitly scoped.
- Before every merge, complete the **Alignment checklist** (§8).
- **Persisted `workflow_json`** must always match [`WorkflowGraph`](../../lib/types.ts): `nodes[]` + `edges[]` only (after server processing).

---

## 1. Goals and non-goals

**Goals**

- Deterministic tool-to-step mapping aligned with [`canonical_stack`](../../lib/schemas/project-plan.ts) and user intent.
- Step B narrative and Step C diagram share one ordered primary sequence (`workflow_plan`).
- Fix [`alignWorkflowToolLabelsToCanonicalStack`](../../lib/workflow-normalize.ts) **scrambling** (no sort-by-node-id relabel; match by resolved stack keys).
- Raise graph caps in a **coordinated** way (no silent injection skips in [`workflow-normalize.ts`](../../lib/workflow-normalize.ts)).

**Non-goals (defer or separate PR)**

- **Architect-rules dedup** by `capabilities` intersection (or other stack semantics) in the same rollout as the diagram engine — high blast radius on stack, costs, and markdown. Track as **Phase 3 (optional)** with its own design note and tests.
- **Heavy `canonical_stack` enrichment** (embedding full `category` / `capabilities` in every LLM message) without a **server-only** vs **LLM-facing** split — risks context bloat and schema drift.

---

## 2. Non-breaking storage contract (critical)

> **Persisted and API-facing shape must remain** the existing [`WorkflowGraph`](../../lib/types.ts): `nodes[]` + `edges[]` (what [`blueprintSchema`](../../lib/schemas/blueprint.ts) expects for `workflow_json`). **No breaking changes** to saved blueprint JSON for existing clients; older stored graphs must still render in [`WorkflowDiagram`](../../components/WorkflowDiagram.tsx).

**Intermediate model output**

- Step C may emit **`tools_used`** on **primary** nodes (nested tool references + slots) as an **intermediate** representation.
- The server **`compileToolsUsed`** expands that into:
  - one **`role: "tool"`** node per referenced stack tool (or per multiset rule you define),
  - **`kind: "dependency"`** edges (tool → primary) with correct `dependency_slot`,
  - existing **`kind: "flow"`** edges between primaries (from the model or from deterministic defaults).
- **`tools_used` must be stripped** from node payloads before the graph is validated as final and before persistence. Final nodes must conform to [`workflowNodeSchema`](../../lib/schemas/blueprint.ts) (no extra keys unless you explicitly `.passthrough()` and strip in code — prefer strip for a stable contract).

**Why this matters:** [`workflowNodeSchema`](../../lib/schemas/blueprint.ts) today is a fixed object. Validating **intermediate** JSON with the same schema as **final** will fail unless you introduce a **separate** intermediate Zod schema or a preprocess step (see §5.1).

---

## 3. Identifier and slot rules

**`tools_used` entries** must use the **same identity** as the canonical stack:

- **Catalog tools:** catalog **`id`** (e.g. `clerk`, `supabase`). Not `displayName`, not pseudo-ids like `tool_clerk`.
- **Custom stack tools:** **`name`** exactly as in the custom tool object in the stack.

**`slot`** must be one of [`WORKFLOW_DEPENDENCY_SLOT_JSON_ENUM`](../../lib/workflow-contract.ts) (`auth`, `payment`, `model`, `storage`, …).

**Intermediate JSON examples (illustrative — align field names with `PIPELINE_STEP_C_JSON_SCHEMA` when implemented):**

Catalog tool:

```json
"tools_used": [
  { "catalog_id": "clerk", "slot": "auth" }
]
```

Custom tool (same array on a primary; one of `catalog_id` **or** `custom_name`, never both):

```json
"tools_used": [
  { "custom_name": "My Internal API", "slot": "integration" }
]
```

Pick **one** discriminated convention in schema + prompts (`catalog_id` | `custom_name` or unified `stack_ref`) and use it in **`buildStepCUserMessage`** / **`TOOL_NODE_LABELS`** rules consistently.

---

## 4. Step B `workflow_plan` contract

**Purpose:** Keep execution narrative and diagram primary sequence in sync; stop Step C from inventing unrelated steps.

**Shape**

- `workflow_plan: { id: string; title: string; intent?: string }[]` — ordered **primary steps only** (no tools embedded).

**Fallback**

- If `workflow_plan` is missing or fails Zod: Step C uses a **deterministic minimal plan** from `primary_goal` + lightweight keyword rules (or the current free-form behavior behind a flag) so **`OUTPUT_INVALID` / 422** does not spike.

---

## 5. Step C pipeline flow

```mermaid
sequenceDiagram
  participant B as StepB
  participant C as StepC_LLM
  participant N as normalizeWorkflowGraphEdges
  participant X as compileToolsUsed
  participant Z as workflowGraphSchema
  participant P as split_pipeline_merge
  participant A as API_route

  B->>C: workflow_plan plus canonical_stack
  C->>N: raw StepC JSON
  N->>X: normalized intermediate graph
  X->>Z: final WorkflowGraph
  Z->>P: merged TechBlueprintResponse
  P->>A: workflow_graph plus rawForAlignment
  Note over A: alignWorkflowToolLabelsToCanonicalStack then validateStep4 then repairWorkflowGraph
```

**Where code runs**

- **`compileToolsUsed`:** [`lib/pipeline/generate-blueprint.ts`](../../lib/pipeline/generate-blueprint.ts) — after [`normalizeWorkflowGraphEdges`](../../lib/pipeline/generate-blueprint.ts), **before** validating Step C output with [`workflowGraphSchema`](../../lib/schemas/blueprint.ts) / `pipelineStepCResponseSchema` on the **final** graph.
- **Zod `workflowGraphSchema`:** applies only to the **compiled** graph (nodes + edges only, no `tools_used` on stored nodes).

### 5.1 Two-layer validation (do not skip)

1. **Intermediate parse (optional):** `stepCIntermediateSchema` — allows `tools_used` on primaries, may allow partial tool nodes or none depending on design. Use **OpenAI `PIPELINE_STEP_C_JSON_SCHEMA`** for this shape.
2. **Compile:** `compileToolsUsed(intermediate, canonical_stack, workflow_plan)` → `WorkflowGraph`.
3. **Final parse:** existing `workflowGraphSchema` + edge/node caps.

Document the chosen intermediate shape in **one** place: [`response-schemas.ts`](../../lib/pipeline/response-schemas.ts) and matching prompts in [`prompts.ts`](../../lib/pipeline/prompts.ts).

### 5.2 API route ([`app/api/generate/route.ts`](../../app/api/generate/route.ts))

The HTTP handler receives a **final** `workflow_graph` from the split pipeline. Order remains:

1. `alignWorkflowToolLabelsToCanonicalStack`
2. `validateStep4WorkflowToolAlignment`
3. `zeroWorkflowNodePositions(repairWorkflowGraph(...))`

**Compile runs only inside the pipeline**, never after alignment. The graph entering alignment must already be a normal `WorkflowGraph` (tool nodes + edges) so alignment can key by **resolved catalog id / custom name** without inventing structure from `tools_used`.

---

## 6. Coordinated graph limits

When raising caps (target: **nodes 50**, **edges 75** — adjust if product needs different numbers), update **every** reference together:

- [`lib/schemas/blueprint.ts`](../../lib/schemas/blueprint.ts) — `workflowGraphSchema` `nodes.max`, `edges.max`
- [`lib/pipeline/prompts.ts`](../../lib/pipeline/prompts.ts) — Step C copy (remove stale “25 / 40” if present)
- [`lib/workflow-normalize.ts`](../../lib/workflow-normalize.ts) — `MAX_NODES` (currently hardcoded `25`)
- [`lib/workflow-repair.ts`](../../lib/workflow-repair.ts) — `MAX_GRAPH_EDGES` must stay **≤** Zod `edges.max` **after** repair injections; re-check when compile adds many dependency edges
- [`lib/pipeline/response-schemas.ts`](../../lib/pipeline/response-schemas.ts) — optional `maxItems` on `nodes` / `edges` for parity with Zod (**verify** your OpenAI structured-output path accepts these constraints)
- Tests: [`tests/workflow-repair.test.ts`](../../tests/workflow-repair.test.ts), [`tests/blueprint-schema.golden.test.ts`](../../tests/blueprint-schema.golden.test.ts)

**Edge budget note:** `edges.max` must cover **flow** edges + **dependency** edges + repair slack. Re-run worst-case math after raising tool counts.

---

## 7. Implementation phases (file-level)

### Phase 1 — Core pipeline + alignment (required)

| Area | Action |
|------|--------|
| [`response-schemas.ts`](../../lib/pipeline/response-schemas.ts) | Step B: add `workflow_plan`. Step C: intermediate schema with `tools_used`; final graph still validated by existing Zod after compile. |
| [`prompts.ts`](../../lib/pipeline/prompts.ts) | Step B/C instructions: `workflow_plan` usage; tool ids = catalog id / custom name; slots enum; decision `flow` edge labels. |
| [`generate-blueprint.ts`](../../lib/pipeline/generate-blueprint.ts) | Thread `workflow_plan` into Step C user message; implement `compileToolsUsed`; validate final graph with `workflowGraphSchema`. |
| [`workflow-normalize.ts`](../../lib/workflow-normalize.ts) | Replace sort-by-id relabel with **keyed** matching; smarter injection target than `primaryNodes[0]` where possible; bump `MAX_NODES` with Zod. |
| [`validate-step4-graph.ts`](../../lib/catalog/validate-step4-graph.ts) | Optional `strictToolCoverage`: eventually require **exact multiset** match of tool nodes vs stack (migrate from “subset ok” + warn). |

### Phase 2 — UI (can ship after Phase 1 or in parallel)

| Area | Action |
|------|--------|
| [`WorkflowDiagram`](../../components/WorkflowDiagram.tsx) | Surface `WorkflowEdge.label` on **flow** edges for decision branches; optional `smoothstep`; tune Dagre sizes. |
| `components/workflow/WorkflowDecisionNode.tsx` | New diamond node type; register in `nodeTypes`; set Dagre height/width for decision vs rectangle. |

**Types:** [`WorkflowEdge`](../../lib/types.ts) already includes `label?: string | null` — do **not** duplicate; ensure UI renders it.

### Phase 3 — Optional / separate PRs

- **Catalog pass-through:** enrich stack for **server-only** repair (`pickFallbackPrimary`) from catalog metadata without bloating Step B/C JSON — design explicit “LLM stack” vs “enriched stack” types.
- **Architect-rules:** dedup by capabilities — separate spec + tests; do not bundle with Phase 1 unless required.

---

## 8. Alignment checklist (pre-merge)

Implementer must confirm:

- [ ] Step B schema, prompt, and any parser agree on `workflow_plan` shape and fallback.
- [ ] Step C: **OpenAI JSON schema** = **intermediate** shape (incl. `tools_used`); **Zod `workflowGraphSchema`** = **compiled** shape only.
- [ ] `TOOL_NODE_LABELS` / `buildStepCUserMessage` / `tools_used` use **identical** id rules (catalog `id` vs `custom_name`).
- [ ] **Compile** runs in [`generate-blueprint.ts`](../../lib/pipeline/generate-blueprint.ts) **before** final Zod parse; **API** still runs align → validate step4 → repair on **final** graph.
- [ ] Caps synchronized: prompts, Zod, `workflow-normalize`, `workflow-repair`, optional `response-schemas` `maxItems`, tests.
- [ ] [`lib/openai.ts`](../../lib/openai.ts) legacy docs/schema mentions updated if still used for parity or onboarding.
- [ ] Old saved blueprints (pre-change) still load and render.

---

## 9. Verification and rollback

**Automated**

- Unit tests: `compileToolsUsed` — every stack tool appears exactly once (per chosen multiset rules); all edges reference existing nodes; slots ∈ enum; no `tools_used` on final nodes.
- Integration: malformed intermediate → compile + align recover or clean failure.
- Golden: update [`blueprint-schema.golden.test.ts`](../../tests/blueprint-schema.golden.test.ts) if graph size/shape expectations change.

**Manual**

- Complex SaaS prompt: full tool coverage, decision labels visible, layout readable at >25 nodes.
- Regression: load oldest sample blueprint from storage.

**Rollback**

- Feature-flag intermediate format (`usesToolsUsed`) or maintain a single-commit revert path until stable.

---

## Document history

- Consolidates prior drafts; adds **two-layer Zod**, **custom tool example**, **pipeline vs API** clarity, **edge budget** and **`maxItems`** caveats, and **Phase 3** split to avoid breaking the app via bundled architect-rule changes.

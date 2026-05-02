---
name: Robust Prompt Handling
overview: Harden blueprint generation to tolerate real-world messy prompts (unknown tool names, overlaps, large tool lists, typos) while preserving current split-pipeline behavior and preventing regressions.
todos:
  - id: design-normalization-layer
    content: Design canonical stack normalization pipeline and resolution order with strict fallback rules.
    status: completed
  - id: implement-stepa-resilience
    content: Integrate normalization and targeted Step A repair retry into split pipeline without changing API response contract.
    status: completed
  - id: expand-search-aliases
    content: Add alias/synonym handling in tool retrieval to tolerate real-world naming and typos.
    status: completed
  - id: add-resilience-tests
    content: Add resilience-focused tests for unknown/overlapping/large/no-tool prompts and keep existing rule tests green.
    status: completed
  - id: verify-non-regression
    content: Run typecheck/tests and verify no behavioral regression in existing flow, sections, and advisory formatting.
    status: completed
isProject: false
---

# Robust Real-World Prompt Handling Plan

## Goal
Make in-scope user prompts resilient by normalizing noisy tool requests before strict validation, while preserving current output quality, rules behavior, and existing pipeline contracts.

## Current Risk Points
- Strict catalog-id validation fails early when Step A outputs unknown IDs (`Unknown catalog tool id`).
- No dedicated recovery layer between raw Step A output and strict schema enforcement.
- Pipeline retries rely mainly on temperature changes; they do not perform targeted semantic repair.
- Scope classification is prompt-defined but not yet formalized into a deterministic test matrix.

## Implementation Strategy (Safe, Backward-Compatible)

### 1) Introduce a pre-validation normalization layer
- Add a server-side canonicalization module to transform raw Step A `canonical_stack` into valid entries before final strict parse.
- Resolution order:
  1. Exact catalog ID match
  2. Alias/normalized token match (kebab, spacing, punctuation)
  3. High-confidence fuzzy match to catalog IDs
  4. Fall back to custom tool object (`is_custom: true`) when unresolved
- Keep a structured change log (`normalized`, `mapped`, `custom_fallback`, `dropped`) for traceability.

Primary files:
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/generate-blueprint.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/generate-blueprint.ts)
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/schemas/project-plan.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/schemas/project-plan.ts)
- New module (proposed): [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/catalog/normalize-stack.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/catalog/normalize-stack.ts)

### 2) Add targeted repair retry (not only temperature retry)
- On Step A parse failure, run one repair pass with compact error hints:
  - invalid IDs, expected canonical format, known candidate list
- Keep max retry count bounded to avoid latency explosion.
- Preserve current retry behavior as fallback.

Primary files:
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/generate-blueprint.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/generate-blueprint.ts)
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/prompts.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/prompts.ts)

### 3) Make tool extraction resilient to messy user text
- Expand synonym/alias matching for common vendor spelling variants (e.g., `lemon squeezey` -> `lemon-squeezy`).
- Keep Fuse retrieval in place, but add a lightweight alias dictionary and normalization pass before ranking.
- Keep candidate cap and core-padding to preserve token bounds.
- Add confidence thresholds and ambiguity policy:
  - High confidence -> auto-map to catalog tool
  - Medium confidence (ambiguous) -> deterministic tie-break + trace note
  - Low confidence -> custom tool fallback (never hard-fail just for unknown vendor names)

Primary files:
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/catalog/search.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/catalog/search.ts)
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/catalog/data.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/catalog/data.ts) (optional alias metadata)

### 4) Preserve and formalize deterministic rule execution
- Keep current architect rule order exactly as-is to avoid behavior drift.
- Run rules only after normalized stack is valid.
- Ensure explainability output includes normalization-origin notes when relevant.

Primary files:
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/architect-rules.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/architect-rules.ts)
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/generate-blueprint.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/generate-blueprint.ts)

### 5) Add non-breaking guardrails and observability
- Add structured warning logs for normalization/repair outcomes (not user-facing).
- Keep existing `OUTPUT_INVALID` response contract intact.
- Add metrics fields (counts of repaired IDs, custom fallbacks) for tuning without breaking API schema.
- Add quality KPIs for rollout:
  - unknown-tool mention rate
  - auto-map success rate
  - ambiguity rate
  - custom-fallback rate
  - in-scope `OUTPUT_INVALID` rate

Primary files:
- [c:/Users/hizki/Desktop/tech-blueprint-architect/app/api/generate/route.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/app/api/generate/route.ts)
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/generate-blueprint.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/generate-blueprint.ts)

## Test & Rollout Plan

### Test coverage additions
- Extend unit tests for:
  - unknown tool names -> mapped ID
  - typo variants -> mapped ID
  - overlapping tools -> dedup + valid advisory
  - 20+ tools prompt -> stable normalization
  - no tools mentioned -> reasonable baseline stack
  - unresolved tools -> custom fallback entry
  - contradictory tool requests -> deterministic output + trace
  - ambiguous vendor strings -> deterministic tie-break or custom fallback
- Add scope classification tests:
  - in-scope product prompts (no vendor names, many vendor names, noisy text)
  - out-of-scope prompts (hardware-only, non-software topics, web3/native-only exclusions per policy)
- Keep existing architect rule tests unchanged and passing.

Primary test files:
- [c:/Users/hizki/Desktop/tech-blueprint-architect/tests/architect-rules.test.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/tests/architect-rules.test.ts)
- New tests (proposed):
  - [c:/Users/hizki/Desktop/tech-blueprint-architect/tests/normalize-stack.test.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/tests/normalize-stack.test.ts)
  - [c:/Users/hizki/Desktop/tech-blueprint-architect/tests/generate-blueprint.resilience.test.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/tests/generate-blueprint.resilience.test.ts)

### Safety gates
- Must pass:
  - `npx tsc --noEmit`
  - resilience tests
  - existing architect rules tests
- No schema contract breaks in API response.
- No change in financial/docs assembly behavior for existing valid prompts.

## Sequence (Low Risk)
1. Build normalization module + tests (isolated)
2. Wire into Step A flow behind compatibility-safe branch
3. Add targeted repair retry
4. Add alias/synonym enhancements in search
5. Add deterministic scope classifier test matrix + ambiguity policy enforcement
6. Add logging/metrics + full regression run

## Scope Policy (Explicit)
- In-scope (accept): web apps, SaaS, automations, AI workflows, internal tools.
- Out-of-scope (reject): pure non-software requests, hardware/IoT-only builds, web3-only architectures, native-mobile-only requests (as currently defined by Step A policy).
- Borderline policy:
  - If prompt contains an in-scope software goal plus noisy/off-topic extras, accept and ignore irrelevant parts.
  - Reject only when the primary request is clearly out of scope.

## Definition of Done (Pass/Fail)
- Reliability
  - In-scope prompts with unknown/typo/overlapping tools produce valid outputs without `OUTPUT_INVALID` caused by unknown IDs alone.
  - Unknown tools do not crash generation; they resolve via map or custom fallback.
- Determinism
  - Ambiguous mappings follow documented policy and produce stable results for identical inputs.
  - Rule order remains unchanged and test-covered.
- Backward compatibility
  - Existing passing scenarios keep equivalent behavior (financial forecast assembly, docs section, advisory structure).
  - No API schema changes for successful response shape.
- Quality gates
  - `npx tsc --noEmit` passes
  - Existing tests pass
  - New resilience + scope tests pass
  - In-scope `OUTPUT_INVALID` rate decreases versus baseline

## Success Criteria
- In-scope messy prompts no longer fail due to unknown IDs alone.
- `OUTPUT_INVALID` rate drops for valid product-scope prompts with noisy tool lists.
- Existing successful prompts still produce equivalent outputs (no regressions in sections, metrics, or advisory contracts).
- Rule engine remains deterministic and explainable.
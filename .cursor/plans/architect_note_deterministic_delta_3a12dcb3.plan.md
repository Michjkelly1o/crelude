---
name: Architect Note Deterministic Delta
overview: Implement a deterministic-first Architect's Note that only appears when final stack differs from user intent, with optional AI polish layered on top. The note will clearly show requested vs recommended tools, added/removed/changed items, and rule-based reasons.
todos:
  - id: define-delta-types
    content: Define typed stack-delta payload in architect rules output.
    status: completed
  - id: compose-deterministic-note
    content: Implement deterministic Architect's Note composer with no-delta hide behavior.
    status: completed
  - id: wire-pipeline
    content: Integrate deterministic note generation into split pipeline and preserve current API contract.
    status: completed
  - id: optional-ai-polish
    content: Add optional AI polish path with conflict guard and deterministic fallback.
    status: completed
  - id: ui-rendering
    content: Render sectioned Architect's Note in TextBlueprint with clean markdown and readability.
    status: completed
  - id: test-coverage
    content: Add tests for no-delta, dedupe, additions, replacements, and deterministic precedence.
    status: completed
isProject: false
---

# Architect's Note Deterministic-Delta Plan

## Goal
Make Architect's Note fully explain stack deltas in a user-trustworthy way: show what user asked for, what the app recommends, what changed, and why. Show no note when there is no meaningful delta.

## Scope Decisions (confirmed)
- Strategy: deterministic core + optional AI tone polish.
- Show sections only when delta exists:
  - Requested tools (normalized)
  - Recommended/final stack
  - Kept tools
  - Changed/Removed tools
  - Added tools
  - Rule-based reasons
- Hide Architect's Note entirely when final stack matches requested intent.

## Implementation Steps

### 1) Add a structured stack-delta model from rule evaluation
- Extend the architect rules output to include machine-readable change events, not just flag strings.
- Add a typed payload with explicit fields (requested/final/kept/added/removed/replaced + reason codes + rule id).
- Keep existing `flags` output for backward compatibility during transition.

Primary file:
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/architect-rules.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/architect-rules.ts)

### 2) Build deterministic Architect's Note composer
- Create a formatter that builds user-facing sections from the structured delta payload.
- Ensure text is plain, stable, and markdown-safe (no noisy formatting artifacts).
- Add hide logic: return `null` when there is no effective delta.

Primary files:
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/architect-rules.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/architect-rules.ts)
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/generate-blueprint.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/generate-blueprint.ts)

### 3) Layer optional AI polish safely
- Keep deterministic note as source of truth.
- Optionally ask Step B for a short polish paragraph, but only attach it if it does not contradict deterministic sections.
- If missing/invalid/conflicting, fallback to deterministic-only output.

Primary files:
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/prompts.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/prompts.ts)
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/generate-blueprint.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/generate-blueprint.ts)
- [c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/response-schemas.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/lib/pipeline/response-schemas.ts)

### 4) Render note sections clearly in UI
- Update Architect's Note UI to render sectioned content consistently.
- Preserve readability for long lists and ensure no note block is shown on no-delta outputs.

Primary file:
- [c:/Users/hizki/Desktop/tech-blueprint-architect/components/TextBlueprint.tsx](c:/Users/hizki/Desktop/tech-blueprint-architect/components/TextBlueprint.tsx)

### 5) Add tests for trust-critical behaviors
- Add/extend tests to verify:
  - no-delta => no Architect's Note
  - overlap/dedupe => requested/final/kept/removed/reason rendered correctly
  - infra additions => added section + rule reason
  - compatibility/cost swaps => changed/replaced reasons
  - AI polish never overrides deterministic truth

Primary files:
- [c:/Users/hizki/Desktop/tech-blueprint-architect/tests/architect-rules.test.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/tests/architect-rules.test.ts)
- [c:/Users/hizki/Desktop/tech-blueprint-architect/tests/blueprint-schema.golden.test.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/tests/blueprint-schema.golden.test.ts)
- Proposed: [c:/Users/hizki/Desktop/tech-blueprint-architect/tests/architect-note.delta.test.ts](c:/Users/hizki/Desktop/tech-blueprint-architect/tests/architect-note.delta.test.ts)

## Data Flow (target)
```mermaid
flowchart TD
  userPrompt[UserPrompt] --> stepA[StepACanonicalStack]
  stepA --> rules[EvaluateArchitectRules]
  rules --> delta[StackDeltaPayload]
  delta --> detNote[DeterministicNoteComposer]
  detNote --> gate{DeltaExists}
  gate -->|No| noteNull[ArchitectNoteNull]
  gate -->|Yes| aiPolish[OptionalAIPolish]
  aiPolish --> merge[ConsistencyGuardMerge]
  merge --> finalNote[ArchitectNoteForUI]
```

## Acceptance Criteria
- Architect's Note appears only when final stack meaningfully differs from user-requested stack.
- Note always includes requested vs recommended and explicit change reasons for rule-triggered adjustments.
- No contradictory wording between deterministic delta and optional AI polish.
- Existing pipeline contracts remain intact (`TechBlueprintResponse` shape unchanged).
- Tests cover dedupe, additions, replacements, and no-delta behavior.

## Risks and Mitigations
- Risk: increased complexity in rule output.
  - Mitigation: keep `flags` during migration; add typed delta alongside.
- Risk: AI polish reintroduces inconsistency.
  - Mitigation: deterministic block remains authoritative; strict discard-on-conflict.
- Risk: UI verbosity for large stacks.
  - Mitigation: concise bullets with capped list previews and expandable details if needed.
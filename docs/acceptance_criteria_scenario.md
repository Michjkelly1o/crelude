# Architect Rules Acceptance Criteria & Scenarios

## A) Global Acceptance Criteria

1. Advisory Output Quality
- No raw JSON arrays/brackets in architect note.
- Must explain only actual applied changes.
- If no changes, advisory is `null`.

2. Determinism
- Same input + same catalog => same final stack + same flags.

3. Rule Ordering
- Execution order is fixed and test-covered.

4. Safety
- Adding a new tool with valid metadata does not crash rules.
- Missing optional metadata skips relevant rule safely.

5. Backward Compatibility
- Existing successful generation still returns valid schema.
- No regression in hero metrics computation.

---

## B) Scenario Tests

## Scenario 1: Redundancy
Input stack has two auth tools.
Expected:
- One kept, one dropped.
- `DEDUPLICATED` flag exists.
- Advisory includes Kept/Omitted/Rationale format.

## Scenario 2: Missing Infrastructure
Input includes media-processing tool, no object-storage.
Expected:
- Object storage injected.
- `MISSING_INFRASTRUCTURE` flag exists.
- Advisory explains why added.

## Scenario 3: Cost Optimization (MVP)
Input scope is MVP, includes expensive non-zero-min tool with free alternative in same category.
Expected:
- Swap occurs.
- `COST_OPTIMIZED` flag exists.
- Total fixed MVP cost does not increase.

## Scenario 4: Compatibility
Input includes conflicting db paradigms under rulebook policy.
Expected:
- Conflict resolved predictably.
- `COMPATIBILITY_FIX` flag exists.

## Scenario 5: Multi-rule
Input triggers redundancy + infra + cost.
Expected:
- All applicable flags emitted.
- Advisory reflects all applied adjustments without duplication.

## Scenario 6: No Changes
Input already optimal under current rulebook.
Expected:
- No flags.
- Advisory is null.

---

## C) Non-Regression Checklist

- Step B schema includes `architect_advisory`.
- Advisory is always string or null.
- Financial forecast and docs rendering unaffected.
- Workflow graph generation still passes validation.
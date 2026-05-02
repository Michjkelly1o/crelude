# Architect Taxonomy & Rulebook

## 1) Canonical Metadata Model

Each catalog tool must include:

- `capabilities: string[]` (deterministic technical facts)
- `ruleProfiles: string[]` (policy/strategy labels)
- Existing fields: `category`, `estimatedCost`, `tags`, `purpose`, `bestFor`

### 1.1 Capability Vocabulary (Canonical)
Use only these values (expand intentionally):
- Storage/Data: `object-storage`, `sql-db`, `nosql-db`, `vector-db`, `cache-db`
- Infra/Runtime: `serverless-hosting`, `static-hosting`, `container-hosting`, `serverless-compute`
- App Core: `frontend-framework`, `api-framework`, `backend-framework`, `workflow-builder`
- Auth/Payments: `auth-managed`, `auth-self-hosted`, `payment-gateway`, `subscription-billing`, `merchant-of-record`
- AI/Media: `text-generation`, `multimodal-inference`, `model-hosting`, `video-hosting`, `media-processing`, `image-generation`, `audio-generation`
- Messaging: `transactional-email`, `sms-messaging`, `voice-calling`
- UI/Builder: `ui-components`, `visual-site-builder`, `full-stack-no-code`

### 1.2 Rule Profile Vocabulary (Canonical)
Use only these values:
- `mvp-friendly`
- `rapid-prototyping`
- `cost-optimized`
- `performance-critical`
- `enterprise-ready`
- `requires-dev-ops`
- `ai-focused`
- `media-heavy`
- `no-code-friendly`
- `saas-focused`
- `marketing-focused`
- `developer-focused`
- `open-source-friendly`
- `global-compliance`
- `creative-focused`

### 1.3 Tag Policy
- `tags` are for fuzzy search UX (user language).
- `capabilities/ruleProfiles` are for deterministic rule execution.
- Do not rely on free-form `tags` inside architect rules.

---

## 2) Rule Execution Order (Deterministic)

Rules run in this exact order:

1. Redundancy Check
2. Missing Infrastructure Check
3. Compatibility Check
4. Cost Optimization Check
5. Final Dedup/Normalization Pass

If multiple rules touch same category:
- Higher-priority rule wins based on above order.
- If still tied: keep user-requested tool > core tier > lowest `estimatedCost.min`.

---

## 3) Rule Definitions

## 3.1 Redundancy Check
Trigger:
- Multiple tools in same macro category where duplicates are not explicitly allowed.

Action:
- Keep best candidate using tie-breakers.
- Drop others.
- Emit flag: `DEDUPLICATED: Kept: ... Omitted: ...`

## 3.2 Missing Infrastructure Check
Dependency Rules:
- If any tool has capability `media-processing` or `video-hosting`,
  stack must include at least one `object-storage`.
- If missing, inject default fallback tool (current default: `cloudflare-r2`).
- Emit flag: `MISSING_INFRASTRUCTURE: Added ... for ...`

## 3.3 Compatibility Check
Conflict Rules:
- Within data layer, avoid incompatible mixed paradigms unless explicitly allowed.
- Example default: do not mix `sql-db` and `nosql-db` for MVP unless user strongly requests both.

Action:
- Keep higher-priority candidate and remove conflicting candidate.
- Emit flag: `COMPATIBILITY_FIX: Standardized on ... over ...`

## 3.4 Cost Optimization Check
Trigger:
- Lean scope (e.g., MVP/personal/low-budget)
- Tool in stack has `estimatedCost.min > BASELINE_MVP_MIN_COST`

Action:
- Replace with same-category alternative where `estimatedCost.min == 0` and capability coverage is acceptable.
- Emit flag: `COST_OPTIMIZED: Swapped ... for ...`

---

## 4) Explainability Contract

Every rule must produce machine flag + human rationale source:
- `ruleId`
- `triggered`
- `beforeStack`
- `afterStack`
- `changes[]` (added/removed/swapped)
- `reason`

Architect note is generated from these flags only.
If no flags, advisory must be `null`.

---

## 5) Governance

- New tools must include valid `capabilities` and `ruleProfiles`.
- Unknown capability/profile values fail CI.
- Tag changes must not change rule outcomes.
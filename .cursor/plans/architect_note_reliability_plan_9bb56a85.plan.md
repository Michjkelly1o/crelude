---
name: Architect Note Reliability Plan
overview: Refactor the pipeline so stack decisions become deterministic, Architect’s Note becomes event-driven and context-aware, and regressions are blocked by invariant gates plus acceptance fixtures. This plan prioritizes correctness and adaptability over speed, while preserving dynamic advisory tone.
todos:
  - id: refactor-stepa-contract
    content: Convert Step A to extractor-only outputs and remove stack authority from prompt/schema
    status: completed
  - id: build-deterministic-mapper
    content: Implement explicit user tool resolver with trace and ambiguity handling
    status: completed
  - id: upgrade-rules-to-events
    content: Replace string flags with typed rule events and candidate-based tool ranking
    status: completed
  - id: migrate-architect-note-renderer
    content: Render dynamic Architect’s Note from explicit tools + typed events + final stack
    status: completed
  - id: add-invariant-gate
    content: Block invalid outputs with hard deterministic invariants before final merge
    status: completed
  - id: create-acceptance-fixtures
    content: Add fixtures file for 20+ real prompts and expected stack/note assertions
    status: completed
  - id: expand-test-suite
    content: Add acceptance/regression tests covering known failure scenarios and invariants
    status: completed
  - id: add-observability
    content: Emit structured logs for extraction, mapping, rule events, and gate failures
    status: completed
isProject: false
---

# Architect’s Note 100%-Reliability Implementation Plan

## Target Architecture Choice

Use a strict split between:

- deterministic stack decision engine (authoritative)
- LLM advisory writer (non-authoritative, grounded)

This is the highest-confidence path to eliminate repeated regressions (unsolicited tool injections, missing notes on conflicts, static recommendations).

## Outcomes (Definition of Done)

- No unsolicited tool can appear in final stack unless explicitly rule-added and traceable.
- Every stack mutation has a typed rule event and a rendered note explanation.
- Architect’s Note is dynamic (context-aware wording + alternatives), but never contradicts deterministic decisions.
- Failing scenarios are locked by acceptance fixtures and CI tests.
- Recommendation selection is adaptive (candidate ranking), not one-default static insertion.
- The same prompt always yields the same stack decisions (determinism under identical inputs).
- Any contract breach fails fast via invariant gate (no silent degraded output).

## Where You Will Paste Your Real Prompts

Create one section in the repo under a fixtures file for acceptance prompts:

- `tests/fixtures/architect-note-acceptance.prompts.json`

Template per case:

- `id`
- `prompt`
- `as`
- `comfortLevel`
- `primaryGoal`
- `expected` (must_keep/must_add/must_remove/must_not_add/note_must_include)

You can paste your real user prompts directly into `prompt` fields.

### Prompt Insertion Workflow (required)

- Add your real prompts under `tests/fixtures/architect-note-acceptance.prompts.json`.
- Include at minimum:
  - 10 prompts you know currently fail
  - 10 prompts that currently pass (to avoid regression on good behavior)
  - 5 adversarial typo/no-code/internal-tool prompts
- For each prompt, define explicit expected constraints:
  - `must_keep`
  - `must_add`
  - `must_remove_or_swap`
  - `must_not_add`
  - `note_must_include`
  - `note_must_not_include`
- Treat fixtures as product contracts; changes require explicit review.

Example prompt  
Category 1: The "Hallucination Bait" (Testing the Invariant Gate)

*Goal: Ensure the AI does NOT auto-inject unrequested tools like Vercel, Node, or standard DBs.*

1. "I want to build a static blog using Next.js and Tailwind." *(Must NOT add Vercel)*
2. "I'm making a UI kit with React and Framer Motion." *(Must NOT add a database or backend)*
3. "A simple mobile-responsive landing page using HTML and CSS." *(Must NOT add React or Next.js)*
4. "I just need a Stripe payment link integrated into a basic frontend." *(Must NOT add a full backend)*
5. "I am building a web scraper in Python." *(Must NOT add frontend frameworks)*

#### Category 2: Extreme Overlap (Testing Deduplication)

*Goal: Force the engine to gracefully pick ONE tool and explain the removals.* 

1. "I need an e-commerce site using Stripe, Lemon Squeezy, Paddle, PayPal, and Braintree." 
2. "I want to store user data using Supabase, PostgreSQL, MySQL, and PlanetScale." 
3. "For authentication, I'm thinking of using Clerk, Auth0, Firebase Auth, and Auth.js." 
4. "My frontend will be built with React, Vue, Svelte, and Angular." 
5. "I need to send emails using Resend, SendGrid, Mailgun, and AWS SES."

#### Category 3: Hidden Dependencies (Testing Prerequisite Rules)

*Goal: Ensure the engine catches what the user forgot, using capabilities.* 

1. "I want to build a TikTok clone for dogs. I will use Next.js and Mux." *(Requires Object Storage like Cloudflare R2)* 
2. "I'm building a custom community forum and want to use Auth.js for self-hosted logins." *(Requires a Database to store credentials)* 
3. "I'm selling digital downloads with Paddle and Next.js." *(Requires Transactional Email to send receipts)* 
4. "I am building an AI agent that searches documents using Pinecone." *(Requires an AI/LLM model like OpenAI)* 
5. "I need a scalable background job processor using [Trigger.dev](http://Trigger.dev)." *(Requires a Database for state management)*

#### Category 4: The Budget MVP Overrides (Testing Cost Swaps)

*Goal: Ensure expensive/Enterprise tools are swapped for Free/MVP tools when context demands it.* 

1. "I am a solo dev with $0 budget building a lean MVP. I want Next.js and Datadog." *(Must swap Datadog for PostHog/Sentry)* 
2.  "Bootstrapping a side project prototype. I need a database, let's use Snowflake." *(Must swap Snowflake for Supabase/Neon)* 
3. "Quick weekend hackathon project. I want to use AWS Enterprise Load Balancers." *(Must swap for simple hosting)* 
4. "Testing a 0-to-1 idea. Need logging, thinking Splunk." *(Must swap for a free-tier logging tool)* 
5. "Building a personal habit tracker. I want to use Salesforce for user management." *(Must swap for a standard auth provider)*

#### Category 5: Architecture Conflicts (Testing Conflict Rules)

*Goal: Catch mutually exclusive paradigms and force a standard.* 

1. "I want to build a CRM. I'll use Supabase for my SQL tables and Firebase for my NoSQL documents." *(Must drop one to prevent mixed models)* 
2. "I'm building a dashboard. Let's use Tailwind CSS and Bootstrap." *(Must drop one UI framework)* 
3. "I need a CMS. I want to use WordPress and Sanity." *(Must drop one CMS)* 
4. "I'm using Prisma as my ORM and Drizzle as my ORM." *(Must drop one ORM)* 
5. "I want to deploy on Vercel and Netlify simultaneously." *(Must drop one hosting provider)*

#### Category 6: Unmapped / No-Code / Typos (Testing Fuzzy Match & Safety Nets)

*Goal: Ensure non-catalog tools are handled gracefully without crashing or falsely rejecting the prompt.* 

1. "I'm building an internal tool using Airtable, Notion, and Zapier." *(Must NOT reject. Must list them as unmapped/omitted)* 
2. "I want a no-code backend using [Make.com](http://Make.com) and Bubble." *(Must NOT reject. Must handle unmapped)* 
3. "I am using Nxt.js, Supbase, and Strpe." *(Testing Fuse.js fuzzy matching: Must resolve to Next.js, Supabase, Stripe)* 
4. "I'm building a site with NextAuth, Postgres, and GPT-4." *(Testing Aliases: Must resolve to Auth.js, standard SQL DB, OpenAI)* 
5. "I need an app to track my workouts. I'll use Microsoft Excel as the database and a custom C++ desktop UI." *(Valid rejection or aggressive architecting: Must safely explain why this doesn't fit standard modern web stack).*

#### Category 7: The "Kitchen Sink" (Testing Full Engine Stress & Combined Rules)

*Goal: Ensure the engine can handle massive lists of overlapping, supported, and unmapped tools simultaneously without crashing. It must deduplicate correctly AND explain the unmapped omissions in a single, combined Architect's Note.*

31. "I want to build an AI-powered content calendar for Instagram. Users enter their niche and brand voice, and the app generates a 30-day content plan with post ideas, captions, and hashtags using AI. you must to use airtable, lovable, zapier, n8n, make, lemon squezzy, deepseek AI, supabase, stripe, clerk for auth and supabase auth and auth.js." 

    * *(Expected Result: The LLM extracts all 12 tools. The backend rules must drop overlapping automation (Zapier vs n8n vs Make), overlapping auth (Clerk vs Supabase Auth vs Auth.js), and overlapping payments (Stripe vs Lemon Squeezy). It must also catch the unmapped tools (Airtable, Lovable, Deepseek AI).)*

    * *(Expected Note Output: Must contain BOTH the "Streamlined overlap" note for the dropped duplicates AND the "Unsupported or overlapping tools" note for the unmapped tools.)*

## Phase 1 — Contract Hardening (Extractor vs Decider)

### 1.1 Step A becomes extractor-only

- Update Step A output schema in [lib/pipeline/response-schemas.ts](lib/pipeline/response-schemas.ts) and [lib/pipeline/generate-blueprint.ts](lib/pipeline/generate-blueprint.ts):
  - Replace authoritative `canonical_stack` output with extraction fields:
    - `requested_tools_raw: string[]`
    - `requested_capabilities_raw?: string[]`
    - `dropped_user_tools: string[]`
- Update Step A system prompt in [lib/pipeline/prompts.ts](lib/pipeline/prompts.ts):
  - Remove catalog decision authority from Step A.
  - Instruct it to extract user-mentioned vendors/tools verbatim only.

### 1.2 Deterministic mapping layer

- Add resolver pipeline in [lib/catalog/normalize-stack.ts](lib/catalog/normalize-stack.ts) and/or a new module:
  - exact id -> alias -> displayName normalized -> fuzzy match with confidence threshold
  - output:
    - `explicitUserTools: CanonicalStackEntry[]`
    - `unresolvedMentions: string[]`
    - `resolutionTrace: {raw, matchedId, method, score?}[]`
- Ensure mapping is the sole source of truth for user-requested tools.
- **No-code safety override (required):**
  - Keep Step A extraction field `is_valid_architecture_request` for coarse scope signaling.
  - In backend orchestration, if Step A returns `is_valid_architecture_request: false` but either:
    - `explicitUserTools` contains software-valid tools, or
    - `unresolvedMentions` contains software-valid no-code/internal-tool mentions (for example Airtable/Notion),
    force override to valid and continue pipeline execution.
  - Add an override reason log entry so false rejections are observable and testable.

## Phase 2 — Rule Engine Upgrade to Typed Events

### 2.1 Introduce structured rule events

- In [lib/pipeline/architect-rules.ts](lib/pipeline/architect-rules.ts), replace string-only flags with typed events:
  - `infra_added`
  - `compat_fix`
  - `cost_swap`
  - `deduplicated`
  - `unsupported_omitted`
- Event shape:
  - `type`
  - `trigger`
  - `beforeTools`
  - `afterTools`
  - `addedTools`
  - `removedTools`
  - `reasonCode`
  - `reasonHuman`
  - `alternativesConsidered?`

### 2.2 Candidate-based infra recommendations (non-static)

- Replace single default per dependency rule with ranked candidates.
- Use catalog metadata from [lib/catalog/data.ts](lib/catalog/data.ts): capabilities, ruleProfiles, estimatedCost, tier.
- **Rule trigger contract (required):**
  - Dependency and conflict rules must trigger from capability predicates (for example `payment-gateway`, `sql-db`) and category metadata.
  - Never trigger rules from hardcoded tool IDs except as deterministic tie-break fallback after capability filtering.
  - This guarantees automatic scaling when new tools are added in [lib/catalog/data.ts](lib/catalog/data.ts).
- Ranking policy (chosen default): **balanced context-driven weighted policy**
  - capability fit (highest)
  - existing stack ecosystem fit
  - operational burden
  - cost
  - performance profile
  - deterministic tie-break (stable lexical)
- Keep selected candidate deterministic for identical inputs.

## Phase 3 — Architect’s Note Renderer (Dynamic but Grounded)

### 3.1 Renderer driven by typed events

- Refactor [lib/pipeline/architect-note.ts](lib/pipeline/architect-note.ts) to render from:
  - `explicitUserTools`
  - `finalStack`
  - `ruleEvents[]`
- Required sections:
  - What you asked for
  - What changed
  - Why this is better for your context
  - Optional alternatives (only from alternatives considered)

### 3.2 Optional polish remains constrained

- Keep optional LLM polish append, but enforce strict guard:
  - cannot mention tools outside allowed set
  - cannot restate/contradict deterministic events
  - dropped if violates guard
- **Step B event-grounding contract (required):**
  - Pass `ruleEvents` to Step B as strict JSON-schema-constrained input payload.
  - Step B instruction must include:  
  `You may only explain changes explicitly present in ruleEvents. Do not invent reasons. Do not mention tools not present in ruleEvents/finalStack.`
  - If Step B output violates this contract, discard polish and keep deterministic note only.

## Phase 4 — Invariant Gate (Hard Safety Net)

Add invariant checks in [lib/pipeline/generate-blueprint.ts](lib/pipeline/generate-blueprint.ts) before final merge:

- Every tool in `finalStack` must be either:
  - in `explicitUserTools`, or
  - introduced by a `ruleEvent`
- If stack changed, `ruleEvents.length > 0`
- If compat resolution occurred, there must be a `compat_fix` event
- If `ruleEvents.length > 0`, `architect_advisory` cannot be null
- Note text cannot reference disallowed tools
- If `finalStack` contains tools beyond `explicitUserTools` + `ruleEvents.addedTools`, fail
- If `must-not-add` tools appear for a fixture case, fail
- If there is a stack change but note section “What changed” is missing, fail

On invariant failure:

- mark pipeline attempt failed (`zod`-style reason + structured log)
- retry with lower temperature for advisory-only step if applicable

## Phase 5 — Acceptance Harness and Regression Lock

### 5.1 New acceptance fixtures

- Add fixture file: `tests/fixtures/architect-note-acceptance.prompts.json`
- Add at least 20 cases (initial 8 critical + expansion):
  - TikTok clone media infra
  - CRM SQL/NoSQL conflict
  - Solo MVP cost swap
  - payments -> transactional email
  - auth-self-hosted -> datastore
  - duplicate same-category requests
  - mixed typo aliases
  - unknown tools handling
  - no-tool prompts
  - high-scale enterprise prompt

### 5.2 New tests

- Add/extend tests in:
  - [tests/architect-rules.test.ts](tests/architect-rules.test.ts)
  - [tests/architect-note.delta.test.ts](tests/architect-note.delta.test.ts)
  - new `tests/architect-acceptance.test.ts`
- Assertions include:
  - keep/add/remove/swap correctness
  - must-not-add tools
  - presence and relevance of note sections
  - invariant compliance

### 5.3 Eval gate in CI

- CI must fail if any acceptance case fails.
- Add two CI suites:
  - **Blocking suite**: critical 10 prompts (must pass on every PR)
  - **Extended suite**: full 20–30 prompts (required before release)

### 5.4 Anti-Static Quality Gate (new)

- Add note quality assertions in `tests/architect-acceptance.test.ts`:
  - Note references prompt-specific context terms (domain/problem words) at least once.
  - If alternatives are available in ranking output, note includes at least one contextual alternative.
  - Repeated generic sentence templates across unrelated cases are flagged.
- Add helper metric:
  - `noteSpecificityScore` (simple lexical heuristic + required context anchors)
  - enforce minimum threshold for critical cases.

## Phase 6 — Prompt and Catalog Governance

### 6.1 Catalog quality policy

- In [lib/catalog/data.ts](lib/catalog/data.ts), require each tool row to maintain:
  - aliases
  - capabilities
  - ruleProfiles
  - cost tuple
- Add validation script/test ensuring minimum metadata completeness for rule ranking.

### 6.2 Prompt boundaries

- Update [lib/pipeline/prompts.ts](lib/pipeline/prompts.ts):
  - Step A extractor-only contract
  - Step B advisory bounded to deterministic facts + allowed alternatives

## Phase 7 — Observability and Debuggability

- Add structured logs in [lib/pipeline/generate-blueprint.ts](lib/pipeline/generate-blueprint.ts):
  - extraction output
  - mapping trace summary
  - rule events emitted
  - invariant pass/fail reasons
- This makes future failures immediately attributable.

### 7.1 Decision Audit Trail (new)

- Persist machine-readable decision payload (for debug/testing):
  - `explicitUserTools`
  - `unresolvedMentions`
  - `ruleEvents`
  - `candidateRankingTrace`
  - `invariantChecks`
- Ensure audit trail is available in test-mode responses and logs.

## Phase 8 — Prompt and Policy Drift Controls (new)

### 8.1 Versioned policy snapshots

- Version recommendation policy and rule weights in code constants.
- Store snapshot hash in logs to track behavior changes over time.

### 8.2 Change impact test requirement

- Any modification to:
  - Step A extraction prompt/schema
  - rule triggers/weights
  - note rendering templates
  must run full extended acceptance suite before merge.

## Phase 9 — Release Strategy and Rollback (new)

### 9.1 Feature flags

- Roll out behind flags:
  - `extractorOnlyStepA`
  - `typedRuleEvents`
  - `invariantGateStrict`
  - `eventGroundedPolish`

### 9.2 Canary + rollback

- Deploy to a canary cohort first.
- Monitor:
  - rejection rate
  - unsolicited tool injection incidents
  - empty/missing note incidents
  - fixture replay pass rate in prod-like inputs
- If thresholds regress, auto-disable strict-new path and revert to previous stable path.

## Phase 10 — Human Review Loop for Edge Cases (new)

- Add a weekly triage process:
  - Collect failed prompts from logs
  - Convert them into new acceptance fixtures
  - Add/adjust capabilities/aliases in [lib/catalog/data.ts](lib/catalog/data.ts)
  - Re-run extended suite
- This keeps system adaptive and prevents stale/static behavior over time.

## Execution Order (strict)

1. Step A contract hardening
2. Deterministic mapping output
3. Typed rule events + candidate ranking
4. Note renderer migration
5. Invariant gate
6. Acceptance fixtures + tests
7. Prompt/cataloг governance + observability
8. Anti-static quality gates
9. Drift controls
10. Flagged rollout + canary + rollback hooks

## Risk Controls

- Maintain temporary adapter layer so existing response consumers continue to work during migration.
- Feature-flag new event-driven note path for one validation cycle before full cutover.
- Keep backward-compat fallback for one release, then remove.
- Keep deterministic note fallback enabled permanently when polish fails guards.
- Freeze policy constants during release candidate period.

## Acceptance Criteria Checklist (must all pass before execution complete)

- [ ] Step A no longer has stack authority.
- [ ] Backend override prevents false invalid rejection for software/no-code/internal-tool prompts.
- [ ] Rule triggers are capability-driven, not hardcoded IDs.
- [ ] Candidate ranking selects context-fit additions/replacements deterministically.
- [ ] Typed `ruleEvents` are emitted for every stack mutation.
- [ ] Architect’s Note is rendered from events and includes required sections.
- [ ] Step B polish is schema-grounded to events and rejected on invention.
- [ ] Invariant gate blocks all contract violations.
- [ ] Critical acceptance suite passes 100%.
- [ ] Extended acceptance suite passes 100%.
- [ ] Anti-static note quality checks pass on critical prompts.
- [ ] Structured decision audit trail is visible for debugging.
- [ ] Feature-flag rollout and rollback paths are validated.

## Mermaid Data Flow (final architecture)

```mermaid
flowchart LR
  userPrompt[UserPrompt] --> stepA[StepAExtractorOnly]
  stepA --> resolver[DeterministicResolver]
  resolver --> explicitTools[ExplicitUserTools]
  explicitTools --> rules[RuleEngineWithCandidates]
  rules --> finalStack[FinalStack]
  rules --> ruleEvents[TypedRuleEvents]
  finalStack --> gate[InvariantGate]
  ruleEvents --> gate
  explicitTools --> gate
  gate --> noteRender[ArchitectNoteRenderer]
  noteRender --> polish[OptionalLLMPolishGuarded]
  polish --> output[FinalBlueprintOutput]
```




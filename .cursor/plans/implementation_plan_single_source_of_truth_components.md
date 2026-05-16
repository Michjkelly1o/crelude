# End-to-End Single Source of Truth Component Plan

This plan enforces one non-negotiable architecture standard:

**ITS NOT ONLY FOR BUTTON, BUT FOR ALL COMPONENTS WE HAVE, YOU SHOULD CHECK END TO END ON ALL COMPONENTS AND DESIGN PAGE OR FILES**

We are now fully aligned to Figma desktop light mode as the current design baseline. The codebase must mirror Figma exactly through canonical component files, with zero consumer-level style patching.

## Objective

- Make every reusable component a canonical master file (single source of truth).
- Remove all style overrides from consumers (`app/*`, feature components, layout files).
- Ensure global propagation: any change in master component updates all usages automatically.
- Reach 100% parity with Figma for style and behavior: naming, variants, state, size, spacing, shadow, color, border, radius, and interaction states.

## Non-Negotiable Rules

1. No inline style overrides for core UI primitives.
2. No wrapper hacks to simulate borders/rings/shadows that belong inside the component.
3. No raw HTML controls when canonical component exists (for example `Button`, `Input`, `Textarea`, `Dialog`-family).
4. No invented variants, props, or state names not defined in Figma.
5. Re-export shim files must stay logic-free and style-free.
6. Figma naming and variant semantics are the authority.

## Scope

This is a full codebase initiative, not a localized refactor.

- `components/ui/*` canonical primitives
- `components/layout/*` and `components/layout/sidebar/*`
- Feature components in `components/*`
- Composition surfaces in `app/*`
- Modal, tabs, cards, dropdowns, badges, input family, sidebars, and workflow-related UI

## Phase 0 - Source of Truth Baseline

Create a locked baseline before refactor execution:

1. Treat the following docs as governing standards:
   - `docs/strict-components-rule.md`
   - `docs/component-architecture.md`
   - `docs/component-registry.md`
   - `docs/tokens.json`
   - `docs/textStyles.json`
2. Build/update a single matrix of `Figma node -> canonical file -> variants/states -> consumers`.
3. Flag any component used in UI but missing canonical registry entry.

## Phase 1 - Canonical Component Hardening

For every canonical component, validate and normalize internals first (before touching consumers):

- Variant APIs must mirror Figma terms exactly.
- Internal state styles (default/hover/focus/disabled/active/error) must live inside canonical files.
- Token usage must reference approved color/type/spacing sources.
- Component should expose semantic props only; no generic escape hatches that invite override abuse.
- If consumer contexts need a visual/state behavior repeatedly, add a canonical variant/state rather than patching usage sites.

Deliverable: each canonical component can render all intended Figma states without consumer style modifications.

## Phase 2 - Consumer Override Purge (All Pages and Files)

Run end-to-end consumer cleanup for every page and feature composition:

1. Remove `className` style overrides that modify intrinsic visuals of imported UI components.
2. Remove custom wrapper div/button/input hacks used to fake component visuals.
3. Replace raw HTML controls with canonical components where equivalents exist.
4. Replace duplicated inner markup with imports from canonical child components.
5. Keep only layout positioning utilities at consumer level (for example alignment, spacing between siblings, width constraints).

Deliverable: consumer files compose components, but do not restyle component internals.

## Phase 3 - Full E2E Figma Parity Validation

Perform E2E review across all components and all design-linked pages/files:

- Compare each component state/variant against Figma node specs and screenshots.
- Verify parity for: typography, spacing, icon size/placement, radius, border width/color, shadows, background fills, and interaction transitions.
- Validate all composition pages using those components (home, sidebar flows, prompts, results, modals, dropdowns, tabs, cards).
- Record pass/fail per component and per page in a parity checklist.

Acceptance gate: no component/page passes unless all states match Figma without consumer overrides.

## Phase 4 - Regression Guardrails (Prevent Future Drift)

Introduce enforcement so future AI/manual edits cannot regress architecture:

- Add lint/check rules that flag prohibited patterns:
  - style overrides on core UI primitives
  - raw HTML controls in feature/layout files where canonical components exist
  - logic/styles in shim files
- Add review checklist for every PR touching UI:
  - "Was canonical component edited instead of consumer override?"
  - "Does this change map to a Figma variant/state?"
  - "Does component registry require update?"
- Keep `docs/component-registry.md` and `docs/component-architecture.md` in sync with component API changes.

## Execution Order

1. Baseline matrix + inventory.
2. Hardening canonical primitives.
3. Purge consumer overrides across all pages/files.
4. E2E parity validation against Figma.
5. Enable guardrails and finalize documentation.

## Done Definition

The implementation is complete only when all conditions are true:

- All reusable UI visuals are controlled by canonical master components.
- Any update in a master component propagates everywhere with no local restyling.
- No prohibited override/hack patterns remain in the codebase.
- All components and composition pages pass Figma parity checks for desktop light mode.
- Registry/architecture/rule docs are consistent with the final implementation.

---
name: figma-to-code-architect
description: Translates Figma designs into code specifically tailored for the Tech Blueprint Architect project. Enforces project standards like Lucide icons, docs/tokens.json primitive colors, framer-motion, and shadcn/ui.
---

# Figma to Code (Tech Blueprint Architect)

When implementing designs from Figma into the Tech Blueprint Architect codebase, you MUST follow these specific project conventions. This skill bridges the gap between the Figma MCP outputs and the actual codebase implementation.

---

## 0. BEFORE YOU WRITE ANY CODE — Mandatory Pre-Checks

1. **Read `docs/component-registry.md`** — Check if the component (or its inner components) already exists. If it does, use it. Never reinvent or inline an already-registered component.
2. **Get Figma context** — Use `get_design_context` then `get_screenshot` to visually verify every component before writing code.
3. **Map all variants** — List every Figma variant/state before coding. Don't start implementation until the full variant matrix is known.

---

## 1. Component Structure & Architecture
- **Framework:** Next.js (App Router) + React.
- **Styling:** Tailwind CSS v4.
- **UI Library:** `shadcn/ui` (Base Nova style, Lucide icons, CSS variables enabled).
- **Paths:**
  - Standard UI primitives → `components/ui/`
  - Layout/feature components → `components/` or `components/layout/`
- **RSC:** Default to Server Components. Add `"use client"` ONLY when using state (`useState`), effects (`useEffect`), or event listeners (`onClick`).

---

## 2. 100% Figma Parity (NON-NEGOTIABLE)

### Naming
- Component names, prop names, and variant values MUST match Figma exactly.
- If Figma calls it `type`, the prop is `type`. If Figma calls it `variant`, the prop is `variant`. Never rename.

### Sizes & Spacing
- Every pixel value in Figma is exact — copy it. Never approximate.
- Example: Figma says height 40px → use `h-10` (not `h-8`, not `h-9`).
- If two Figma variants have the same height but different text sizes, implement EXACTLY that — same height, different text size only.

### Colors
- ALL fills in this project are **100% solid — no opacity**. Never add opacity (e.g. `stone-50/50`) unless explicitly shown in Figma.
- Never use `disabled:opacity-50` unless the Figma disabled state shows reduced opacity.

### Hover / Active / Disabled States
- Only implement states that are shown in Figma.
- Do not invent hover effects, shadows, or color changes that aren't in the design.

### Inner (Child) Components
- In Figma, components are nested. In code, they MUST be too.
- **Never inline** an inner component's markup. Always import and use the registered React component.
- Example: `ExampleCard` uses `FeaturedIcon`. When rendering `ExampleCard`, always render `<FeaturedIcon />` — never copy its JSX inline.
- When the parent variant changes (e.g. `ExampleCard type="step-loader"`), pass the correct variant down to child (`FeaturedIcon type="lg"`).

### State/Variant Propagation
- When a parent component changes state, all child component variants must update accordingly.
- Document the mapping table in `docs/component-registry.md` for every parent→child variant relationship.

---

## 3. Component Registry (MANDATORY)

Every component imported from Figma MUST be registered in `docs/component-registry.md`.
The registry entry must include:
- Figma node ID
- Prop interface with all variants
- Sizes table (if multiple size variants exist)
- State/color table (inactive/hover/active/disabled)
- Inner components used and how the parent variant maps to the child variant

**Never add a new component without updating the registry.**

---

## 4. Colors and Theming
- **Tokens:** Use `docs/tokens.json` primitive color variables mapped to Tailwind classes.
- **DO NOT** invent new semantic colors.
- Map Figma colors to the closest Tailwind primitive (`stone-50`, `stone-100`, `gray-400`, etc.) or semantic vars from `app/globals.css`.

---

## 5. Icons and Assets
- **Icons:** ALWAYS use `lucide-react`. Do not use custom SVG icons from Figma unless `lucide-react` has no equivalent.
- `import { ChevronRight } from 'lucide-react';`

---

## 6. Motion and Animation
- **Library:** `framer-motion` for complex animations and layout transitions.
- **Primitives:** `tw-animate-css` utilities for simple entrance animations.
- Only add animations that are shown or implied in Figma (e.g. transition on hover state).

---

## 7. App-Specific Patterns
- **Workflow Nodes:** Custom components rendered by `@xyflow/react` + `elkjs`. Don't use standard react-flow styling — follow the custom chrome defined in `app/globals.css`.
- **Workflow Edges:** Implement as custom `@xyflow/react` Edge components.

---

## 8. Implementation Checklist (run through this every time)

```
[ ] Read docs/component-registry.md — does component already exist?
[ ] get_design_context → get_screenshot to visually confirm
[ ] List ALL variants and states from Figma before writing code
[ ] Map inner components — what child components does this use?
[ ] Write the component with exact pixel values from Figma
[ ] Verify: heights, paddings, radii, shadows, font sizes match Figma
[ ] Verify: no invented opacity, no invented hover states
[ ] Verify: inner components are imported and used (not inlined)
[ ] Register component in docs/component-registry.md
```

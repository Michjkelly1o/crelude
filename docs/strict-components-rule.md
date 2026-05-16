# Strict Component Enforcement Rule (No Overrides)

**Objective**: Ensure that the component library (e.g., `components/ui/*`) remains the absolute, single source of truth for all styling, sizing, states, and variants across the entire application.

## Core Rules

1. **Zero ClassName Overrides for Core UI**
   - You MUST NOT pass `className` to tweak spacing, borders, padding, shadows, or background colors of an existing UI primitive (like `Button`, `Badge`, `Alert`). 
   - If a component does not look right in its context, **do not patch it inline**. You must update the core component (`components/ui/button.tsx`) to match the exact Figma design, so it naturally renders correctly everywhere.

2. **No Custom Wrappers Simulating Design Tokens**
   - You MUST NOT wrap components in custom `<div>` tags to simulate rings, borders, or shadows (e.g., using `p-[2px] bg-stone-50 rounded-[12px]` around a button).
   - If a button requires an outer focus ring or outline, that logic belongs entirely inside `components/ui/button.tsx` (using `ring-2 ring-stone-50`, for example). 

3. **Purge Custom `<button>` Elements**
   - You MUST NOT use raw HTML `<button>` elements anywhere in feature components (like `PromptInput.tsx`, `AppSidebar.tsx`, `Profile.tsx`). 
   - Every single interactive button in the app MUST use the canonical `<Button>` component.

4. **10,000% Figma Parity**
   - A component's internal styles must be a 1-to-1 exact mapping of its corresponding Figma Component node (e.g., `Button` node `1610-3360`).
   - Sizing (`sm`, `md`, `lg`, `xl`), Hierarchy (`Primary`, `Secondary gray`, `Link color`), Icon states (`False`, `Only`), and States (`Default`, `Hover`, `Focused`, `Disabled`) must all be defined within the `.tsx` variants dictionary.

5. **Single Source of Truth Check**
   - Before adding any style utility to a component instance, ask: *"Is this an intrinsic property of the component, or a layout property of the parent?"*
   - Only structural positioning (`flex-1`, `mt-4`, etc. to position it within a parent layout) may be permitted on the consumer side if strictly necessary. However, internal aesthetics (colors, padding, font, shadows, rounded corners) are strictly forbidden on the consumer side.

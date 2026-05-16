# Component Registry — Architect Blueprint

This file is the **single source of truth** for how Figma components map to code components in this project.
It must be updated every time a new component is imported from Figma.

---

## Component Management Rules

### Golden Rule
**Never invent props, sizes, styles, or behaviour that is not visible in Figma.**
If something looks wrong, go back to Figma first — don't guess.

### How Figma components map to code

Figma uses nested/inner components. When a parent component uses a child component,
the code MUST do the same. Never "inline" a child component — always import and use the
registered component so that variant/state changes propagate correctly.

Example:
- `PromptInput` → uses `InputDropdown` (inner component)
- `ExampleCard` → uses `FeaturedIcon` (inner component)
- `MoreDropdown` → uses `ListMenu` (inner component)
- `AppSidebar` → uses `ListMenu`, `Profile`, `FeaturedIcon` (inner components)

---

## Registered Components

### `Divider`
- **File:** `components/ui/divider.tsx`
- **Figma Node:** `1618-769`
- **Prop:** `type?: "with-text" | "no-text"` — matches Figma variant names exactly
- **Prop:** `text?: string` — label shown in the center (only for `with-text`)
- **Notes:** Line color is `stone-200`.

---

### `FeaturedIcon`
- **File:** `components/ui/featured-icon.tsx`
- **Figma Node:** `1626-8412`
- **Prop:** `type?: "xs" | "sm" | "md" | "lg" | "lg-off" | "xl"` — matches Figma variant names exactly
- **Prop:** `icon: LucideIcon`
- **Sizes (outer wrapper):**
  | Type   | Size    | Padding | Radius   |
  |--------|---------|---------|----------|
  | xs     | 32px    | 4px     | 8px      |
  | sm     | 40px    | 6px     | 12px     |
  | md     | 48px    | 6px     | 12px     |
  | lg     | 62px    | 12px    | 16px     |
  | lg-off | 62px    | 12px    | 16px     |
  | xl     | 82px    | 16px    | 20px     |
- **Icon sizes:** xs=14px, sm/md=16px, lg/lg-off=18px, xl=24px
- **Background:** Radial gradient `#F4F4F1 → #E7E5E4` (NOT for `lg-off`, which uses `stone-50`)
- **Inner container:** White bg, drop-shadow, rounded corners per variant.

---

### `ExampleCard`
- **File:** `components/ExampleCard.tsx`
- **Figma Node:** `1614-1233`
- **Uses:** `FeaturedIcon` (inner component)
- **Prop:** `type?: "example-card" | "example-card-hover" | "step-loader" | "step-loader-off"`
- **Prop:** `icon: LucideIcon`, `title: string`, `description: string`
- **Sizes:** All variants → `w-[312px]`, `p-[4px]`
- **Border:** `border-stone-100` (solid, 100% fill, NO opacity)
- **Hover state (example-card):** `hover:bg-stone-50 hover:border-stone-200`
- **FeaturedIcon type mapping:**
  | ExampleCard type | FeaturedIcon type |
  |-----------------|-------------------|
  | example-card    | xl                |
  | step-loader     | lg                |
  | step-loader-off | lg-off            |

---

### `ListMenu`
- **File:** `components/ui/list-menu.tsx` ← **canonical source**
- **Re-exported from:** `components/layout/sidebar/ListMenu.tsx` (do not edit, shim only)
- **Figma Node:** (used inside MoreDropdown, Profile popover, sidebar)
- **Prop:** `variant?: "default" | "sm"` — BOTH variants have the SAME height `h-10` (40px). Only the text size differs.
- **Prop:** `active?: "inactive" | "hover" | "active"`
- **Prop:** `leftIcon?: ReactNode`, `rightElement?: ReactNode`, `label: ReactNode`
- **Height:** **Always `h-10` (40px)** regardless of variant. Figma specifies 40px for both.
- **Variant differences:**
  | Variant | Text size        | Icon size |
  |---------|-----------------|-----------|
  | default | text-base (16px) | 16px (size-4) |
  | sm      | text-sm (14px)  | 14px (size-3.5) |
- **States (bg color):**
  | State    | Background  |
  |----------|-------------|
  | inactive | transparent |
  | hover    | stone-50    |
  | active   | stone-50    |
- **Used by:** `MoreDropdown` (variant="sm"), `Profile` popover (variant="sm")

---

### `InputDropdown`
- **File:** `components/ui/input-dropdown.tsx`
- **Figma Node:** `1618-886`
- **Structure:** Outer `bg-stone-50 p-[2px] rounded-[12px]` → Inner `bg-white px-[14px] py-[8px] rounded-[10px] shadow-sm`
- **Dropdown menu:** `bg-white border-stone-100 p-[4px] rounded-[12px] shadow-[0px_4px_10px_0px_rgba(0,0,0,0.04)]`
- **Menu items:** Use `ListMenu variant="sm"` pattern — `h-10 text-sm px-[8px]`
- **Used by:** `PromptInput`

---

### `ChildTab`
- **File:** `components/ui/child-tab.tsx` ← canonical
- **Figma Node:** `1632-2282`
- **Prop:** `type?: "Default" | "hover" | "active"`
- **Prop:** `label: string`, `icon?: LucideIcon`, `onClick?: () => void`
- **Sizes:** `px-[12px] py-[8px] rounded-[10px] gap-[6px]` — same for all states
- **States:**
  | type    | bg             | shadow | text color   |
  |---------|---------------|--------|--------------|
  | Default | transparent    | none   | text-gray-500|
  | hover   | bg-stone-50    | sm     | text-stone-800|
  | active  | bg-white       | sm     | text-stone-800|
- **Icon size:** 16px (size-4)
- **Text:** `text-sm font-medium leading-5 whitespace-nowrap`
- **Used by:** `Tabs` (inner component)

---

### `Tabs` (Figma)
- **File:** `components/ui/tabs.tsx` ← canonical (Figma component)
- **Note:** Shadcn radix tabs (compound API) moved to `components/ui/tabs-radix.tsx`
- **Figma Node:** `1618-2198`
- **Uses:** `ChildTab` (inner component)
- **Prop:** `tabs: TabItem[]`, `value: string`, `onChange: (value: string) => void`
- **Container:** `bg-stone-100 p-[4px] gap-[4px] rounded-[12px]` (overflow-clip)
- **Active tab maps to:** `ChildTab type="active"` (white bg + shadow)
- **Inactive tab maps to:** `ChildTab type="Default"` (transparent)

---

### `Badge` (Figma)
- **File:** `components/ui/badge.tsx` ← canonical (Figma component)
- **Figma Node:** `1619-2976`
- **Props:** `color?`, `icon?`, `size?`, `label?`
- **Colors:** `Primary | Primary-2 | Gray | Error | Warning | Success | Purple | Blue`
- **Icon positions:** `"Icon right" | "Icon left"`
- **Sizes + padding:**
  | size | text     | py       | pl (icon right) | pr (icon right) |
  |------|----------|----------|-----------------|-----------------|
  | sm   | text-xs  | py-[2px] | pl-[8px]        | pr-[6px]        |
  | md   | text-sm  | py-[2px] | pl-[10px]       | pr-[8px]        |
  | lg   | text-sm  | py-[4px] | pl-[12px]       | pr-[10px]       |
- **Border radius:** `rounded-[16px]`
- **Icon:** `ArrowUp` (Lucide), `size-3`

---

### `PromptInput`
- **File:** `components/PromptInput.tsx`
- **Figma Node:** `1618-1048`
- **Uses:** `InputDropdown` (inner component)
- **Prop:** `type?: "empty" | "filled"` (maps to internal `isFilled` state)
- **Outer:** `bg-white border-stone-100 p-[6px] rounded-[24px] drop-shadow-[0px_2px_2px_rgba(0,0,0,0.02)] w-[640px]`
- **Textarea container:**
  - empty: `border-stone-100`
  - filled: `border-stone-200`
- **Generate button:**
  - empty/disabled: `bg-gray-100`, icon+text = `text-gray-400`
  - filled/enabled: `bg-stone-800`, icon+text = `text-white`
- **Notes:** Textarea hides scrollbar via `[&::-webkit-scrollbar]:hidden` but is scrollable.

---

### `MvpTimeAccordion`
- **File:** `components/ui/mvp-time-accordion.tsx`
- **Figma Node:** `1626-8662`
- **Prop:** `estimatedTime: string`, `sprints: { title: string; tasks: string[] }[]`, `defaultOpen?: boolean`
- **Uses:** canonical layered button styles via `buttonVariants` + `buttonInnerVariants`, plus `Divider` as inner component
- **Structure:** Outer shell `border-stone-200 p-[4px] rounded-[24px]` -> header card `bg-white p-[20px] rounded-[20px] shadow-dropdown` -> expandable body `border-stone-200 p-[20px] rounded-[20px]`
- **Toggle icon button:** `Secondary gray`, `sm`, `icon-only` with chevron down/up state swap
- **Used by:** `TextBlueprint` (`Estimated Time-to-MVP` section)

---

## Anti-Patterns to NEVER Do

1. ❌ **Never invent a size** — e.g. setting `h-8` for a "sm" variant when Figma says 40px
2. ❌ **Never use opacity in fills** — all colors in this design are 100% solid fills
3. ❌ **Never inline a child component** — always use the registered inner component
4. ❌ **Never rename Figma props** — e.g., don't rename `type` to `variant` unless Figma uses that word
5. ❌ **Never add `disabled:opacity-50`** unless Figma explicitly shows an opacity on a disabled state
6. ❌ **Never create creative hover effects** that aren't in Figma

## When adding a new component from Figma

1. Get design context with `get_design_context` MCP tool
2. Get a screenshot with `get_screenshot` to visually verify
3. Map ALL variants/states shown in Figma to props
4. Register the component in this file with its Figma node ID
5. If it uses inner components, import those — don't inline them

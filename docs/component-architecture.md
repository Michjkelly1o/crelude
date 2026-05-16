# Component Architecture

This document is the **single source of truth** for how components are structured and connected in the Tech Blueprint Architect project. Read this before adding, changing, or removing any component.

---

## The Core Principle

> One component = one canonical file. Every other file that needs it imports from that file.
> When you change the canonical file, every consumer updates automatically — exactly like Figma.

This mirrors how Figma works: inner components are shared, not duplicated. Changing a component in Figma updates every frame that uses it. The same must be true in code.

---

## File Structure

```
components/
│
├── ui/                          ← ALL canonical UI primitives live here
│   ├── list-menu.tsx            ← ListMenu component (canonical)
│   ├── featured-icon.tsx        ← FeaturedIcon component (canonical)
│   ├── input-dropdown.tsx       ← InputDropdown component (canonical)
│   ├── divider.tsx              ← Divider component (canonical)
│   └── button.tsx               ← shadcn Button (canonical)
│
├── layout/
│   ├── AppSidebar.tsx           ← Top-level sidebar container
│   ├── Logo.tsx                 ← Sidebar logo
│   ├── SidebarProfile.tsx       ← Sidebar profile footer (canonical)
│   ├── Profile.tsx              ← RE-EXPORT SHIM → SidebarProfile.tsx
│   ├── ThemeToggle.tsx          ← Standalone toggle
│   └── sidebar/
│       ├── ListMenu.tsx         ← RE-EXPORT SHIM → ui/list-menu.tsx
│       ├── SidebarCollapsibleIcon.tsx  ← Collapse toggle button
│       ├── SidebarMenuItem.tsx         ← Sidebar list item
│       ├── MoreDropdown.tsx            ← 3-dot dropdown for blueprint items
│       └── ThemeSelector.tsx           ← Theme pill inside SidebarProfile
│
├── ExampleCard.tsx              ← Example prompt card
├── FeaturedIcon.tsx             ← RE-EXPORT SHIM → ui/featured-icon.tsx
└── PromptInput.tsx              ← Main prompt text input area
```

---

## Component Dependency Tree

```
AppSidebar
├── Logo
├── SidebarCollapsibleIcon
├── SidebarMenuItem
│   └── MoreDropdown
│       └── ListMenu  ←────────────────────────────────────┐
└── SidebarProfile                                          │
    ├── ThemeSelector                                        │
    └── ListMenu  ←──────────── (same canonical component) ─┤
                                                             │
InputDropdown                                               │
└── ListMenu  ←──────────────────────────────────────────── ┘

PromptInput
└── InputDropdown
    └── ListMenu

ExampleCard
└── FeaturedIcon
```

**Rule:** If you see the same component name used in multiple places,
they ALL point to the single canonical file in `components/ui/`.

---

## Re-export Shims (do not edit these)

These files exist only to keep old import paths working. They contain zero logic.

| Shim File | Points to Canonical |
|-----------|-------------------|
| `components/FeaturedIcon.tsx` | `components/ui/featured-icon.tsx` |
| `components/layout/Profile.tsx` | `components/layout/SidebarProfile.tsx` |
| `components/layout/sidebar/ListMenu.tsx` | `components/ui/list-menu.tsx` |

**Never add styles or logic to a shim.** If you need to change the component, edit the canonical file.

---

## Component Registry

| Component | Canonical File | Figma Node | Used By |
|-----------|---------------|------------|---------|
| `ListMenu` | `ui/list-menu.tsx` | — | MoreDropdown, SidebarProfile, InputDropdown |
| `FeaturedIcon` | `ui/featured-icon.tsx` | `1626-8412` | ExampleCard |
| `InputDropdown` | `ui/input-dropdown.tsx` | `1618-886` | PromptInput |
| `Divider` | `ui/divider.tsx` | `1618-769` | page.tsx |
| `ExampleCard` | `ExampleCard.tsx` | `1614-1233` | page.tsx |
| `PromptInput` | `PromptInput.tsx` | `1618-1048` | page.tsx |
| `SidebarProfile` | `layout/SidebarProfile.tsx` | — | AppSidebar |
| `SidebarMenuItem` | `layout/sidebar/SidebarMenuItem.tsx` | — | AppSidebar |
| `MoreDropdown` | `layout/sidebar/MoreDropdown.tsx` | — | SidebarMenuItem |
| `SidebarCollapsibleIcon` | `layout/sidebar/SidebarCollapsibleIcon.tsx` | — | AppSidebar |
| `ThemeSelector` | `layout/sidebar/ThemeSelector.tsx` | — | SidebarProfile |
| `AppSidebar` | `layout/AppSidebar.tsx` | `1660-4863` | page.tsx |

---

## Workflows

### Adding a new Figma component
1. Check this doc — does it already exist?
2. Get Figma context via MCP → get screenshot to visually confirm all variants
3. Create the file in `components/ui/` if it's a UI primitive, or `components/layout/` if it's layout-specific
4. If it uses inner components, import the canonical file — never inline
5. Add it to the Component Registry table above
6. If the component replaces an existing file, convert the old file to a re-export shim

### Changing a component
1. Find the **canonical** file (not a shim) from the table above
2. Edit only the canonical file
3. Check the "Used By" column — verify the change looks correct in all consumers
4. Update the registry entry if props/variants changed

### Adding a new variant to an existing component
1. Edit the canonical file
2. Add the new value to the prop type union
3. Update the registry table row

### Removing a component
1. Find all consumers in the "Used By" column
2. Remove or replace usages in all consumers first
3. Delete the canonical file
4. Delete any shims pointing to it
5. Remove from the registry table

---

## Rules (Non-negotiable)

1. **Never duplicate** component logic across files — one canonical source only
2. **Never inline** inner component markup — always import from canonical path
3. **Never add styles** to shim files
4. **Never invent** props, sizes, or hover states not defined in Figma
5. **Always update** this doc when adding/changing/removing components

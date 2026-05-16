# Component Architecture Refactor

## Problem
- Duplicate component files (`components/FeaturedIcon.tsx` and `components/ui/featured-icon.tsx`)
- `Profile.tsx` not renamed to `SidebarProfile`
- Some components import from different paths instead of a single canonical source
- The old `components/FeaturedIcon.tsx` has no variants — only renders xl. `ExampleCard` imports from the wrong one.

## Current Issues to Fix

| Issue | File | Action |
|-------|------|--------|
| Duplicate FeaturedIcon | `components/FeaturedIcon.tsx` | Delete, make it re-export from `components/ui/featured-icon.tsx` |
| Profile name | `components/layout/Profile.tsx` | Rename to `SidebarProfile.tsx`, update all imports |
| Profile uses `./sidebar/ListMenu` | `Profile.tsx` | Already works (shim re-exports) — leave as-is |
| `ExampleCard` imports old FeaturedIcon | `ExampleCard.tsx` | Update import path |
| `ThemeSelector` is layout-specific | `sidebar/ThemeSelector.tsx` | Stays where it is — used only by Profile |

## Component Dependency Tree (after fix)

```
components/ui/                        ← All canonical UI primitives
  list-menu.tsx                       ← Used by: MoreDropdown, SidebarProfile, InputDropdown
  featured-icon.tsx                   ← Used by: ExampleCard
  input-dropdown.tsx                  ← Used by: PromptInput
  divider.tsx                         ← Used by: page.tsx
  button.tsx                          ← shadcn primitive

components/layout/
  Logo.tsx                            ← Used by: AppSidebar
  SidebarProfile.tsx                  ← Used by: AppSidebar
    └── uses: ListMenu, ThemeSelector
  ThemeToggle.tsx                     ← standalone

  sidebar/
    ListMenu.tsx                      ← re-export shim → components/ui/list-menu.tsx
    SidebarCollapsibleIcon.tsx        ← Used by: AppSidebar
    SidebarMenuItem.tsx               ← Used by: AppSidebar
      └── uses: MoreDropdown
    MoreDropdown.tsx                  ← Used by: SidebarMenuItem
      └── uses: ListMenu
    ThemeSelector.tsx                 ← Used by: SidebarProfile

components/
  ExampleCard.tsx                     ← Used by: page.tsx
    └── uses: FeaturedIcon (ui)
  PromptInput.tsx                     ← Used by: page.tsx
    └── uses: InputDropdown
  FeaturedIcon.tsx                    ← re-export shim → components/ui/featured-icon.tsx
```

## Changes Required

1. `components/FeaturedIcon.tsx` → convert to re-export shim  
2. `components/layout/Profile.tsx` → rename to `SidebarProfile.tsx`  
3. `components/layout/AppSidebar.tsx` → update import from `Profile` to `SidebarProfile`  
4. `components/ExampleCard.tsx` → update import to use `@/components/ui/featured-icon`  
5. Create `docs/component-architecture.md` — the canonical doc about this system

## Verification Plan
- Run `npm run dev` — no import errors
- Check that changing `list-menu.tsx` icon size updates both MoreDropdown and InputDropdown items
- Check that ExampleCard renders FeaturedIcon correctly from the ui import

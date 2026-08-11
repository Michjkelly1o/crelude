'use client';

/**
 * Shared collapse/hover state for the desktop AppSidebar.
 *
 * The desktop sidebar is rendered fresh in every top-level route (home,
 * templates gallery, template detail) because each page composes its own
 * layout. Without shared state, every navigation re-mounts the sidebar
 * with `isCollapsed=true / isHovered=false` — even if the user clicked an
 * item while the sidebar was expanded — and the user sees a momentary
 * "collapse → re-expand" glitch as React mounts and the hover state has
 * to be re-detected. Lifting the state into a context at the root layout
 * keeps it stable across navigations.
 *
 * Only the desktop AppSidebar consumes this — the MobileSidebar is a
 * drawer with its own open/closed state owned by the page.
 */

import { createContext, useContext, useState, type ReactNode } from 'react';

interface SidebarState {
  /** User-toggled collapse state (the chevron in the expanded header). */
  isCollapsed: boolean;
  setIsCollapsed: (b: boolean) => void;
  /** True while the cursor is over the sidebar. Drives the hover-to-expand. */
  isHovered: boolean;
  setIsHovered: (b: boolean) => void;
}

const Ctx = createContext<SidebarState | null>(null);

export function SidebarStateProvider({ children }: { children: ReactNode }) {
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  return (
    <Ctx.Provider value={{ isCollapsed, setIsCollapsed, isHovered, setIsHovered }}>
      {children}
    </Ctx.Provider>
  );
}

export function useSidebarState(): SidebarState {
  const ctx = useContext(Ctx);
  if (!ctx) {
    throw new Error('useSidebarState must be used inside a <SidebarStateProvider>.');
  }
  return ctx;
}

'use client';

import { Plus, Pin } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MoreDropdown } from './MoreDropdown';

interface SidebarMenuItemProps {
  className?: string;
  active?: 'inactive' | 'hover' | 'active';
  type?: 'main-list' | 'secondary-list';
  label: string | React.ReactNode;
  icon?: React.ReactNode;
  isPinned?: boolean;
  isCollapsed?: boolean;
  /** When collapsed + not on home: keep the + control’s white tile/border even though the item is “inactive”. */
  collapseNewBlueprintFramed?: boolean;
  onClick?: () => void;
  // For secondary-list dropdown
  onPin?: () => void;
  onRename?: () => void;
  onDelete?: () => void;
  children?: React.ReactNode;
}

export function SidebarMenuItem({
  className,
  active = 'inactive',
  type = 'secondary-list',
  label,
  icon,
  isPinned = false,
  isCollapsed = false,
  collapseNewBlueprintFramed = false,
  onClick,
  onPin,
  onRename,
  onDelete,
  children,
}: SidebarMenuItemProps) {
  const isMain = type === 'main-list';
  const isSecondary = type === 'secondary-list';

  // State calculations
  const isActive = active === 'active';
  const isHover = active === 'hover';
  const isInactive = active === 'inactive';

  const showMainIconFrame =
    isActive || (isCollapsed && isMain && collapseNewBlueprintFramed);

  // The row is a div, not a button, because secondary rows nest the
  // MoreDropdown trigger inside — and a <button> inside a <button> is
  // a hydration error. Role + keyboard handler restore the click-as-
  // primary-action semantic so the row still works for screen readers
  // and keyboard nav.
  const handleKeyDown = onClick
    ? (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }
    : undefined;

  return (
    <div
      role="button"
      tabIndex={onClick ? 0 : -1}
      // a11y: when the sidebar is collapsed (icon-only at 56px), the
      // text `label` is hidden. Without `aria-label`, screen readers
      // announce "button" with no context, and Playwright/axe-core flag
      // these as unnamed. Always exposing the label keeps screen-reader
      // parity between the expanded and collapsed states. `label` is
      // typed as `ReactNode` (callers may pass JSX), so we only attach
      // the attribute when it's a plain string — the ARIA contract
      // demands string content, not nodes.
      aria-label={typeof label === 'string' ? label : undefined}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className={cn(
        'group flex items-center relative transition-colors cursor-pointer',
        // In collapsed mode: fixed hit target, centered in the rail.
        isCollapsed
          ? 'size-10 max-w-10 grow-0 p-0.5 justify-center rounded-xl self-center shrink-0'
          : 'w-full h-10 gap-2 py-0.5 rounded-xl',

        // Background and padding logic based on state & type when NOT collapsed
        !isCollapsed && cn(
          // main-list has asymmetrical padding (pl-0.5 pr-2)
          isMain && 'pl-0.5 pr-2',
          isMain && isActive && 'bg-secondary',

          // secondary-list has asymmetrical padding to accommodate the 3-dots
          isSecondary && 'pl-2 pr-[2px]',
          isSecondary && isHover && 'bg-secondary',
          isSecondary && isActive && 'bg-secondary'
        ),

        // Hover states applied generically if active="inactive" is passed but user hovers
        isInactive && 'hover:bg-secondary',

        className
      )}
    >
      {/* Icon block (usually only for main-list, e.g., "Add new blueprint") */}
      {(isMain || isCollapsed) && (
        <div
          className={cn(
            'flex items-center justify-center overflow-clip shrink-0 transition-colors',
            isCollapsed ? 'p-2.5 rounded-[10px]' : 'p-2 rounded-[10px]',
            // Background logic for icon block (+ tile)
            showMainIconFrame
              ? 'bg-card shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)] border border-border rounded-[12px]'
              : 'bg-transparent'
          )}
        >
          {icon || <Plus className="size-4 text-foreground" />}
        </div>
      )}

      {!isCollapsed && (
        <>
          {/* Label */}
          <div className="flex-1 flex flex-col justify-center min-w-0 text-left">
            {typeof label === 'string' ? (
              <p className={cn(
                'text-base font-medium truncate',
                isActive || isMain ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground transition-colors'
              )}>
                {label}
              </p>
            ) : (
              label
            )}
          </div>

          {/* Secondary Actions / Pin Indicator */}
          {isSecondary && (
            <div className="flex items-center relative min-w-4 h-full shrink-0">
              {isPinned && (
                <div className={cn(
                  "absolute right-0 flex items-center h-full transition-opacity",
                  isActive ? "opacity-0" : "group-hover:opacity-0"
                )}>
                  <Pin className="size-4 text-muted-foreground" />
                </div>
              )}

              {/* Actions show ONLY on hover or when active or when dropdown is open */}
              {onDelete && onRename && onPin && (
                <div className={cn(
                  "absolute right-0 flex items-center h-full transition-opacity",
                  isActive
                    ? "opacity-100 pointer-events-auto"
                    : "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto [&:has([data-state=open])]:opacity-100 [&:has([data-state=open])]:pointer-events-auto"
                )}>
                  <MoreDropdown
                    isMini
                    isPinned={isPinned}
                    onPin={onPin}
                    onRename={onRename}
                    onDelete={onDelete}
                  />
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Any children overrides (like input fields for renaming) */}
      {children}
    </div>
  );
}

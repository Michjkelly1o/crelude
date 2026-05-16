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

  return (
    <button
      type="button"
      onClick={onClick}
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
          isMain && isActive && 'bg-stone-50',

          // secondary-list has asymmetrical padding to accommodate the 3-dots
          isSecondary && 'pl-2 pr-[2px]',
          isSecondary && isHover && 'bg-stone-50',
          isSecondary && isActive && 'bg-stone-50'
        ),

        // Hover states applied generically if active="inactive" is passed but user hovers
        isInactive && 'hover:bg-stone-50',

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
              ? 'bg-white shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)] border border-stone-200 rounded-[12px]'
              : 'bg-transparent'
          )}
        >
          {icon || <Plus className="size-4 text-stone-800" />}
        </div>
      )}

      {!isCollapsed && (
        <>
          {/* Label */}
          <div className="flex-1 flex flex-col justify-center min-w-0 text-left">
            {typeof label === 'string' ? (
              <p className={cn(
                'text-base font-medium truncate',
                isActive || isMain ? 'text-stone-800' : 'text-gray-400 group-hover:text-stone-800 transition-colors'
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
                  <Pin className="size-4 text-stone-400" />
                </div>
              )}

              {/* Actions show ONLY on hover or when active or when dropdown is open */}
              {onDelete && onRename && onPin && (
                <div className={cn(
                  "absolute right-0 flex items-center h-full transition-opacity",
                  isActive ? "opacity-100" : "opacity-0 group-hover:opacity-100 [&:has([data-state=open])]:opacity-100"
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
    </button>
  );
}

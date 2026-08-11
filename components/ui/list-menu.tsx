'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';

export interface ListMenuProps {
  active?: 'inactive' | 'hover' | 'active';
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  label: React.ReactNode;
  /**
   * default = text-base (16px), icon 16px
   * sm      = text-sm  (14px), icon 14px
   * Both variants share the same height: h-10 (40px)
   */
  variant?: 'default' | 'sm';
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  className?: string;
  /**
   * When true, activating the item does NOT dismiss the parent dropdown.
   * Used for in-place accordion toggles inside the profile dropdown
   * (e.g. the "Help" expand/collapse) so the user can drill into a
   * nested section without the whole menu closing on them.
   */
  preventClose?: boolean;
}

export function ListMenu({
  className,
  active = 'inactive',
  leftIcon,
  rightElement,
  label,
  variant = 'default',
  onClick,
  preventClose = false,
}: ListMenuProps) {
  const isActive = active === 'active';
  const isHover = active === 'hover';
  const isSm = variant === 'sm';

  return (
    <DropdownMenuItem
      onClick={onClick}
      // base-ui's `MenuItem` exposes `closeOnClick` (default true) to
      // control whether activating the item dismisses the parent menu.
      // Setting it to `false` keeps the dropdown open — used by the
      // "Help" accordion in SidebarProfile so a click flips the sub-
      // list open/closed without closing the whole dropdown.
      //
      // NB: radix-ui uses a different pattern (`onSelect(e => e.
      // preventDefault())`); this dropdown-menu.tsx wraps base-ui, so
      // that pattern silently does nothing here.
      closeOnClick={!preventClose}
      className={cn(
        'group flex items-center justify-between h-10 px-2 py-0.5 rounded-lg cursor-pointer outline-none transition-colors',
        isSm ? 'text-sm' : 'text-base',
        'font-medium text-foreground',
        'focus:bg-secondary focus:text-foreground hover:bg-secondary',
        (isActive || isHover) ? 'bg-secondary' : 'bg-transparent',
        className
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        {leftIcon && (
          <div className={cn(
            "flex items-center justify-center shrink-0 size-4",
            isSm ? "[&>svg]:size-3.5" : "[&>svg]:size-4"
          )}>
            {leftIcon}
          </div>
        )}
        <span className="truncate">{label}</span>
      </div>

      {rightElement && (
        <div className="flex items-center shrink-0">
          {rightElement}
        </div>
      )}
    </DropdownMenuItem>
  );
}

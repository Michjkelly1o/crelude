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
}

export function ListMenu({
  className,
  active = 'inactive',
  leftIcon,
  rightElement,
  label,
  variant = 'default',
  onClick,
}: ListMenuProps) {
  const isActive = active === 'active';
  const isHover = active === 'hover';
  const isSm = variant === 'sm';

  return (
    <DropdownMenuItem
      onClick={onClick}
      className={cn(
        'group flex items-center justify-between h-10 px-2 py-0.5 rounded-xl cursor-pointer outline-none transition-colors',
        isSm ? 'text-sm' : 'text-base',
        'font-medium text-stone-800',
        'focus:bg-stone-50 focus:text-stone-800 hover:bg-stone-50',
        (isActive || isHover) ? 'bg-stone-50' : 'bg-transparent',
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

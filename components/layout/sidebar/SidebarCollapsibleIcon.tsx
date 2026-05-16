'use client';

import { PanelLeftClose, PanelRightClose } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SidebarCollapsibleIconProps {
  className?: string;
  isCollapsed: boolean;
  onClick?: () => void;
}

export function SidebarCollapsibleIcon({
  className,
  isCollapsed,
  onClick,
}: SidebarCollapsibleIconProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center justify-center shrink-0 size-8 rounded-lg transition-colors',
        'hover:bg-stone-50 text-stone-400 hover:text-stone-600',
        className
      )}
    >
      {isCollapsed ? (
        <PanelRightClose className="size-5" />
      ) : (
        <PanelLeftClose className="size-5" />
      )}
      <span className="sr-only">Toggle Sidebar</span>
    </button>
  );
}

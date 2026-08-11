'use client';

// Former `alert-banner` (Figma 1626-8535): inline canvas notice — stone-50 shell, no outer float shadow.
// Use for Financial Forecast disclaimer, Executive Blueprint advisory, etc.

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { TriangleAlert, CircleCheck, Info, type LucideIcon } from 'lucide-react';

export type AlertType = 'warning' | 'success' | 'Idle';

export interface AlertProps {
  type?: AlertType;
  /** Plain string body (optional if `children` is set). */
  message?: string;
  className?: string;
  children?: ReactNode;
}

const TYPE_CONFIG: Record<AlertType, { icon: LucideIcon; textColor: string }> = {
  warning: { icon: TriangleAlert, textColor: 'text-status-warning-text' },
  success: { icon: CircleCheck, textColor: 'text-status-success-text' },
  Idle: { icon: Info, textColor: 'text-foreground' },
};

export function Alert({ type = 'Idle', message, className, children }: AlertProps) {
  const { icon: Icon, textColor } = TYPE_CONFIG[type];
  const body = children ?? message;

  return (
    <div
      role="status"
      className={cn(
        'bg-secondary dark:bg-surface-container flex flex-col items-start overflow-clip p-[4px] relative rounded-[24px] w-full',
        className
      )}
    >
      <div
        className={cn(
          'bg-card flex gap-4 items-center overflow-clip p-4 relative rounded-[20px]',
          'border border-border',
          'shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]',
          'shrink-0 w-full'
        )}
      >
        <div
          className={cn(
            'bg-secondary flex items-center justify-center relative rounded-[12px] shrink-0 size-9',
            'border border-border',
            'drop-shadow-[0px_1px_5px_rgba(0,0,0,0.05)]'
          )}
        >
          <Icon className={cn('size-4', textColor)} strokeWidth={2} aria-hidden />
        </div>
        <div className="flex flex-1 flex-col items-start min-w-0 relative">
          <div className={cn('font-regular text-sm leading-5 w-full', textColor)}>{body}</div>
        </div>
      </div>
    </div>
  );
}

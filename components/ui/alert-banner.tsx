'use client';

// Figma Node: 1711-6481 — floating action alert / Sonner toast.
// Outer: stone-50 p-1 rounded-24 + soft shadow; inner: white, border-border, rounded-[22px].

import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  TriangleAlert,
  CircleCheck,
  Info,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';

export type AlertBannerVariant = 'warning' | 'success' | 'info' | 'error';

export interface AlertBannerProps {
  variant?: AlertBannerVariant;
  title?: string;
  description?: string;
  /** Shorthand primary line when `title` is omitted. */
  message?: string;
  className?: string;
  onDismiss?: () => void;
}

const VARIANT_ICON: Record<AlertBannerVariant, LucideIcon> = {
  warning: TriangleAlert,
  success: CircleCheck,
  info: Info,
  error: Trash2,
};

const ICON_CLASS: Record<AlertBannerVariant, string> = {
  warning: 'text-status-warning-icon',
  success: 'text-status-success-icon',
  info: 'text-foreground',
  error: 'text-status-error-icon',
};

const TITLE_CLASS: Record<AlertBannerVariant, string> = {
  warning: 'text-status-warning-text',
  success: 'text-status-success-text',
  info: 'text-foreground',
  error: 'text-status-error-text',
};

const CLOSE_CLASS: Record<AlertBannerVariant, string> = {
  warning:
    'text-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring',
  success:
    'text-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring',
  info: 'text-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring',
  error: 'text-status-error-icon hover:bg-muted hover:text-foreground focus-visible:ring-ring',
};

export function AlertBanner({
  variant = 'info',
  title,
  description,
  message,
  className,
  onDismiss,
}: AlertBannerProps) {
  const Icon = VARIANT_ICON[variant];
  const primary = title ?? message ?? '';
  const iconClass = ICON_CLASS[variant];
  const titleClass = TITLE_CLASS[variant];
  const closeClass = CLOSE_CLASS[variant];

  return (
    <div
      className={cn(
        'flex w-full flex-col items-stretch overflow-hidden rounded-[24px] bg-muted dark:bg-surface-container p-1',
        'shadow-[0px_10px_60px_-12px_rgba(0,0,0,0.1)]',
        className
      )}
    >
      <div
        className={cn(
          'flex w-full shrink-0 items-center gap-4 overflow-hidden rounded-[22px] border border-input bg-card p-4',
          'shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]'
        )}
      >
        <div
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-[12px] border border-border bg-secondary',
            'drop-shadow-[0px_1px_5px_rgba(0,0,0,0.05)]'
          )}
        >
          <Icon className={cn('size-4', iconClass)} strokeWidth={2} aria-hidden />
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-0 text-sm leading-5 tracking-normal">
          <p
            className={cn(
              'w-full font-semibold text-ellipsis',
              titleClass
            )}
          >
            {primary}
          </p>
          {description ? (
            <p className="w-full font-medium text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-lg outline-none',
              'focus-visible:ring-2 focus-visible:ring-offset-2',
              closeClass
            )}
            aria-label="Dismiss notification"
          >
            <X className="size-4" strokeWidth={2} aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  );
}

const DEFAULT_DURATION_MS = 3000;

export interface ActionToastOptions {
  duration?: number;
  description?: string;
}

function pushActionToast(
  variant: AlertBannerVariant,
  message: string,
  options?: ActionToastOptions
) {
  return toast.custom(
    (id) => (
      <AlertBanner
        variant={variant}
        message={message}
        description={options?.description}
        onDismiss={() => toast.dismiss(id)}
        // Mobile: full-width with 12px margin each side — matches MCP 1804:6883
        // Desktop: fixed width capped at 440px
        className="pointer-events-auto w-[calc(100vw-24px)] sm:w-[min(100vw-2rem,440px)]"
      />
    ),
    {
      duration: options?.duration ?? DEFAULT_DURATION_MS,
      classNames: {
        toast:
          'items-start !bg-transparent !border-0 !shadow-none !p-0 !w-auto [&_[data-icon]]:hidden',
      },
    }
  );
}

/** Sonner toasts using the Figma 1711-6481 alert banner. */
export const actionToast = {
  success: (message: string, opts?: ActionToastOptions) =>
    pushActionToast('success', message, opts),
  error: (message: string, opts?: ActionToastOptions) =>
    pushActionToast('error', message, opts),
  warning: (message: string, opts?: ActionToastOptions) =>
    pushActionToast('warning', message, opts),
  message: (message: string, opts?: ActionToastOptions) =>
    pushActionToast('info', message, opts),
};

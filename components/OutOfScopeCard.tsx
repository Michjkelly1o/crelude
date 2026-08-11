'use client';

// Figma: bouncer-card node 1716-3396

import { Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FeaturedIcon } from '@/components/ui/featured-icon';
import { cn } from '@/lib/utils';

interface OutOfScopeCardProps {
  message: string;
  onTryAgain: () => void;
  /** Defaults to “Outside My Expertise” (out-of-scope product ideas). */
  title?: string;
  /** Set to null to hide the footer hint. */
  footerText?: string | null;
  /**
   * Audit § 3.x — when the error surfaced a Sentry event, render a
   * truncated trace id beneath the footer so users can include it in
   * support requests. The route + boundaries log to Sentry already
   * (1.1 QUOTA_CHECK_FAILED, 1.2 PIPELINE_ABORTED, 1.3
   * REGENERATE_RACE_EXHAUSTED, 1.8 error.tsx boundary, etc.). When
   * absent, nothing renders.
   */
  traceId?: string | null;
}

export function OutOfScopeCard({
  message,
  onTryAgain,
  title = 'Outside My Expertise',
  footerText,
  traceId,
}: OutOfScopeCardProps) {
  const footer =
    footerText === undefined
      ? 'I specialise in web apps, SaaS, AI agents, and automated workflows for solo builders.'
      : footerText;

  return (
    <div className="flex flex-col items-center justify-center min-h-full px-5 lg:px-6 py-12 fade-in w-full">
      <div
        className={cn(
          // Figma 1802:8306 — outer tray: stone-100 p-[4px] rounded-[24px]
          'w-full max-w-[320px] sm:max-w-lg flex flex-col items-stretch',
          'bg-muted dark:bg-surface-container rounded-[24px] p-[4px]'
        )}
      >
        <div
          className={cn(
            'flex flex-col items-center text-center w-full',
            'bg-card border border-border rounded-[20px]',
            'shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]',
            // Figma: p-[24px] gap-[32px]
            'p-[24px] gap-[32px]'
          )}
        >
          {/* Figma icon: size-[48px] rounded-[16px] — uses FeaturedIcon md */}
          <FeaturedIcon icon={Info} type="md" />

          <div className="flex flex-col gap-[8px] items-stretch w-full tracking-normal">
            {/* Figma: font-heading text-4xl (36px) leading-10 on mobile */}
            <h2
              className={cn(
                'font-heading text-3xl sm:text-4xl leading-10 font-normal not-italic',
                'text-foreground w-full'
              )}
            >
              {title}
            </h2>
            {/* Figma: text-sm text-gray-500 */}
            <p className="font-normal text-sm leading-5 text-muted-foreground text-balance w-full">
              {message}
            </p>
          </div>

          <div className="flex flex-col items-center gap-[12px] w-full">
            {/* Figma: full-width button, rounded-[12px], stone-800 bg */}
            <Button
              hierarchy="Primary"
              size="md"
              onClick={onTryAgain}
              className="cursor-pointer w-full"
            >
              Try a Different Idea
            </Button>

            {footer ? (
              // Figma: text-xs (12px) text-gray-400 centered
              <p className="font-normal text-xs leading-4 text-muted-foreground text-balance w-full">
                {footer}
              </p>
            ) : null}

            {/*
              Audit § 3.x — surface the Sentry trace id (truncated to
              first 8 chars) so support can correlate. Hidden when
              `traceId` is missing or empty.
            */}
            {traceId ? (
              <p className="font-normal text-[11px] leading-4 text-muted-foreground/70 w-full">
                Trace id:{' '}
                <code className="rounded bg-muted px-1 py-px font-mono text-[10px] text-foreground">
                  {traceId.slice(0, 8)}
                </code>
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

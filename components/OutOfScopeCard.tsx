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
}

export function OutOfScopeCard({
  message,
  onTryAgain,
  title = 'Outside My Expertise',
  footerText,
}: OutOfScopeCardProps) {
  const footer =
    footerText === undefined
      ? 'I specialise in web apps, SaaS, AI agents, and automated workflows for solo builders.'
      : footerText;

  return (
    <div className="flex flex-col items-center justify-center min-h-full px-6 py-12 fade-in w-full">
      <div
        className={cn(
          'w-full max-w-lg flex flex-col items-stretch',
          'bg-stone-100 rounded-[24px] p-[6px]'
        )}
      >
        <div
          className={cn(
            'flex flex-col items-center text-center w-full',
            'bg-white border border-stone-200 rounded-[20px]',
            'shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]',
            'p-8 gap-10'
          )}
        >
          <FeaturedIcon icon={Info} type="lg" />

          <div className="flex flex-col gap-4 items-stretch w-full tracking-normal">
            <h2
              className={cn(
                'font-heading text-5xl leading-none font-normal not-italic',
                'text-stone-800 w-full'
              )}
            >
              {title}
            </h2>
            <p className="font-medium text-sm leading-5 text-gray-500 text-balance w-full">
              {message}
            </p>
          </div>

          <div className="flex flex-col items-center gap-3 w-full">
            <Button
              hierarchy="Primary"
              size="md"
              onClick={onTryAgain}
              className="cursor-pointer w-full max-w-[320px]"
            >
              Try a Different Idea
            </Button>

            {footer ? (
              <p className="font-medium text-xs leading-relaxed text-gray-500 text-balance w-full max-w-[320px]">
                {footer}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

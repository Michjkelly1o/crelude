'use client';

import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';
import { FeaturedIcon } from '@/components/ui/featured-icon';

// Figma: Example / step cards — node 1614-1233

export type ExampleCardType =
  | 'example-card'
  | 'example-card-hover'
  | 'step-loader'
  | 'step-loader-off';

interface ExampleCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  onClick?: () => void;
  disabled?: boolean;
  type?: ExampleCardType;
  className?: string;
}

export function ExampleCard({
  icon: Icon,
  title,
  description,
  onClick,
  disabled,
  type = 'example-card',
  className,
}: ExampleCardProps) {
  const isStepLoader = type === 'step-loader';
  const isStepLoaderOff = type === 'step-loader-off';
  const isExampleHover = type === 'example-card-hover';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        // No scale transforms on hover or active — the hover affordance
        // is color/border only (`hover:border-border hover:bg-secondary`
        // on the variant rule below). Scale lift was removed because
        // it reads as cheap, not premium.
        'group relative flex w-full max-w-full items-center border border-solid text-left transition-colors duration-150 ease-out',
        // Figma: p-[6px] outer, rounded-[20px]
        'p-[6px]',
        isStepLoaderOff &&
        'rounded-[20px] border-border-subtle bg-card',
        isStepLoader &&
        'rounded-[20px] border-border-subtle bg-card shadow-[0px_4px_10px_0px_rgba(0,0,0,0.04)]',
        !isStepLoader &&
        !isStepLoaderOff &&
        (isExampleHover
          ? 'rounded-[20px] border-border bg-secondary shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)]'
          : 'rounded-[20px] border-border-subtle bg-card shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] hover:border-border hover:bg-secondary'),
        disabled && 'cursor-not-allowed opacity-50',
        className
      )}
    >
      {/* Figma 1802:7625: exactly size-[74px] rounded-[16px] for example-card thumbnail */}
      {isStepLoader || isStepLoaderOff ? (
        <FeaturedIcon icon={Icon} type={isStepLoaderOff ? 'lg-off' : 'lg'} />
      ) : (
        // Audit § 3.9 — the dark-mode gradient used hardcoded
        // `--stone-700` / `--stone-800` CSS vars that don't follow
        // design tokens. Folded back into the same `--muted`/`--border`
        // pair used in light mode; both palettes already define those,
        // so dark mode now derives from theme rather than from a
        // parallel stone-* scale.
        <div
          className={cn(
            'flex shrink-0 items-center justify-center size-[74px] rounded-[16px] p-3',
            'bg-[radial-gradient(120%_120%_at_50%_0%,var(--muted)_0%,var(--border)_100%)]'
          )}
        >
          <div className="flex h-full w-full items-center justify-center rounded-xl border border-border bg-card p-2.5 drop-shadow-[0px_1px_5px_rgba(0,0,0,0.05)]">
            <Icon className="size-6 text-foreground" strokeWidth={2} />
          </div>
        </div>
      )}

      {/* Text section — Figma 1802:7639: px-[12px] py-[6px], gap-[2px] */}
      <div className="flex min-w-0 flex-1 items-center px-[12px] py-[6px]">
        <div className="flex min-w-0 flex-1 flex-col items-start justify-center gap-[2px]">
          <p
            className={cn(
              'w-full whitespace-normal break-words text-sm font-medium leading-5',
              isStepLoaderOff ? 'text-muted-foreground' : 'text-foreground'
            )}
          >
            {title}
          </p>
          <p className="w-full whitespace-normal break-words text-sm font-normal leading-5 text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
    </button>
  );
}

'use client';

import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';
import { FeaturedIcon, FeaturedIconType } from '@/components/ui/featured-icon';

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
  icon,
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

  const iconType: FeaturedIconType = isStepLoaderOff ? 'lg-off' : isStepLoader ? 'lg' : 'xl';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'group relative flex w-[312px] max-w-full items-center border border-solid p-1.5 text-left transition-colors',
        isStepLoaderOff &&
          'rounded-[20px] border-stone-100 bg-white',
        isStepLoader &&
          'rounded-[20px] border-stone-100 bg-white shadow-[0px_4px_10px_0px_rgba(0,0,0,0.04)]',
        !isStepLoader &&
          !isStepLoaderOff &&
          (isExampleHover
            ? 'rounded-[24px] border-stone-200 bg-stone-50 shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)]'
            : 'rounded-[24px] border-stone-100 bg-white shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] hover:border-stone-200 hover:bg-stone-50'),
        disabled && 'cursor-not-allowed opacity-50',
        className
      )}
    >
      <FeaturedIcon icon={icon} type={iconType} />

      <div className="flex min-w-0 flex-1 items-center px-3 py-2">
        <div className="flex min-w-0 flex-1 flex-col items-start justify-center gap-0.5">
          <p
            className={cn(
              'w-full whitespace-normal break-words text-base font-medium leading-6',
              isStepLoaderOff ? 'text-gray-400' : 'text-stone-800'
            )}
          >
            {title}
          </p>
          <p className="w-full whitespace-normal break-words text-sm font-normal leading-5 text-gray-400">
            {description}
          </p>
        </div>
      </div>
    </button>
  );
}

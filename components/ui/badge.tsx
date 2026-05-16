'use client';

import * as React from 'react';
import { ArrowUp } from 'lucide-react';
import { cn } from '@/lib/utils';

// Figma Node: 1619-2976
// Props match Figma exactly: color, icon (position), size

export type BadgeColor =
  | 'Primary'    // stone-100 bg, stone-200 border, stone-800 text
  | 'Primary-2'  // no bg, stone-300 border, stone-700 text
  | 'Gray'       // gray-100 bg, gray-200 border, gray-700 text
  | 'Error'      // red-50 bg, red-200 border, red-700 text
  | 'Warning'    // yellow-50 bg, yellow-200 border, yellow-700 text
  | 'Success'    // green-50 bg, green-200 border, green-700 text
  | 'Purple'     // purple-50 bg, purple-200 border, purple-700 text
  | 'Blue';      // blue-50 bg, blue-200 border, blue-700 text

export type BadgeIcon = 'Icon right' | 'Icon left';
export type BadgeSize = 'sm' | 'md' | 'lg';

export interface BadgeProps {
  label?: string;
  color?: BadgeColor;
  icon?: BadgeIcon;
  size?: BadgeSize;
  className?: string;
}

// Color → { bg, border, text, iconColor } maps
const COLOR_STYLES: Record<BadgeColor, { bg: string; border: string; text: string }> = {
  'Primary':   { bg: 'bg-stone-100',  border: 'border-stone-200',  text: 'text-stone-800' },
  'Primary-2': { bg: '',              border: 'border-stone-300',   text: 'text-stone-700' },
  'Gray':      { bg: 'bg-gray-100',   border: 'border-gray-200',   text: 'text-gray-700'  },
  'Error':     { bg: 'bg-red-50',     border: 'border-red-200',    text: 'text-red-700'   },
  'Warning':   { bg: 'bg-yellow-50',  border: 'border-yellow-200', text: 'text-yellow-700'},
  'Success':   { bg: 'bg-green-50',   border: 'border-green-200',  text: 'text-green-700' },
  'Purple':    { bg: 'bg-purple-50',  border: 'border-purple-200', text: 'text-purple-700'},
  'Blue':      { bg: 'bg-blue-50',    border: 'border-blue-200',   text: 'text-blue-700'  },
};

// Size → { textSize, py, plLeft, prRight, plRight, prLeft }
// "Icon right" has: pl bigger, pr smaller (label left, icon right)
// "Icon left"  has: pl smaller, pr bigger (icon left, label right)
const SIZE_STYLES: Record<BadgeSize, { text: string; py: string; plIconRight: string; prIconRight: string; plIconLeft: string; prIconLeft: string }> = {
  sm: { text: 'text-xs leading-4', py: 'py-[2px]', plIconRight: 'pl-[8px]',  prIconRight: 'pr-[6px]', plIconLeft: 'pl-[6px]',  prIconLeft: 'pr-[8px]'  },
  md: { text: 'text-sm leading-5', py: 'py-[2px]', plIconRight: 'pl-[10px]', prIconRight: 'pr-[8px]', plIconLeft: 'pl-[10px]', prIconLeft: 'pr-[8px]'  },
  lg: { text: 'text-sm leading-5', py: 'py-[4px]', plIconRight: 'pl-[12px]', prIconRight: 'pr-[10px]',plIconLeft: 'pl-[12px]', prIconLeft: 'pr-[10px]' },
};

export function Badge({
  label = 'Label',
  color = 'Gray',
  icon = 'Icon right',
  size = 'sm',
  className,
}: BadgeProps) {
  const { bg, border, text } = COLOR_STYLES[color];
  const { text: textSize, py, plIconRight, prIconRight, plIconLeft, prIconLeft } = SIZE_STYLES[size];

  const isIconRight = icon === 'Icon right';
  const pl = isIconRight ? plIconRight : plIconLeft;
  const pr = isIconRight ? prIconRight : prIconLeft;

  const iconEl = (
    <div className="overflow-clip relative shrink-0 size-[12px] flex items-center justify-center">
      <ArrowUp className={cn('size-3', text)} strokeWidth={2} />
    </div>
  );

  return (
    <div className={cn('flex items-start relative', className)}>
      <div
        className={cn(
          'border border-solid flex gap-[4px] items-center justify-center relative rounded-[16px] shrink-0',
          bg, border, py, pl, pr
        )}
      >
        {!isIconRight && iconEl}
        <p className={cn('font-medium text-center whitespace-nowrap relative shrink-0', textSize, text)}>
          {label}
        </p>
        {isIconRight && iconEl}
      </div>
    </div>
  );
}

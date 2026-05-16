'use client';

import { cn } from '@/lib/utils';

interface LogoProps {
  className?: string;
  iconOnly?: boolean;
}

/**
 * App logo component.
 * Matches the "Logo" component in Figma.
 */
export function Logo({ className, iconOnly = false }: LogoProps) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 select-none',
        iconOnly && 'w-full justify-center',
        className
      )}
    >
      <div className="flex items-center justify-center size-8 shrink-0">
        {/* Logo icon - Using an SVG that resembles the Figma design */}
        <svg 
          width="25" 
          height="24" 
          viewBox="0 0 25 24" 
          fill="none" 
          xmlns="http://www.w3.org/2000/svg"
          className="size-full"
        >
          <path 
            d="M12.5 2C6.98 2 2.5 6.48 2.5 12C2.5 17.52 6.98 22 12.5 22C18.02 22 22.5 17.52 22.5 12C22.5 6.48 18.02 2 12.5 2ZM12.5 20C8.09 20 4.5 16.41 4.5 12C4.5 7.59 8.09 4 12.5 4C16.91 4 20.5 7.59 20.5 12C20.5 16.41 16.91 20 12.5 20Z" 
            fill="#FB2C36" 
          />
          <path 
            d="M12.5 7C9.74 7 7.5 9.24 7.5 12C7.5 14.76 9.74 17 12.5 17C15.26 17 17.5 14.76 17.5 12C17.5 9.24 15.26 7 12.5 7Z" 
            fill="#FB2C36" 
          />
        </svg>
      </div>
      {!iconOnly && (
        <span className="font-semibold text-lg tracking-tight text-stone-800 font-sans">
          Kanalabs
        </span>
      )}
    </div>
  );
}

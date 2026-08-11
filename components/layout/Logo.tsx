'use client';

import Image from 'next/image';
import { cn } from '@/lib/utils';

interface LogoProps {
  className?: string;
  iconOnly?: boolean;
}

/**
 * App logo (Crelude).
 *
 * Serves two theme-locked variants via CSS visibility rather than a
 * `useTheme()` hook — that avoids a hydration flash (the theme resolves
 * AFTER the first paint, so a hook-driven swap would render the wrong
 * variant for one frame). Both images ship in the HTML; the active
 * `.dark` class on `<html>` (set by ThemeProvider) toggles which one is
 * visible via Tailwind's `dark:` variant.
 *
 * Assets live under `public/logo/` so `next/image` can serve them with
 * automatic optimization, lazy-loading, and correct cache headers.
 * Copy relationship:
 *   - `light-logo.webp` = BLACK mark, meant for LIGHT-mode backgrounds
 *   - `dark-logo.webp`  = WHITE mark, meant for DARK-mode backgrounds
 */
export function Logo({ className, iconOnly = false }: LogoProps) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 select-none',
        iconOnly && 'w-full justify-center',
        className,
      )}
    >
      <div className="relative flex items-center justify-center size-8 shrink-0">
        {/* Light-mode logo — black mark on light bg. Visible by default,
            hidden when the `.dark` class is on <html>. */}
        <Image
          src="/logo/light-logo.webp"
          alt="Crelude logo"
          width={32}
          height={32}
          priority
          className="size-full object-contain dark:hidden"
        />
        {/* Dark-mode logo — white mark on dark bg. Hidden by default,
            revealed when the `.dark` class is on <html>. */}
        <Image
          src="/logo/dark-logo.webp"
          alt=""
          aria-hidden
          width={32}
          height={32}
          priority
          className="size-full object-contain hidden dark:block"
        />
      </div>
      {!iconOnly && (
        <span className="font-semibold text-lg tracking-tight text-foreground font-sans">
          Crelude
        </span>
      )}
    </div>
  );
}

'use client';

import { MonitorSmartphone, SunMedium, Moon } from 'lucide-react';
import { useTheme } from 'next-themes';
import { cn } from '@/lib/utils';

export function ThemeSelector() {
  /*
   * Phase 6.8 — was `useEffect(setMounted(true), [])` for hydration safety.
   * That pattern triggers a guaranteed double render: first paint shows the
   * skeleton, then the effect fires and re-renders the real chrome.
   *
   * `next-themes` already gives us a hydration signal for free: `theme` is
   * `undefined` on SSR + first client render, then defined after the
   * provider syncs the OS / cookie / system value. Branching on that
   * delivers the same anti-flash skeleton with zero `setState` in effect.
   */
  const { theme, setTheme } = useTheme();

  if (theme === undefined) {
    return (
      <div className="flex items-center gap-[2px] p-[2px] rounded-full border border-border-subtle opacity-0">
        <div className="size-8 rounded-full" />
        <div className="size-8 rounded-full" />
        <div className="size-8 rounded-full" />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-[2px] p-[2px] rounded-full border border-border-subtle shrink-0">
      <button
        type="button"
        onClick={() => setTheme('system')}
        className={cn(
          'flex items-center justify-center size-8 rounded-full transition-colors shrink-0',
          theme === 'system' ? 'bg-muted' : 'hover:bg-secondary'
        )}
      >
        <MonitorSmartphone className="size-4 text-foreground" />
        <span className="sr-only">System Theme</span>
      </button>

      <button
        type="button"
        onClick={() => setTheme('light')}
        className={cn(
          'flex items-center justify-center size-8 rounded-full transition-colors shrink-0',
          theme === 'light' ? 'bg-muted' : 'hover:bg-secondary'
        )}
      >
        <SunMedium className="size-4 text-foreground" />
        <span className="sr-only">Light Theme</span>
      </button>

      <button
        type="button"
        onClick={() => setTheme('dark')}
        className={cn(
          'flex items-center justify-center size-8 rounded-full transition-colors shrink-0',
          theme === 'dark' ? 'bg-muted' : 'hover:bg-secondary'
        )}
      >
        <Moon className="size-4 text-foreground" />
        <span className="sr-only">Dark Theme</span>
      </button>
    </div>
  );
}

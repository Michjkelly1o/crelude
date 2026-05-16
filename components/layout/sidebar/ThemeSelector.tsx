'use client';

import { MonitorSmartphone, SunMedium, Moon } from 'lucide-react';
import { useTheme } from 'next-themes';
import { cn } from '@/lib/utils';
import { useEffect, useState } from 'react';

export function ThemeSelector() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // Avoid hydration mismatch
  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="flex items-center gap-[2px] p-[2px] rounded-full border border-stone-100 opacity-0">
        <div className="size-8 rounded-full" />
        <div className="size-8 rounded-full" />
        <div className="size-8 rounded-full" />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-[2px] p-[2px] rounded-full border border-stone-100 shrink-0">
      <button
        type="button"
        onClick={() => setTheme('system')}
        className={cn(
          'flex items-center justify-center size-8 rounded-full transition-colors shrink-0',
          theme === 'system' ? 'bg-stone-100' : 'hover:bg-stone-50'
        )}
      >
        <MonitorSmartphone className="size-4 text-stone-800" />
        <span className="sr-only">System Theme</span>
      </button>

      <button
        type="button"
        onClick={() => setTheme('light')}
        className={cn(
          'flex items-center justify-center size-8 rounded-full transition-colors shrink-0',
          theme === 'light' ? 'bg-stone-100' : 'hover:bg-stone-50'
        )}
      >
        <SunMedium className="size-4 text-stone-800" />
        <span className="sr-only">Light Theme</span>
      </button>

      <button
        type="button"
        onClick={() => setTheme('dark')}
        className={cn(
          'flex items-center justify-center size-8 rounded-full transition-colors shrink-0',
          theme === 'dark' ? 'bg-stone-100' : 'hover:bg-stone-50'
        )}
      >
        <Moon className="size-4 text-stone-800" />
        <span className="sr-only">Dark Theme</span>
      </button>
    </div>
  );
}

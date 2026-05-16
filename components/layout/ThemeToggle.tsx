'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

interface ThemeToggleProps {
  isCollapsed?: boolean;
}

export function ThemeToggle({ isCollapsed = false }: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <Skeleton className={cn('h-9 w-full rounded-md', isCollapsed && 'mx-auto h-9 w-9')} />;
  }

  const isDark = resolvedTheme === 'dark';

  return (
    <Button
      type="button"
      hierarchy="Link color"
      size="md"
      icon="Only"
      className={cn(
        'h-9 w-full justify-start gap-2 px-2 text-muted-foreground hover:text-foreground',
        isCollapsed && 'justify-center px-0'
      )}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
    >
      {isDark ? (
        <Moon className="h-4 w-4 shrink-0" aria-hidden />
      ) : (
        <Sun className="h-4 w-4 shrink-0" aria-hidden />
      )}
      {!isCollapsed && <span className="text-sm">Theme</span>}
    </Button>
  );
}

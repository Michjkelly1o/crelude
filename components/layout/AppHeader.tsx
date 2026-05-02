'use client';

import { Layers, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface AppHeaderProps {
  onNewBlueprint?: () => void;
  showNewButton?: boolean;
}

export function AppHeader({
  onNewBlueprint,
  showNewButton = false,
}: AppHeaderProps) {
  return (
    <header className="h-14 border-b border-border bg-background/95 backdrop-blur-sm flex items-center px-3 gap-2 flex-shrink-0 sticky top-0 z-30">
      {/* Logo + title */}
      <div className="flex items-center gap-2.5 flex-1 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0 shadow-sm">
          <Layers className="w-4 h-4 text-primary-foreground" />
        </div>
        <div className="flex flex-col leading-tight min-w-0">
          <span className="font-semibold text-sm text-foreground truncate">
            Tech Blueprint Architect
          </span>
          <span className="text-[11px] text-muted-foreground hidden sm:block">
            AI-powered technical planning
          </span>
        </div>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-2 flex-shrink-0">
        {showNewButton && (
          <Button
            variant="outline"
            size="sm"
            onClick={onNewBlueprint}
            className="gap-1.5 text-xs h-8"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Blueprint</span>
            <span className="sm:hidden">New</span>
          </Button>
        )}
        <span
          className={cn(
            'text-[11px] font-medium px-2 py-0.5 rounded-full',
            'bg-primary/10 text-primary border border-primary/20'
          )}
        >
          Demo MVP
        </span>
      </div>
    </header>
  );
}

'use client';

import { MoreVertical, Pin, Pencil, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { ListMenu } from './ListMenu';

interface MoreDropdownProps {
  className?: string;
  isPinned?: boolean;
  onPin: () => void;
  onRename: () => void;
  onDelete: () => void;
  isMini?: boolean;
}

export function MoreDropdown({
  className,
  isPinned,
  onPin,
  onRename,
  onDelete,
  isMini = false,
}: MoreDropdownProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        type="button"
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'flex items-center justify-center shrink-0 rounded-[10px] transition-colors group/morebtn outline-none',
          isMini ? 'size-9' : 'size-11 bg-secondary hover:bg-muted',
          className
        )}
      >
        <div
          className={cn(
            'flex items-center justify-center rounded-[10px] transition-colors',
            isMini
              ? 'size-[32px] bg-transparent group-hover/morebtn:bg-card dark:group-hover/morebtn:bg-card group-hover/morebtn:border-border group-hover/morebtn:border dark:group-hover/morebtn:border-border dark:group-hover/morebtn:border group-data-[state=open]/morebtn:bg-card group-data-[state=open]/morebtn:border-border'
              : 'size-[36px] bg-card shadow-dropdown dark:shadow-none'
          )}
        >
          <MoreVertical className="size-4 text-foreground dark:group-hover/morebtn:text-foreground" />
        </div>
      </DropdownMenuTrigger>

      {/* Width: no explicit override — inherits the primitive's
          `min-w-[220px]` so this matches every other dropdown in the
          app (ExportActions ⋯, Profile, etc.). */}
      <DropdownMenuContent
        align="end"
        className="p-1.5 flex flex-col gap-0 rounded-xl border border-border shadow-[0px_4px_10px_0px_rgba(0,0,0,0.04)]"
      >
        <ListMenu
          onClick={onPin}
          leftIcon={<Pin className="size-4" />}
          label={isPinned ? 'Unpin' : 'Pin'}
          variant="sm"
        />

        <ListMenu
          onClick={onRename}
          leftIcon={<Pencil className="size-4" />}
          label="Rename"
          variant="sm"
        />

        <ListMenu
          onClick={onDelete}
          leftIcon={<Trash2 className="size-4 text-destructive!" />}
          label="Delete"
          variant="sm"
          // Tailwind v4 important (suffix `!`) is load-bearing here:
          // the primitive `DropdownMenuItem` ships with
          // `not-data-[variant=destructive]:focus:**:text-accent-foreground`
          // which has specificity (0,2,0) — the `:not([attr]):focus`
          // combo outranks our `:focus *` (0,1,0). Same cascade order
          // doesn't help when specificity differs, so `!` is the only
          // way to keep the label red when Base UI sets `:focus` on
          // the item (which it does the moment the cursor enters).
          // `**:text-destructive!` paints every descendant red across
          // every state — default, hover, focus, keyboard-highlighted.
          className="**:text-destructive!"
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

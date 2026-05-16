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
          isMini ? 'size-9' : 'size-11 bg-stone-50 hover:bg-stone-100',
          className
        )}
      >
        <div
          className={cn(
            'flex items-center justify-center rounded-[10px] transition-colors',
            isMini
              ? 'size-[32px] bg-transparent group-hover/morebtn:bg-white group-hover/morebtn:border-stone-200 group-hover/morebtn:border group-hover/morebtn:shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)] group-data-[state=open]/morebtn:bg-white group-data-[state=open]/morebtn:border-stone-200'
              : 'size-[36px] bg-white shadow-dropdown'
          )}
        >
          <MoreVertical className="size-4 text-stone-800" />
        </div>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-[180px] p-2 flex flex-col gap-0 rounded-xl border border-stone-200 shadow-lg"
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
          leftIcon={<Trash2 className="size-4" />}
          label="Delete"
          variant="sm"
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

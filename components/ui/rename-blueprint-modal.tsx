'use client';

// Figma Node: 1633-69660 — Rename Blueprint Modal
// Pencil icon, title "Rename this blueprint"
// Input field pre-filled with current title, stone-800 Rename button

import { useState, useEffect } from 'react';
import { Pencil } from 'lucide-react';
import { ModalShell } from '@/components/ui/modal-shell';
import { TextInput } from '@/components/ui/text-input';
import { cn } from '@/lib/utils';

export interface RenameBlueprintModalProps {
  open: boolean;
  onClose: () => void;
  /** Current title to pre-fill the input */
  currentTitle: string;
  onConfirm: (newTitle: string) => void;
}

export function RenameBlueprintModal({
  open,
  onClose,
  currentTitle,
  onConfirm,
}: RenameBlueprintModalProps) {
  const [value, setValue] = useState(currentTitle);

  // Sync when modal reopens with a different title
  useEffect(() => {
    if (open) setValue(currentTitle);
  }, [open, currentTitle]);

  const isValid = value.trim().length > 0;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      icon={Pencil}
      title="Rename this blueprint"
      confirmLabel="Rename"
      variant="default"
      confirmDisabled={!isValid}
      onConfirm={() => {
        if (isValid) {
          onConfirm(value.trim());
          onClose();
        }
      }}
    >
      {/* Figma input field — stone-300 border, stone-100 focus ring */}
      <div className="w-full">
        <div
          className={cn(
            'bg-white border border-stone-300 flex gap-[8px] items-center overflow-clip px-[14px] py-[10px] relative rounded-[8px] w-full transition-all',
            'shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05),0px_0px_0px_2px_#f4f4f1]',
            'focus-within:shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05),0px_0px_0px_2px_#d6d3d1]'
          )}
        >
          <TextInput
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && isValid) {
                onConfirm(value.trim());
                onClose();
              }
            }}
            placeholder="Blueprint title..."
            className="flex-1"
          />
        </div>
      </div>
    </ModalShell>
  );
}

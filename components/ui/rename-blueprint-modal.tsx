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
  // Audit § 3.8 — show an inline error ONLY when the user has typed
  // something visible but it's all whitespace. An empty field is the
  // initial state and shouldn't display an error.
  const showWhitespaceError = value.length > 0 && !isValid;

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
            'bg-card border flex gap-[8px] items-center overflow-clip px-[14px] py-[10px] relative rounded-[8px] w-full transition-all',
            'shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05)] ring-2',
            // Audit § 3.8 — color the ring + border red when the value
            // is whitespace-only so users see *why* Rename is disabled.
            showWhitespaceError
              ? 'border-destructive ring-destructive/30 focus-within:ring-destructive'
              : 'border-input ring-muted focus-within:ring-ring',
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
            aria-invalid={showWhitespaceError || undefined}
            aria-describedby={showWhitespaceError ? 'rename-blueprint-error' : undefined}
          />
        </div>
        {showWhitespaceError ? (
          <p
            id="rename-blueprint-error"
            role="alert"
            className="mt-1.5 text-xs text-destructive"
          >
            Title can&apos;t be only spaces — enter some text.
          </p>
        ) : null}
      </div>
    </ModalShell>
  );
}

'use client';

/**
 * Tiny rename modal scoped to a single version. Mirrors the visual chrome of
 * `RenameBlueprintModal` so users see the same pattern when renaming
 * blueprint titles vs. version names — same icon, same shape, same buttons.
 *
 * Adds a "Reset to default name" affordance: pass `name: null` upstream to
 * revert to the auto-generated `"<Date>, <Time>"` format the panel renders.
 */

import { useState } from 'react';
import { Pencil } from 'lucide-react';

import { ModalShell } from '@/components/ui/modal-shell';
import { TextInput } from '@/components/ui/text-input';
import { cn } from '@/lib/utils';

export interface RenameVersionModalProps {
  open: boolean;
  onClose: () => void;
  currentName: string;
  /** True when the version currently has a custom (user-set) name. */
  hasCustomName: boolean;
  /** `null` = revert to default; otherwise the new custom name. */
  onConfirm: (name: string | null) => void;
}

export function RenameVersionModal({
  open,
  onClose,
  currentName,
  hasCustomName,
  onConfirm,
}: RenameVersionModalProps) {
  // Reset-input-on-prop-change pattern: instead of syncing in useEffect,
  // we compare the captured `session` against the live prop during render
  // and reset both in a single setState — this is the React-sanctioned
  // replacement for `getDerivedStateFromProps`. setState during render is
  // legal when it's a self-update on the SAME component.
  const [{ session, value }, setState] = useState({
    session: currentName,
    value: currentName,
  });
  if (open && session !== currentName) {
    setState({ session: currentName, value: currentName });
  }
  const setValue = (next: string) => setState((p) => ({ ...p, value: next }));

  const trimmed = value.trim();
  const isValid = trimmed.length > 0;
  // Saving the SAME default name as a custom value would be confusing — block it.
  const isNoOp = trimmed === currentName && !hasCustomName;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      icon={Pencil}
      title="Name this version"
      description="Give this version a memorable name so you can recognize it later."
      confirmLabel="Save"
      variant="default"
      confirmDisabled={!isValid || isNoOp}
      onConfirm={() => {
        if (isValid && !isNoOp) {
          onConfirm(trimmed);
          onClose();
        }
      }}
    >
      <div className="w-full">
        <div
          className={cn(
            'bg-card border border-input flex gap-[8px] items-center overflow-clip px-[14px] py-[10px] relative rounded-[8px] w-full transition-all',
            'shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05)] ring-2 ring-muted focus-within:ring-ring',
          )}
        >
          <TextInput
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && isValid && !isNoOp) {
                onConfirm(trimmed);
                onClose();
              }
            }}
            placeholder="Version name..."
            className="flex-1"
          />
        </div>
        {hasCustomName && (
          <button
            type="button"
            onClick={() => {
              onConfirm(null);
              onClose();
            }}
            className="mt-2 text-xs text-emphasis-muted underline-offset-2 hover:underline focus-visible:outline-none focus-visible:underline"
          >
            Reset to default name
          </button>
        )}
      </div>
    </ModalShell>
  );
}

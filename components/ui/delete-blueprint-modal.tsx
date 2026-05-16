'use client';

// Figma Node: 1633-69509 — Delete Blueprint Modal
// Trash icon, title "Delete blueprint?", destructive red Delete button

import { Trash2 } from 'lucide-react';
import { ModalShell } from '@/components/ui/modal-shell';

export interface DeleteBlueprintModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function DeleteBlueprintModal({ open, onClose, onConfirm }: DeleteBlueprintModalProps) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      icon={Trash2}
      title="Delete blueprint?"
      description="Deleting the blueprint removes all generated result & workflow information."
      confirmLabel="Delete"
      variant="destructive"
      onConfirm={() => {
        onConfirm();
        onClose();
      }}
    />
  );
}

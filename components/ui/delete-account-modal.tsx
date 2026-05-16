'use client';

// Figma Node: 1628-7804 — Delete Account Modal
// Trash icon, title "Ready to say goodbye?", destructive red Delete button

import { Trash2 } from 'lucide-react';
import { ModalShell } from '@/components/ui/modal-shell';

export interface DeleteAccountModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function DeleteAccountModal({ open, onClose, onConfirm }: DeleteAccountModalProps) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      icon={Trash2}
      title="Ready to say goodbye?"
      description="Deleting the account permanently removes all generated data & information. Please confirm if this action should proceed."
      confirmLabel="Delete"
      variant="destructive"
      onConfirm={() => {
        onConfirm();
        onClose();
      }}
    />
  );
}

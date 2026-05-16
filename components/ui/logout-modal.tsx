'use client';

// Figma Node: 1625-7976 — Logout Modal
// LogOut icon, title "Leaving so soon?", destructive red Log Out button

import { LogOut } from 'lucide-react';
import { ModalShell } from '@/components/ui/modal-shell';

export interface LogoutModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function LogoutModal({ open, onClose, onConfirm }: LogoutModalProps) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      icon={LogOut}
      title="Leaving so soon?"
      description="The current session will be securely closed and All workflow progress is safely stored."
      confirmLabel="Log Out"
      variant="destructive"
      onConfirm={() => {
        onConfirm();
        onClose();
      }}
    />
  );
}

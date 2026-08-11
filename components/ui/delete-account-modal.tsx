'use client';

/**
 * Delete Account modal (audit 2026-07-01 — H5 safeguard).
 *
 * The account-delete API (`POST /api/account/delete`) requires a
 * `{ confirm: "<email>" }` body that matches the caller's Clerk
 * primary email. This modal collects that email BEFORE the destructive
 * action fires, matching the exact API contract:
 *
 *   - `Delete` button stays disabled until the typed value matches
 *     the user's real email (case-insensitive, trimmed).
 *   - Value passed to `onConfirm(email)`; the caller forwards it to
 *     the API as-is.
 *
 * The old zero-input "Delete" flow allowed one misfired click to wipe
 * an account. Requiring the email is defense-in-depth on top of the
 * server check: if the UI is bypassed (custom curl), the server still
 * requires the same match.
 *
 * Figma Node: 1628-7804.
 */

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { ModalShell } from '@/components/ui/modal-shell';

export interface DeleteAccountModalProps {
  open: boolean;
  onClose: () => void;
  /**
   * Called with the user's typed email once it matches the expected
   * value (validation happens inside this component). The caller
   * forwards it to `/api/account/delete` as the `confirm` body field.
   */
  onConfirm: (typedEmail: string) => void;
  /**
   * The user's primary email — pulled from Clerk in the parent
   * (profile-modal). Used for the client-side match check + rendered
   * inline in the prompt so users don't have to switch contexts to
   * find their own email.
   */
  expectedEmail: string;
}

export function DeleteAccountModal({
  open,
  onClose,
  onConfirm,
  expectedEmail,
}: DeleteAccountModalProps) {
  const [typed, setTyped] = useState('');
  // Track last-seen `open` so we can reset the typed value during
  // render when the modal reopens. Using the render-body reset
  // pattern (over `useEffect`) side-steps the React compiler's
  // "cascading render" warning — the reset happens exactly once
  // per transition, no extra effect run required.
  const [lastOpen, setLastOpen] = useState(open);
  if (lastOpen !== open) {
    setLastOpen(open);
    if (open) setTyped('');
  }

  const matches =
    typed.trim().length > 0 &&
    typed.trim().toLowerCase() === expectedEmail.trim().toLowerCase();

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      icon={Trash2}
      title="Ready to say goodbye?"
      description={`Type your email — ${expectedEmail} — to confirm. This permanently removes all your generated blueprints and cannot be undone.`}
      confirmLabel="Delete"
      variant="destructive"
      confirmDisabled={!matches}
      onConfirm={() => {
        if (!matches) return;
        onConfirm(typed.trim());
        onClose();
      }}
    >
      <input
        type="email"
        autoComplete="off"
        aria-label="Type your email to confirm account deletion"
        placeholder="you@example.com"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        className="w-full rounded-[10px] border border-border bg-secondary/40 px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-foreground/40"
      />
    </ModalShell>
  );
}

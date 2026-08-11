'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useUser, useClerk } from '@clerk/nextjs';
import { Check, Pencil, BadgeCheck, AlertCircle, X } from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { Divider } from '@/components/ui/divider';
import { DeleteAccountModal } from '@/components/ui/delete-account-modal';
import { actionToast } from '@/components/ui/alert-banner';
import { Button } from '@/components/ui/button';
import { TextInput } from '@/components/ui/text-input';
import { GrainGradient } from '@paper-design/shaders-react';
import { useTheme } from 'next-themes';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';

export interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
}

/** Returns up to 2 uppercase initials from a full name, e.g. "Hizkia Surya" → "HS" */
function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

/** Consistent colour derived from the name string so the avatar isn't random each render */
function getAvatarColor(name: string): string {
  const PALETTE = [
    'bg-orange-600',
    'bg-amber-600',
    'bg-emerald-700',
    'bg-teal-700',
    'bg-sky-700',
    'bg-indigo-600',
    'bg-violet-700',
    'bg-rose-700',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

function formatJoinedDate(date: Date | null | undefined): string {
  if (!date) return '—';
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

export function ProfileModal({ open, onClose }: ProfileModalProps) {
  const { signOut } = useClerk();
  const { user } = useUser();
  const overlayRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Trap focus inside the profile card — but yield to the delete-account modal
  // (its own ModalShell trap takes over) while it's open.
  useFocusTrap(cardRef, open && !deleteModalOpen);

  async function handleSaveName() {
    if (!user || isSaving) return;
    const trimmed = name.trim();
    if (!trimmed) {
      actionToast.error('Name cannot be empty.');
      return;
    }
    const [firstName, ...rest] = trimmed.split(/\s+/);
    const lastName = rest.join(' ');
    setIsSaving(true);
    try {
      await user.update({ firstName, lastName });
      setIsEditing(false);
      actionToast.success('Profile updated', {
        description: 'Your name has been saved to your account.',
      });
    } catch (err) {
      console.error('Profile name update failed:', err);
      actionToast.error('Could not save your name. Try again in a moment.');
    } finally {
      setIsSaving(false);
    }
  }

  /**
   * Delete-account confirm handler. The modal passes the email the
   * user typed — we forward it as `confirm` in the request body so
   * the server can enforce the H5 safeguard end-to-end. See
   * `/api/account/delete/route.ts` for the matching contract.
   */
  async function handleConfirmDeleteAccount(typedEmail: string) {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: typedEmail }),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null) as { error?: string } | null;
        throw new Error(payload?.error ?? `HTTP ${res.status}`);
      }
      // Tear down the local Clerk session and bounce to sign-in.
      await signOut({ redirectUrl: '/sign-in' });
    } catch (err) {
      console.error('Account deletion failed:', err);
      actionToast.error(
        err instanceof Error ? err.message : 'Account deletion failed. Try again in a moment.'
      );
      setIsDeleting(false);
    }
  }

  // Derive real data from Clerk
  const avatarUrl = user?.imageUrl ?? null;
  const fullName = user?.fullName || user?.firstName || 'User';
  const email = user?.primaryEmailAddress?.emailAddress ?? '—';
  const isEmailVerified = user?.primaryEmailAddress?.verification?.status === 'verified';
  const joinedDate = formatJoinedDate(user?.createdAt ?? null);

  // Editable name (local state, pre-seeded from Clerk)
  const [name, setName] = useState(fullName);
  // Keep in sync if user data loads after mount
  useEffect(() => { setName(fullName); }, [fullName]);

  const initials = getInitials(name || fullName);
  const avatarBg = getAvatarColor(name || fullName);

  // Close on Escape
  useEffect(() => {
    if (!open) {
      setIsEditing(false);
      return;
    }
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleteModalOpen) onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose, deleteModalOpen]);

  if (!open) return null;

  const avatarNode = avatarUrl ? (
    <Image src={avatarUrl} alt={name} fill sizes="80px" className="object-cover" />
  ) : (
    <div className={cn('w-full h-full flex items-center justify-center', avatarBg)}>
      <span className="text-white font-semibold text-2xl leading-none select-none">
        {initials}
      </span>
    </div>
  );

  const modal = (
    // Centered on all sizes — NOT a bottom sheet (MCP confirms this)
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
      aria-label="Profile settings"
    >
      <div ref={overlayRef} className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />

      {/* Figma 1802:9097 — rounded-[24px], full-width on mobile via mx-4, max-w-[600px] desktop */}
      <div ref={cardRef} className="relative z-10 bg-card flex flex-col overflow-clip
        rounded-[24px]
        shadow-xl w-full max-w-[380px] sm:max-w-[600px]
        max-h-[92dvh] overflow-y-auto"
      >
        {/* Content */}
        <div className="flex flex-col w-full relative pb-6">

          {/* X close button — top-right, overlaid on cover */}
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="absolute top-4 right-4 z-20 flex size-8 items-center justify-center rounded-full bg-card text-foreground hover:bg-card hover:text-muted-foreground transition-colors"
          >
            <X className="size-4" />
          </button>

          {/* Header Cover & Avatar — Figma: dark stone bg, h-[82px], avatar size-[68px] */}
          <div className="relative w-full pt-2 px-2 lg:px-4 pb-5">
            {/* Cover — GrainGradient shader, adapts to light/dark like GradientBackground */}
            <div className="absolute top-2 left-2 right-2 h-[72px] rounded-t-[20px] rounded-b-[20px] overflow-hidden">
              <GrainGradient
                style={{ width: '100%', height: '100%' }}
                colorBack={isDark ? 'hsl(60, 20%, 96%)' : 'hsl(20, 14%, 8%)'}
                softness={0.9}
                intensity={isDark ? 0.4 : 0.4}
                noise={0.08}
                shape="corners"
                offsetX={0}
                offsetY={0}
                scale={2}
                rotation={0}
                speed={1.5}
                colors={isDark ? [
                  'hsla(20, 75%, 44%, 0.70)',
                  'hsla(30, 18%, 93%, 1.00)',
                  'hsla(27, 43%, 96%, 1.00)',
                ] : [
                  'hsla(24, 89%, 28%, 1.00)',
                  'hsl(20, 10%, 10%)',
                  'hsl(20, 8%, 12%)',
                ]}
              />
            </div>

            {/* Avatar & Info */}
            <div className="relative z-10 flex flex-col items-start px-3 pt-[40px]">
              {/* Figma: size-[68px] rounded-full border-[2.125px] border-white shadow-sm */}
              <div className="relative size-[68px] rounded-full border-[2.125px] border-card shadow-sm bg-card overflow-hidden shrink-0">
                {avatarNode}
              </div>

              <div className="mt-2">
                {/* Figma: text-base/semibold */}
                <h2 className="font-semibold text-base leading-6 text-foreground">{name}</h2>
                <p className="font-normal text-sm leading-5 text-muted-foreground">{email}</p>
              </div>
            </div>
          </div>

          {/* Form Fields — Figma body: px-[8px] gap-[20px] */}
          <div className="flex flex-col gap-5 px-5 lg:px-6">
            <Divider type="no-text" />

            {/* Name — Figma 1802:9113: label text-sm/medium, input + pencil size-[40px] rounded-[12px] */}
            <div className="flex flex-col gap-[6px] w-full">
              <p className="font-medium text-foreground text-sm leading-5">Name</p>
              <div className="flex gap-[8px] items-center w-full">
                <div className={cn(
                  "flex-1 bg-card border border-input rounded-[8px] px-[14px] py-[10px] shadow-sm transition-all",
                  isEditing && 'border-ring shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05),0px_0px_0px_2px_var(--ring)]'
                )}>
                  {isEditing ? (
                    <TextInput
                      autoFocus
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full leading-tight"
                    />
                  ) : (
                    <p className="text-muted-foreground text-base">{name}</p>
                  )}
                </div>
                {/* Figma: pencil button → check (save) icon when editing */}
                <Button
                  hierarchy="Secondary gray"
                  size="sm"
                  icon="Only"
                  className="shrink-0 size-[40px]"
                  disabled={isSaving}
                  onClick={() => {
                    if (isEditing) {
                      void handleSaveName();
                    } else {
                      setIsEditing(true);
                    }
                  }}
                >
                  {isEditing ? <Check className="size-4" /> : <Pencil className="size-4" />}
                </Button>
              </div>
            </div>

            {/* Email — Figma 1802:9119: same layout, pencil disabled */}
            <div className="flex flex-col gap-[6px] w-full">
              <p className="font-medium text-foreground text-sm leading-5">Email</p>
              <div className="flex flex-col gap-[6px]">
                <div className="flex gap-[8px] items-center w-full">
                  <div className="flex-1 bg-card border border-input rounded-[8px] px-[14px] py-[10px] shadow-sm">
                    <p className="text-muted-foreground text-base">{email}</p>
                  </div>
                  <Button
                    hierarchy="Secondary gray"
                    size="sm"
                    icon="Only"
                    className="shrink-0 size-[40px] opacity-40 cursor-not-allowed"
                    disabled
                  >
                    <Pencil className="size-4" />
                  </Button>
                </div>
                <div>
                  {isEmailVerified ? (
                    <div className="inline-flex items-center gap-1 bg-verified-bg border border-verified-border px-2 py-0.5 rounded-full">
                      <BadgeCheck className="size-3 text-verified-icon" />
                      <span className="font-medium text-xs text-verified-text">Verified</span>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1 bg-muted border border-border px-2 py-0.5 rounded-full">
                      <AlertCircle className="size-3 text-muted-foreground" />
                      <span className="font-medium text-xs text-muted-foreground">Unverified</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/*
              Audit § 3.x — "Last active" used to render a hardcoded
              "1 hour ago" string that was wrong for everyone. Clerk
              exposes `user.lastSignInAt` if it ever needs to come back;
              for now the design ships Joined date only rather than
              fake data.
            */}
            <div className="flex gap-4 items-start w-full">
              <div className="flex-1">
                <p className="font-medium text-foreground text-sm leading-5">Joined date</p>
                <p className="text-muted-foreground text-sm mt-0.5">{joinedDate}</p>
              </div>
            </div>

            <Divider type="no-text" />

            {/* Delete Account Row */}
            <div className="flex gap-4 sm:gap-6 items-center w-full">
              <p className="flex-1 font-medium text-foreground text-sm">Delete account</p>
              <div className="shrink-0">
                <Button
                  hierarchy="Secondary gray"
                  destructive={true}
                  size="sm"
                  className="w-[100px]"
                  onClick={() => setDeleteModalOpen(true)}
                >
                  Delete
                </Button>
              </div>
            </div>
          </div>
        </div>

      </div>

      <DeleteAccountModal
        open={deleteModalOpen}
        onClose={() => {
          if (!isDeleting) setDeleteModalOpen(false);
        }}
        onConfirm={handleConfirmDeleteAccount}
        expectedEmail={email}
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : null;
}

'use client';

/**
 * Share Blueprint modal (audit 2026-07-01).
 *
 * Owner-facing surface. Lets the signed-in owner of a blueprint
 * toggle its public-share state and copy the resulting URL. Wraps
 * the plain <Modal> primitive rather than ModalShell because we
 * need a custom body (toggle + URL input + copy button) instead of
 * ModalShell's single-action confirm layout.
 *
 * State flow:
 *   - Opens with the CURRENT server-side is_public + share_slug so
 *     re-entry doesn't briefly show a stale "Off" state.
 *   - Toggle click → POST /api/blueprints/[id]/share → local state
 *     updates to the server's authoritative response.
 *   - Copy click → writes the URL to the clipboard and flashes a
 *     success toast.
 *
 * A11y:
 *   - Focus trapped inside the dialog via the shared portal shell.
 *   - Toggle is a switch role with aria-checked matching state.
 *   - The URL text input is readonly + selectable (users who
 *     prefer Cmd-C over the button work uninterrupted).
 */

import { useEffect, useState, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Copy, Check, Share2, X } from 'lucide-react';
import * as Sentry from '@sentry/nextjs';

import { Button } from '@/components/ui/button';
import { actionToast } from '@/components/ui/alert-banner';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';
import {
  BACKDROP_VARIANTS,
  MODAL_CARD_VARIANTS,
  SUBTLE_FADE,
  SURFACE_SPRING,
  instantTransition,
} from '@/lib/motion/presets';
import { cn } from '@/lib/utils';

export interface ShareBlueprintModalProps {
  open: boolean;
  onClose: () => void;
  blueprintId: string;
  /** Initial server-side state — kept in sync with local state after each toggle. */
  initialIsPublic: boolean;
  initialShareSlug: string | null;
  /** Called after every successful toggle so the parent can update its cached blueprint. */
  onStateChange?: (state: { is_public: boolean; share_slug: string | null }) => void;
}

export function ShareBlueprintModal({
  open,
  onClose,
  blueprintId,
  initialIsPublic,
  initialShareSlug,
  onStateChange,
}: ShareBlueprintModalProps) {
  const [isPublic, setIsPublic] = useState(initialIsPublic);
  const [shareSlug, setShareSlug] = useState(initialShareSlug);
  const router = useRouter();
  const [isToggling, setIsToggling] = useState(false);
  const [copied, setCopied] = useState(false);

  const overlayRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const reduced = useReducedMotion();

  useFocusTrap(cardRef, open);

  // Sync local state whenever the parent hands us fresh props (e.g.
  // reopening the modal after an external toggle). Without this,
  // the toggle can visually lag reality.
  useEffect(() => {
    setIsPublic(initialIsPublic);
    setShareSlug(initialShareSlug);
  }, [initialIsPublic, initialShareSlug, open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  const handleToggle = async () => {
    if (isToggling) return;
    const next = !isPublic;
    setIsToggling(true);
    try {
      const res = await fetch(`/api/blueprints/${blueprintId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      });
      // Audit hardening M-2: session expired mid-action → route the
      // user to sign-in with a redirect_url back to the current page.
      // Avoids the previous "HTTP 401" error toast which reads as a
      // broken app rather than a signed-out session.
      if (res.status === 401) {
        onClose();
        const target =
          typeof window !== 'undefined'
            ? window.location.pathname + window.location.search
            : '/';
        router.push(`/sign-in?redirect_url=${encodeURIComponent(target)}`);
        return;
      }
      const payload = (await res.json()) as {
        ok?: boolean;
        is_public?: boolean;
        share_slug?: string | null;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to update share');
      }
      setIsPublic(payload.is_public ?? next);
      setShareSlug(payload.share_slug ?? null);
      onStateChange?.({
        is_public: payload.is_public ?? next,
        share_slug: payload.share_slug ?? null,
      });
      actionToast.success(
        next ? 'Sharing enabled' : 'Sharing disabled',
        {
          description: next
            ? 'Anyone with the link can now view this blueprint.'
            : 'The share URL is no longer active.',
        },
      );
    } catch (err) {
      Sentry.captureException(err);
      const msg = err instanceof Error ? err.message : 'Failed to update share';
      actionToast.error(msg);
    } finally {
      setIsToggling(false);
    }
  };

  const shareUrl = shareSlug
    ? typeof window !== 'undefined'
      ? `${window.location.origin}/shared/${shareSlug}`
      : `/shared/${shareSlug}`
    : '';

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Fallback: select the input so the user can Cmd-C.
      actionToast.message('Press Cmd/Ctrl-C to copy the link.');
    }
  };

  if (typeof document === 'undefined') return null;

  const modal = (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          aria-modal="true"
          role="dialog"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
        >
          <motion.div
            ref={overlayRef}
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={onClose}
            variants={BACKDROP_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={instantTransition(SUBTLE_FADE, reduced)}
          />
          <motion.div
            ref={cardRef}
            className="relative z-10 mx-4 w-full max-w-md rounded-[24px] bg-card p-6 shadow-[0px_20px_24px_-4px_rgba(0,0,0,0.08),0px_8px_8px_-4px_rgba(0,0,0,0.03)]"
            variants={MODAL_CARD_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={instantTransition(SURFACE_SPRING, reduced)}
          >
            {/* Close button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="absolute right-4 top-4 rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="size-4" />
            </button>

            {/* Header */}
            <div className="mb-4 flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-[10px] bg-secondary">
                <Share2 className="size-4 text-foreground" />
              </div>
              <div>
                <h2 id={titleId} className="text-base font-semibold text-foreground">
                  Share blueprint
                </h2>
                <p id={descriptionId} className="text-sm text-muted-foreground">
                  {isPublic
                    ? 'Anyone with the link can view this blueprint.'
                    : 'Enable sharing to get a public link.'}
                </p>
              </div>
            </div>

            {/* Toggle row */}
            <div className="mb-4 flex items-center justify-between rounded-[12px] border border-border bg-secondary/40 p-3">
              <div>
                <p className="text-sm font-medium text-foreground">Public link</p>
                <p className="text-xs text-muted-foreground">
                  {isPublic ? 'On' : 'Off'} — {isPublic ? 'anyone with the link' : 'only you'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isPublic}
                aria-label="Toggle public share"
                onClick={handleToggle}
                disabled={isToggling}
                className={cn(
                  'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/40',
                  isPublic ? 'bg-foreground' : 'bg-muted',
                  isToggling && 'opacity-60',
                )}
              >
                <span
                  className={cn(
                    'inline-block size-5 translate-y-0.5 rounded-full bg-card shadow-sm transition-transform',
                    isPublic ? 'translate-x-[22px]' : 'translate-x-0.5',
                  )}
                />
              </button>
            </div>

            {/* URL + copy button — only when sharing is on */}
            {isPublic && shareSlug && (
              <div className="mb-2 flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 rounded-[10px] border border-border bg-secondary/40 px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-foreground/40"
                  aria-label="Public share URL"
                />
                <Button
                  hierarchy="Secondary gray"
                  size="sm"
                  onClick={handleCopy}
                  disabled={!shareUrl}
                >
                  {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return createPortal(modal, document.body);
}

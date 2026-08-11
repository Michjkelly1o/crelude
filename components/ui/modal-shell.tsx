'use client';

// Shared modal shell used by all 4 modal variants
// Figma design tokens:
// - outer: bg-card rounded-[24px] shadow-[0px_20px_24px_-4px…,0px_8px_8px_-4px…]
// - featured icon box: size-[48px] rounded-[12px], radial stone gradient bg, white inner box drop-shadow
// - content area: pt-[20px] px-[24px] pb-[16px] gap-[16px]
// - actions row: pt-[16px] pb-[20px] px-[24px] gap-[16px]
// - cancel button: stone-50 outer p-[2px] rounded-[12px], white inner px-[16px] py-[10px] rounded-[10px]
// - primary button: variants — stone-800 (default) | red-700 (destructive)

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';
import {
  BACKDROP_VARIANTS,
  MODAL_CARD_VARIANTS,
  SUBTLE_FADE,
  SURFACE_SPRING,
  instantTransition,
} from '@/lib/motion/presets';

export type ModalVariant = 'default' | 'destructive';

export interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  /** Icon shown in the featured-icon box */
  icon: LucideIcon;
  /** Title text */
  title: string;
  /** Supporting text below the title */
  description?: string;
  /** Label on the confirm/action button */
  confirmLabel: string;
  /** Called when user clicks the confirm button */
  onConfirm: () => void;
  /** 'default' = stone-800 button | 'destructive' = red-700 button */
  variant?: ModalVariant;
  /** Optional slot for additional content between header and actions (e.g. rename input) */
  children?: React.ReactNode;
  /** Whether the confirm button is disabled */
  confirmDisabled?: boolean;
}

// Featured icon — Figma mobile: size-[40px] rounded-[12px], inner rounded-[8px]
function FeaturedIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <div
      className="flex items-center justify-center overflow-clip p-[6px] relative rounded-[12px] shrink-0 size-[40px]"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 50% 0%, var(--muted) 0%, var(--border) 100%)',
      }}
    >
      <div className="bg-card flex flex-1 h-full items-center justify-center min-w-0 relative rounded-[8px] drop-shadow-[0px_1px_1.5px_rgba(0,0,0,0.1),0px_1px_1px_rgba(0,0,0,0.06)]">
        <Icon className="size-4 text-foreground" strokeWidth={2} />
      </div>
    </div>
  );
}

// Cancel button
function CancelButton({ onClick }: { onClick: () => void }) {
  return (
    <Button hierarchy="Secondary gray" size="sm" className="flex-1 w-full" onClick={onClick}>
      Cancel
    </Button>
  );
}

// Confirm/action button
function ConfirmButton({
  label,
  variant = 'default',
  onClick,
  disabled,
}: {
  label: string;
  variant?: ModalVariant;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Button 
      hierarchy="Primary" 
      destructive={variant === 'destructive'} 
      size="sm" 
      className="flex-1 w-full" 
      onClick={onClick} 
      disabled={disabled}
    >
      {label}
    </Button>
  );
}

export function ModalShell({
  open,
  onClose,
  icon,
  title,
  description,
  confirmLabel,
  onConfirm,
  variant = 'default',
  children,
  confirmDisabled,
}: ModalShellProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  // Stable id so the dialog's aria-labelledby can point at the title.
  // Screen readers announce the dialog with this label on open; without
  // it the user just hears "dialog" with no name (WCAG 4.1.2 fail).
  const titleId = useId();
  const descriptionId = useId();

  // Keyboard focus stays inside the dialog and is restored on close.
  useFocusTrap(cardRef, open);

  // Reduced-motion gate — explicit so the spring + fade collapse to
  // a zero-duration tween instead of running their physics invisibly.
  const reduced = useReducedMotion();

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  const modal = (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          aria-modal="true"
          role="dialog"
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
        >
          {/* Backdrop — fades in/out via SUBTLE_FADE. */}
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

          {/* Modal card — scale-in 0.96 → 1.0 with the surface spring. */}
          <motion.div
            ref={cardRef}
            className="relative z-10 bg-card flex flex-col items-center overflow-clip rounded-[24px] shadow-[0px_20px_24px_-4px_rgba(10,13,18,0.1),0px_8px_8px_-4px_rgba(10,13,18,0.04)] w-full max-w-[340px] sm:max-w-[400px] mx-4"
            variants={MODAL_CARD_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={instantTransition(SURFACE_SPRING, reduced)}
          >
        {/* Content section — Figma: pt-[16px] pb-[8px] px-[16px] gap-[12px] */}
        <div className="flex flex-col gap-[12px] items-center justify-center pb-[8px] pt-[16px] px-[16px] w-full">
          <FeaturedIcon icon={icon} />

          {/* Figma: gap-[4px], title text-base/semibold, desc text-sm */}
          <div className="flex flex-col gap-[4px] items-start w-full text-center">
            <p id={titleId} className="font-semibold text-base leading-6 text-foreground w-full">
              {title}
            </p>
            {description && (
              <p id={descriptionId} className="font-normal text-sm leading-5 text-emphasis-muted w-full">
                {description}
              </p>
            )}
          </div>

          {/* Optional slot (e.g. rename input) */}
          {children}
        </div>

            {/* Actions row — Figma: p-[16px] gap-[16px] */}
            <div className="flex gap-[16px] items-start p-[16px] w-full">
              <CancelButton onClick={onClose} />
              <ConfirmButton
                label={confirmLabel}
                variant={variant}
                onClick={onConfirm}
                disabled={confirmDisabled}
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined'
    ? createPortal(modal, document.body)
    : null;
}

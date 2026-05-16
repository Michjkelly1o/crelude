'use client';

// Shared modal shell used by all 4 modal variants
// Figma design tokens:
// - outer: bg-white rounded-[24px] shadow-[0px_20px_24px_-4px…,0px_8px_8px_-4px…]
// - featured icon box: size-[48px] rounded-[12px], radial stone gradient bg, white inner box drop-shadow
// - content area: pt-[20px] px-[24px] pb-[16px] gap-[16px]
// - actions row: pt-[16px] pb-[20px] px-[24px] gap-[16px]
// - cancel button: stone-50 outer p-[2px] rounded-[12px], white inner px-[16px] py-[10px] rounded-[10px]
// - primary button: variants — stone-800 (default) | red-700 (destructive)

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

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

// Featured icon — radial stone gradient background + white inner card
function FeaturedIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <div
      className="flex items-center justify-center overflow-clip p-[6px] relative rounded-[12px] shrink-0 size-[48px]"
      style={{
        backgroundImage: `radial-gradient(ellipse at 50% 0%, #f4f4f1 0%, #e7e5e4 100%)`,
      }}
    >
      <div className="bg-white flex flex-1 h-full items-center justify-center min-w-0 relative rounded-[8px] drop-shadow-[0px_1px_1.5px_rgba(0,0,0,0.1),0px_1px_1px_rgba(0,0,0,0.06)]">
        <Icon className="size-4 text-stone-800" strokeWidth={2} />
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

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  if (!open) return null;

  const modal = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      aria-modal="true"
      role="dialog"
    >
      {/* Backdrop */}
      <div
        ref={overlayRef}
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
        onClick={onClose}
      />

      {/* Modal card */}
      <div className="relative z-10 bg-white flex flex-col items-center overflow-clip rounded-[24px] shadow-[0px_20px_24px_-4px_rgba(10,13,18,0.1),0px_8px_8px_-4px_rgba(10,13,18,0.04)] w-full max-w-[400px] mx-4">
        {/* Content section */}
        <div className="flex flex-col gap-[16px] items-center justify-center pb-[16px] pt-[20px] px-[24px] w-full">
          <FeaturedIcon icon={icon} />

          <div className="flex flex-col gap-[4px] items-start w-full text-center">
            <p className="font-semibold text-lg leading-7 text-stone-800 w-full">
              {title}
            </p>
            {description && (
              <p className="font-normal text-sm leading-5 text-[#535862] w-full">
                {description}
              </p>
            )}
          </div>

          {/* Optional slot (e.g. rename input) */}
          {children}
        </div>

        {/* Actions row */}
        <div className="flex gap-[16px] items-start pb-[20px] pt-[16px] px-[24px] w-full">
          <CancelButton onClick={onClose} />
          <ConfirmButton
            label={confirmLabel}
            variant={variant}
            onClick={onConfirm}
            disabled={confirmDisabled}
          />
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modal, document.body)
    : null;
}

'use client';

// Figma Node: 1626-11249 (text-area-input)
// Props: label, placeholder, hint, error, disabled, state
// States: Default, Placeholder, Focused, Disabled
// Destructive: red border + red hint text
// Layout: label (text-sm font-medium stone-800) → input box → hint/error text

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface TextAreaInputProps {
  /** Field label */
  label?: string;
  /** Placeholder text */
  placeholder?: string;
  /** Hint text shown below (non-destructive) */
  hint?: string;
  /** Error message — enables destructive state */
  error?: string;
  /** Controlled value */
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onFocus?: (e: React.FocusEvent<HTMLTextAreaElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLTextAreaElement>) => void;
  disabled?: boolean;
  rows?: number;
  className?: string;
  /** Forward a ref to the <textarea> element */
  textareaRef?: React.Ref<HTMLTextAreaElement>;
  id?: string;
}

export function TextAreaInput({
  label,
  placeholder = 'Enter a description...',
  hint,
  error,
  value,
  onChange,
  onFocus,
  onBlur,
  disabled = false,
  rows = 4,
  className,
  textareaRef,
  id,
}: TextAreaInputProps) {
  const [isFocused, setIsFocused] = React.useState(false);
  const isDestructive = Boolean(error);

  // Border + shadow logic from Figma states
  const inputBoxClass = cn(
    'border border-solid flex flex-1 items-start overflow-clip px-[14px] py-[10px] relative rounded-[8px] w-full transition-all',
    // Disabled
    disabled && 'bg-muted border-input shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05)]',
    // Destructive focused
    !disabled &&
      isDestructive &&
      isFocused &&
      'bg-card border-field-error-border shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05)] ring-2 ring-field-error-ring',
    // Destructive not focused
    !disabled && isDestructive && !isFocused && 'bg-card border-field-error-border shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05)]',
    // Normal focused
    !disabled &&
      !isDestructive &&
      isFocused &&
      'bg-card border-input shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05)] ring-2 ring-muted',
    // Normal default
    !disabled && !isDestructive && !isFocused && 'bg-card border-input shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05)]',
  );

  const textareaClass = cn(
    'flex-1 font-normal text-base leading-6 w-full resize-none bg-transparent border-0 p-0 outline-none ring-0 focus:ring-0 focus-visible:ring-0',
    disabled ? 'text-muted-foreground cursor-not-allowed' : value ? 'text-foreground' : 'text-muted-foreground placeholder:text-muted-foreground',
    // Hide scrollbar
    '[&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]',
  );

  return (
    <div className={cn('flex flex-col gap-[6px] items-start w-full', className)}>
      {/* Input with label wrapper */}
      <div className="flex flex-1 flex-col gap-[6px] items-start min-h-0 w-full">
        {label && (
          <label htmlFor={id} className="font-medium text-sm leading-5 text-foreground whitespace-nowrap">
            {label}
          </label>
        )}
        <div className={inputBoxClass}>
          <textarea
            id={id}
            ref={textareaRef}
            value={value}
            onChange={onChange}
            onFocus={(e) => { setIsFocused(true); onFocus?.(e); }}
            onBlur={(e) => { setIsFocused(false); onBlur?.(e); }}
            placeholder={placeholder}
            disabled={disabled}
            rows={rows}
            className={textareaClass}
          />
        </div>
      </div>

      {/* Hint or error text */}
      {isDestructive && error && (
        <p className="font-normal text-sm leading-5 text-field-error-text w-full">{error}</p>
      )}
      {!isDestructive && hint && (
        <p className="font-normal text-sm leading-5 text-muted-foreground w-full">{hint}</p>
      )}
    </div>
  );
}

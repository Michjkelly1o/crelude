'use client';

// Single-line field with Figma-style states (mirrors text-area-input).
// Use `error` for destructive border + optional trailing hint icon — no Figma import needed.

import * as React from 'react';
import { HelpCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface TextFieldInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  hint?: string;
  /** Error message — enables destructive state and trailing icon */
  error?: string;
  leftIcon?: React.ReactNode;
  /** When false, hide the default HelpCircle in error state */
  showErrorIcon?: boolean;
  className?: string;
}

export function TextFieldInput({
  label,
  hint,
  error,
  leftIcon,
  showErrorIcon = true,
  className,
  id,
  disabled,
  value,
  onFocus,
  onBlur,
  ...inputProps
}: TextFieldInputProps) {
  const [isFocused, setIsFocused] = React.useState(false);
  const isDestructive = Boolean(error);

  const inputBoxClass = cn(
    'border border-solid flex flex-1 items-center gap-2 overflow-clip px-3.5 py-2.5 relative rounded-lg w-full transition-all shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05)]',
    disabled &&
      'bg-gray-50 border-gray-300 dark:border-stone-600 dark:bg-stone-900/40',
    !disabled &&
      isDestructive &&
      isFocused &&
      'bg-white border-red-300 dark:bg-stone-950 dark:border-red-400/80 ring-2 ring-red-100 dark:ring-red-950',
    !disabled && isDestructive && !isFocused && 'bg-white border-red-300 dark:bg-stone-950 dark:border-red-400/70',
    !disabled &&
      !isDestructive &&
      isFocused &&
      'bg-white border-stone-300 dark:bg-stone-950 dark:border-stone-500 ring-2 ring-[#f4f4f1] dark:ring-stone-800',
    !disabled &&
      !isDestructive &&
      !isFocused &&
      'bg-white border-gray-300 dark:bg-stone-950 dark:border-stone-600',
  );

  const inputClass = cn(
    'min-w-0 flex-1 bg-transparent border-0 p-0 outline-none ring-0 font-normal text-base leading-6',
    'focus:ring-0 focus-visible:ring-0',
    disabled
      ? 'text-gray-400 cursor-not-allowed dark:text-stone-500'
      : 'text-stone-900 placeholder:text-[#6a7282] dark:text-stone-100 dark:placeholder:text-stone-500',
  );

  return (
    <div className={cn('flex w-full flex-col items-start gap-1.5', className)}>
      {label ? (
        <label htmlFor={id} className="whitespace-nowrap text-sm font-medium leading-5 text-stone-800 dark:text-stone-100">
          {label}
        </label>
      ) : null}
      <div className={inputBoxClass}>
        {leftIcon ? <span className="flex shrink-0 text-stone-500 dark:text-stone-400 [&_svg]:size-5">{leftIcon}</span> : null}
        <input
          id={id}
          disabled={disabled}
          value={value}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
          aria-invalid={isDestructive || undefined}
          className={inputClass}
          {...inputProps}
        />
        {isDestructive && showErrorIcon ? (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-red-50 dark:bg-red-950/80" aria-hidden>
            <HelpCircle className="size-3.5 text-red-600 dark:text-red-400" />
          </span>
        ) : null}
      </div>
      {isDestructive && error ? (
        <p className="w-full text-sm font-normal leading-5 text-red-700 dark:text-red-400" role="alert">
          {error}
        </p>
      ) : null}
      {!isDestructive && hint ? (
        <p className="w-full text-sm font-normal leading-5 text-gray-600 dark:text-stone-400">{hint}</p>
      ) : null}
    </div>
  );
}

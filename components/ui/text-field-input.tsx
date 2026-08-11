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
      'bg-muted border-input dark:border-input dark:bg-muted/40',
    !disabled &&
      isDestructive &&
      isFocused &&
      'bg-card border-field-error-border-focus ring-2 ring-field-error-ring',
    !disabled && isDestructive && !isFocused && 'bg-card border-field-error-border',
    !disabled &&
      !isDestructive &&
      isFocused &&
      'bg-card border-input ring-2 ring-muted',
    !disabled &&
      !isDestructive &&
      !isFocused &&
      'bg-card border-input',
  );

  const inputClass = cn(
    'min-w-0 flex-1 bg-transparent border-0 p-0 outline-none ring-0 font-normal text-base leading-6',
    'focus:ring-0 focus-visible:ring-0',
    disabled
      ? 'text-muted-foreground cursor-not-allowed dark:text-muted-foreground'
      : 'text-foreground placeholder:text-muted-foreground dark:text-foreground dark:placeholder:text-muted-foreground',
  );

  return (
    <div className={cn('flex w-full flex-col items-start gap-1.5', className)}>
      {label ? (
        <label htmlFor={id} className="whitespace-nowrap text-sm font-medium leading-5 text-foreground dark:text-foreground">
          {label}
        </label>
      ) : null}
      <div className={inputBoxClass}>
        {leftIcon ? <span className="flex shrink-0 text-muted-foreground dark:text-muted-foreground [&_svg]:size-5">{leftIcon}</span> : null}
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
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-field-error-icon-bg" aria-hidden>
            <HelpCircle className="size-3.5 text-field-error-icon-color" />
          </span>
        ) : null}
      </div>
      {isDestructive && error ? (
        <p className="w-full text-sm font-normal leading-5 text-field-error-text" role="alert">
          {error}
        </p>
      ) : null}
      {!isDestructive && hint ? (
        <p className="w-full text-sm font-normal leading-5 text-muted-foreground dark:text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

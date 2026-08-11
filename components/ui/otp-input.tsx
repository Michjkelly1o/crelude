'use client';

// Segmented one-time-code input: N single-digit boxes.
// Handles auto-advance, backspace-to-previous, arrow nav, and paste / OS
// autofill of the whole code. Styling mirrors TextFieldInput's tokens so it
// matches the rest of the form in both light and dark mode.

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface OtpInputProps {
  /** Number of digit slots. */
  length?: number;
  /** Controlled value — digits only. */
  value: string;
  /** Fires on every change with the digits-only string. */
  onChange: (value: string) => void;
  /** Fires once all slots are filled. */
  onComplete?: (value: string) => void;
  /** Error message — destructive border + message below. */
  error?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}

export function OtpInput({
  length = 6,
  value,
  onChange,
  onComplete,
  error,
  disabled = false,
  autoFocus = false,
  className,
}: OtpInputProps) {
  const refs = React.useRef<Array<HTMLInputElement | null>>([]);
  const isDestructive = Boolean(error);

  // Value → fixed-length array of single chars (padded with '').
  const digits = React.useMemo(() => {
    const arr = value.replace(/\D/g, '').slice(0, length).split('');
    while (arr.length < length) arr.push('');
    return arr;
  }, [value, length]);

  const focusAt = (i: number) => {
    const el = refs.current[Math.max(0, Math.min(length - 1, i))];
    el?.focus();
    el?.select();
  };

  const emit = (raw: string) => {
    const clean = raw.replace(/\D/g, '').slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
  };

  const handleChange = (i: number, raw: string) => {
    const d = raw.replace(/\D/g, '');
    const arr = digits.slice();
    if (!d) {
      arr[i] = '';
      emit(arr.join(''));
      return;
    }
    if (d.length === 1) {
      arr[i] = d;
      emit(arr.join(''));
      focusAt(i + 1);
    } else {
      // Paste / OS autofill dumped the whole code into one box — fill from start.
      emit(d);
      focusAt(d.length);
    }
  };

  const handleKeyDown = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const arr = digits.slice();
      if (arr[i]) {
        arr[i] = '';
        emit(arr.join(''));
      } else if (i > 0) {
        arr[i - 1] = '';
        emit(arr.join(''));
        focusAt(i - 1);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusAt(i - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusAt(i + 1);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    emit(pasted);
    focusAt(pasted.length);
  };

  return (
    <div className={cn('flex w-full flex-col items-start gap-1.5', className)}>
      <div className="flex w-full items-center gap-2" role="group" aria-label="Verification code">
        {digits.map((digit, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            autoFocus={autoFocus && i === 0}
            disabled={disabled}
            value={digit}
            aria-invalid={isDestructive || undefined}
            aria-label={`Digit ${i + 1}`}
            // iCloud Keychain SMS autofill + password-manager extensions
            // decorate `one-time-code` inputs with attributes before React
            // hydrates. Same rationale as the email input in SignInForm:
            // suppress the benign attribute-drift warning without hiding
            // any real hydration mismatch elsewhere on the page.
            suppressHydrationWarning
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={handlePaste}
            onFocus={(e) => e.target.select()}
            className={cn(
              'h-12 min-w-0 flex-1 rounded-lg border border-solid bg-card text-center text-lg font-semibold leading-none text-foreground',
              'shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05)] outline-none transition-all',
              disabled && 'cursor-not-allowed bg-muted text-muted-foreground dark:bg-muted/40',
              isDestructive
                ? 'border-field-error-border focus:border-field-error-border-focus focus:ring-2 focus:ring-field-error-ring'
                : 'border-input focus:border-input focus:ring-2 focus:ring-muted',
            )}
          />
        ))}
      </div>
      {isDestructive && error ? (
        <p className="w-full text-sm font-normal leading-5 text-field-error-text" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

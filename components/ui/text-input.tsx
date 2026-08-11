'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface TextInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  state?: 'default' | 'focused' | 'disabled' | 'error';
  error?: boolean;
}

export function TextInput({
  className,
  state = 'default',
  error = false,
  disabled,
  ...props
}: TextInputProps) {
  const resolvedState = disabled ? 'disabled' : error ? 'error' : state;

  return (
    <input
      data-slot="text-input"
      disabled={disabled}
      className={cn(
        'w-full min-w-0 bg-transparent border-0 outline-none p-0 m-0 font-normal text-base leading-6 placeholder:text-muted-foreground',
        resolvedState === 'disabled' && 'text-muted-foreground cursor-not-allowed',
        resolvedState !== 'disabled' && 'text-foreground',
        className
      )}
      {...props}
    />
  );
}

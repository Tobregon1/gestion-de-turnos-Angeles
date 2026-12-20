'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

type ButtonVariant = 'primary' | 'secondary' | 'subtle' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'icon';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-blush-300 hover:bg-blush-400 text-white shadow-blush border border-transparent',
  secondary:
    'bg-white hover:border-blush-300 text-ink-primary border border-beige-200 shadow-xs',
  subtle:
    'bg-beige-50 hover:bg-beige-100 text-ink-secondary hover:text-ink-primary border border-transparent',
  ghost:
    'bg-transparent hover:bg-beige-50 text-ink-secondary hover:text-ink-primary border border-transparent',
  danger:
    'bg-transparent hover:bg-rose-50 text-ink-muted hover:text-rose-600 border border-transparent',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'px-3.5 py-2 rounded-xl text-xs font-semibold gap-1.5',
  md: 'px-5 py-2.5 rounded-2xl text-sm font-medium gap-2',
  icon: 'p-2 rounded-xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center transition-colors transition-transform duration-150 ease-out active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blush-300/70 focus-visible:ring-offset-1',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

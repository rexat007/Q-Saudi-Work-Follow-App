import React from 'react';
import { cx } from './tones';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'lg';

const VARIANT: Record<Variant, string> = {
  primary: 'bg-amber-500 text-stone-950 hover:bg-amber-400 font-extrabold',
  secondary: 'border border-stone-700 bg-transparent text-stone-200 hover:bg-stone-800 font-bold',
  ghost: 'bg-transparent text-amber-400 hover:bg-stone-800 font-bold',
  danger: 'bg-stone-800 text-rose-300 hover:bg-stone-700 font-bold',
};
const SIZE: Record<Size, string> = {
  md: 'h-11 px-4 text-sm', // 44px: the minimum touch target
  lg: 'h-14 px-5 text-base', // 56px: the main field action
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  block?: boolean;
}

export function Button({ variant = 'secondary', size = 'md', block, className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500',
        'disabled:cursor-not-allowed disabled:opacity-50',
        VARIANT[variant], SIZE[size], block && 'w-full', className,
      )}
      {...rest}
    />
  );
}

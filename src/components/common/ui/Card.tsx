import React from 'react';
import { cx } from './tones';

export interface CardProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Top-end slot, usually a StatusBadge. */
  aside?: React.ReactNode;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  as?: 'article' | 'section' | 'div';
}

export function Card({ title, subtitle, aside, footer, children, className, as: Tag = 'article' }: CardProps) {
  return (
    <Tag className={cx('flex flex-col gap-3 rounded-2xl border border-stone-800 bg-stone-900 p-4', className)}>
      {(title || aside) && (
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {title && <h2 className="m-0 text-lg font-bold text-stone-100">{title}</h2>}
            {subtitle && <p className="m-0 mt-0.5 text-sm text-stone-400">{subtitle}</p>}
          </div>
          {aside}
        </div>
      )}
      {children}
      {footer && <div className="flex flex-wrap gap-2">{footer}</div>}
    </Tag>
  );
}

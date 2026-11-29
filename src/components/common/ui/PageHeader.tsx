import React from 'react';

export interface PageHeaderProps {
  title: React.ReactNode;
  /** One line at most. */
  description?: React.ReactNode;
  breadcrumb?: React.ReactNode;
  actions?: React.ReactNode;
}

export function PageHeader({ title, description, breadcrumb, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        {breadcrumb && <div className="text-xs text-stone-400">{breadcrumb}</div>}
        <h1 className="m-0 text-xl font-extrabold text-stone-100 md:text-2xl">{title}</h1>
        {description && <p className="m-0 mt-0.5 text-sm text-stone-400">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

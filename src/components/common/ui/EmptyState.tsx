import React from 'react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-stone-800 px-4 py-8 text-center">
      {icon && <div aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-400">{icon}</div>}
      <p className="m-0 text-base font-bold text-stone-100">{title}</p>
      {description && <p className="m-0 max-w-sm text-sm text-stone-400">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

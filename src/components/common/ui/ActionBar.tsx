import React from 'react';

export interface ActionBarProps {
  children: React.ReactNode;
  /** Why the main action is disabled, shown right above it. */
  reason?: React.ReactNode;
  /** Field screens pin the bar to the bottom of the viewport on mobile. */
  sticky?: boolean;
}

export function ActionBar({ children, reason, sticky = true }: ActionBarProps) {
  return (
    <div className={(sticky ? 'sticky bottom-0 z-10 ' : '') + 'flex flex-col gap-2 border-t border-stone-800 bg-stone-900 px-4 pb-5 pt-3 md:pb-3'}>
      {reason && <p role="status" className="m-0 text-sm text-amber-300">{reason}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">{children}</div>
    </div>
  );
}

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  closeLabel: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/** Bottom sheet on a phone, centred dialog from md up. */
export function Sheet({ open, onClose, title, closeLabel, children, footer }: SheetProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => { if (open) ref.current?.focus(); }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/70 md:items-center" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={e => e.stopPropagation()}
        onKeyDown={e => { if (e.key === 'Escape') onClose(); }}
        className="flex max-h-[90vh] w-full flex-col rounded-t-2xl border border-stone-800 bg-stone-900 focus:outline-none md:max-w-2xl md:rounded-2xl"
      >
        <div className="flex items-center gap-3 border-b border-stone-800 px-4 py-3">
          <h2 id={titleId} className="m-0 flex-1 text-base font-bold text-stone-100">{title}</h2>
          <button type="button" aria-label={closeLabel} onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-300 hover:bg-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        {footer && <div className="border-t border-stone-800 px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

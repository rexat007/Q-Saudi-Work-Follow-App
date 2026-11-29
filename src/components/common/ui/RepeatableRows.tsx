import React from 'react';
import { Plus, Trash2 } from 'lucide-react';

export interface RepeatableRowsProps<T> {
  title: React.ReactNode;
  items: T[];
  getKey: (item: T) => string;
  renderItem: (item: T) => React.ReactNode;
  addLabel: string;
  onAdd?: () => void;
  removeLabel?: (item: T) => string;
  onRemove?: (item: T) => void;
  emptyText?: React.ReactNode;
}

/** Shifts, materials, sites: one row per item, clear add button, icon delete. */
export function RepeatableRows<T>({ title, items, getKey, renderItem, addLabel, onAdd, removeLabel, onRemove, emptyText }: RepeatableRowsProps<T>) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h3 className="m-0 text-base font-bold text-stone-100">{title}</h3>
        {onAdd && (
          <button type="button" onClick={onAdd} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-dashed border-stone-600 px-3 text-sm font-bold text-amber-400 hover:bg-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
            <Plus size={16} aria-hidden="true" />{addLabel}
          </button>
        )}
      </div>
      {items.length === 0 && emptyText && <p className="m-0 rounded-xl border border-dashed border-stone-800 p-4 text-sm text-stone-400">{emptyText}</p>}
      {items.map(item => (
        <div key={getKey(item)} className="flex items-center gap-3 rounded-2xl border border-stone-800 bg-stone-900 p-3">
          <div className="min-w-0 flex-1">{renderItem(item)}</div>
          {onRemove && (
            <button type="button" aria-label={removeLabel ? removeLabel(item) : undefined} onClick={() => onRemove(item)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-stone-800 text-rose-300 hover:bg-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
              <Trash2 size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
    </section>
  );
}

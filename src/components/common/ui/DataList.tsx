import React from 'react';

export interface DataColumn<T> {
  key: string;
  header: React.ReactNode;
  render: (item: T) => React.ReactNode;
}

export interface DataListProps<T> {
  items: T[];
  getKey: (item: T) => string;
  columns: DataColumn<T>[];
  /** Phone layout: one card per item. */
  renderCard: (item: T) => React.ReactNode;
  caption?: string;
}

/** Table from md up, cards below: no sideways scrolling on a phone. */
export function DataList<T>({ items, getKey, columns, renderCard, caption }: DataListProps<T>) {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-2xl border border-stone-800 md:block">
        <table className="w-full border-collapse text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-stone-950 text-stone-400">
            <tr>{columns.map(c => <th key={c.key} scope="col" className="px-4 py-2.5 text-start font-semibold">{c.header}</th>)}</tr>
          </thead>
          <tbody>
            {items.map(item => (
              <tr key={getKey(item)} className="border-t border-stone-800">
                {columns.map(c => <td key={c.key} className="px-4 py-3 text-stone-200">{c.render(item)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="m-0 flex list-none flex-col gap-3 p-0 md:hidden">
        {items.map(item => <li key={getKey(item)}>{renderCard(item)}</li>)}
      </ul>
    </>
  );
}

import React from 'react';

export interface FormFieldProps {
  label: React.ReactNode;
  htmlFor: string;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  children: React.ReactNode;
}

/** Label above, help or error below: fixes labels running into their values. */
export function FormField({ label, htmlFor, hint, error, children }: FormFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-stone-200">{label}</label>
      {children}
      {error ? (
        <p role="alert" className="m-0 text-xs text-rose-300">{error}</p>
      ) : hint ? (
        <p className="m-0 text-xs text-stone-400">{hint}</p>
      ) : null}
    </div>
  );
}

/** Shared class for inputs/selects so every field looks the same. */
export const fieldClass =
  'h-12 w-full rounded-xl border border-stone-700 bg-stone-900 px-3 text-base text-stone-100 placeholder:text-stone-500 focus:border-amber-500 focus:outline-none';

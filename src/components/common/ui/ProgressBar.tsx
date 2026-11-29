import React from 'react';

export interface ProgressBarProps {
  value: number;
  max: number;
  /** e.g. "المرحلة 4 من 7" */
  label?: React.ReactNode;
}

export function ProgressBar({ value, max, label }: ProgressBarProps) {
  const pct = max > 0 ? Math.round(Math.min(Math.max(value / max, 0), 1) * 100) : 0;
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-xs text-stone-400">
        <span>{label}</span>
        <span>{pct}%</span>
      </div>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="h-2 rounded-full bg-stone-800">
        <div className="h-2 rounded-full bg-amber-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

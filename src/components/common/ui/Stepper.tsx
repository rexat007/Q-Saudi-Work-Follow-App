import React from 'react';
import { Check } from 'lucide-react';
import { cx } from './tones';

export type StepState = 'done' | 'current' | 'todo' | 'blocked';
export interface StepItem { id: string; label: string; state: StepState }

export interface StepperProps {
  steps: StepItem[];
  onSelect?: (id: string) => void;
  /** vertical: wizard side list on desktop. horizontal: import / trip stages. */
  orientation?: 'vertical' | 'horizontal';
  /** Accessible name, e.g. "مراحل التأسيس". */
  label: string;
}

const MARK: Record<StepState, string> = {
  done: 'bg-emerald-500/15 text-emerald-300',
  current: 'bg-amber-500 text-stone-950',
  todo: 'border border-stone-700 text-stone-400',
  blocked: 'bg-rose-500/15 text-rose-300',
};

export function Stepper({ steps, onSelect, orientation = 'vertical', label }: StepperProps) {
  const vertical = orientation === 'vertical';
  return (
    <ol aria-label={label} className={cx('m-0 list-none p-0', vertical ? 'flex flex-col gap-1' : 'grid gap-1.5')}
      style={vertical ? undefined : { gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map((step, i) => {
        const content = (
          <>
            <span aria-hidden="true" className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold', MARK[step.state])}>
              {step.state === 'done' ? <Check size={14} /> : step.state === 'blocked' ? '!' : i + 1}
            </span>
            <span className={cx(step.state === 'current' ? 'font-bold text-stone-100' : 'text-stone-300')}>{step.label}</span>
          </>
        );
        const box = cx('flex items-center gap-2.5 rounded-xl text-sm', vertical ? 'min-h-12 px-3' : 'flex-col text-center text-xs',
          step.state === 'current' && vertical && 'border border-stone-700 bg-stone-900');
        return (
          <li key={step.id} aria-current={step.state === 'current' ? 'step' : undefined}>
            {onSelect ? (
              <button type="button" onClick={() => onSelect(step.id)} className={cx(box, 'w-full text-start hover:bg-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500')}>{content}</button>
            ) : (
              <div className={box}>{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Mobile: one line "الخطوة 3 من 7 · الناقلون" plus a segmented bar. */
export function StepperCompact({ steps, prefix }: { steps: StepItem[]; prefix: (current: number, total: number) => string }) {
  const index = Math.max(0, steps.findIndex(s => s.state === 'current'));
  return (
    <div>
      <div className="text-xs text-stone-400">{prefix(index + 1, steps.length)}</div>
      <div className="text-base font-bold text-stone-100">{steps[index]?.label}</div>
      <div aria-hidden="true" className="mt-2 grid gap-1" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map(s => (
          <span key={s.id} className={cx('h-1 rounded-full', s.state === 'done' ? 'bg-emerald-500' : s.state === 'current' ? 'bg-amber-500' : 'bg-stone-800')} />
        ))}
      </div>
    </div>
  );
}

import type { StatusTone } from '../../../ui/statusLabels';

/** One colour meaning per tone, used by every badge, alert and stat in the app. */
export const TONE_BADGE: Record<StatusTone, string> = {
  done: 'bg-emerald-500/15 text-emerald-300',
  active: 'bg-sky-500/15 text-sky-300',
  attention: 'bg-amber-500/15 text-amber-300',
  danger: 'bg-rose-500/15 text-rose-300',
  neutral: 'bg-stone-700/40 text-stone-300',
};

export const TONE_DOT: Record<StatusTone, string> = {
  done: 'bg-emerald-400',
  active: 'bg-sky-400',
  attention: 'bg-amber-400',
  danger: 'bg-rose-400',
  neutral: 'bg-stone-400',
};

export const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

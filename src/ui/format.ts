/**
 * One date format for the whole UI (see the UX vision doc).
 * Always Gregorian, Western digits, day/month/year, whatever the locale.
 */
import type { Locale } from '../i18n/types';

export type DateInput = Date | number | string | { toDate(): Date } | null | undefined;

export function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const d =
    value instanceof Date ? value
    : typeof value === 'object' && typeof (value as { toDate?: unknown }).toDate === 'function' ? (value as { toDate(): Date }).toDate()
    : new Date(value as string | number);
  return isNaN(d.getTime()) ? null : d;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** 26/10/2026 */
export function formatDay(value: DateInput, fallback = '—'): string {
  const d = toDate(value);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : fallback;
}

/** 09:40 (24h) */
export function formatTime(value: DateInput, fallback = '—'): string {
  const d = toDate(value);
  return d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : fallback;
}

const WORDS: Record<Locale, { today: string; yesterday: string }> = {
  ar: { today: 'اليوم', yesterday: 'أمس' },
  en: { today: 'Today', yesterday: 'Yesterday' },
  ur: { today: 'آج', yesterday: 'کل' },
};

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "اليوم 09:40", "أمس 18:20", otherwise "26/10/2026 09:40". For lists and timelines. */
export function formatWhen(value: DateInput, locale: Locale, now: Date = new Date(), fallback = '—'): string {
  const d = toDate(value);
  if (!d) return fallback;
  const words = WORDS[locale] ?? WORDS.en;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return `${words.today} ${formatTime(d)}`;
  if (sameDay(d, yesterday)) return `${words.yesterday} ${formatTime(d)}`;
  return `${formatDay(d)} ${formatTime(d)}`;
}

/** Weight in tonnes with one decimal: "31.4 طن". */
export function formatTonnes(value: number | null | undefined, locale: Locale, fallback = '—'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  const unit = locale === 'ar' ? 'طن' : locale === 'ur' ? 'ٹن' : 't';
  return `${value.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${unit}`;
}

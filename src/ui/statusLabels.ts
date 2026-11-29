/**
 * Status code -> short user-facing label + tone. Screens never show raw codes
 * (SETUP, IN_TRANSIT, UNDER_REVIEW...). Unknown codes fall back to a neutral tone.
 */
import type { Locale } from '../i18n/types';

export type StatusTone = 'done' | 'active' | 'attention' | 'danger' | 'neutral';
type Label = { ar: string; en: string; ur: string; tone: StatusTone };

const PROJECT: Record<string, Label> = {
  DRAFT: { ar: 'مسودة', en: 'Draft', ur: 'مسودہ', tone: 'neutral' },
  SETUP: { ar: 'قيد التأسيس', en: 'In setup', ur: 'سیٹ اپ جاری', tone: 'attention' },
  PLANNING: { ar: 'قيد التخطيط', en: 'Planning', ur: 'منصوبہ بندی', tone: 'attention' },
  READY_FOR_REVIEW: { ar: 'جاهز للمراجعة', en: 'Ready for review', ur: 'جائزے کے لیے تیار', tone: 'active' },
  APPROVED: { ar: 'معتمد', en: 'Approved', ur: 'منظور شدہ', tone: 'active' },
  ACTIVE: { ar: 'نشط', en: 'Active', ur: 'فعال', tone: 'done' },
  SUSPENDED: { ar: 'موقوف', en: 'Suspended', ur: 'معطل', tone: 'danger' },
  ARCHIVED: { ar: 'مؤرشف', en: 'Archived', ur: 'محفوظ شدہ', tone: 'neutral' },
  INACTIVE: { ar: 'غير نشط', en: 'Inactive', ur: 'غیر فعال', tone: 'neutral' },
};

const TRIP: Record<string, Label> = {
  DRAFT: { ar: 'مخططة', en: 'Planned', ur: 'منصوبہ بند', tone: 'neutral' },
  DISPATCHED: { ar: 'أُرسلت', en: 'Dispatched', ur: 'روانہ', tone: 'active' },
  AT_ORIGIN: { ar: 'في موقع التحميل', en: 'At loading site', ur: 'لوڈنگ مقام پر', tone: 'active' },
  LOADING: { ar: 'تحميل', en: 'Loading', ur: 'لوڈنگ', tone: 'active' },
  LOADED: { ar: 'تم التحميل', en: 'Loaded', ur: 'لوڈ ہو گیا', tone: 'active' },
  WEIGHED_ORIGIN: { ar: 'وُزنت عند التحميل', en: 'Weighed at origin', ur: 'لوڈنگ پر وزن', tone: 'active' },
  IN_TRANSIT: { ar: 'في الطريق', en: 'In transit', ur: 'راستے میں', tone: 'active' },
  ARRIVED: { ar: 'وصلت', en: 'Arrived', ur: 'پہنچ گیا', tone: 'active' },
  AT_DESTINATION: { ar: 'في موقع التفريغ', en: 'At unloading site', ur: 'ان لوڈنگ مقام پر', tone: 'active' },
  UNLOADING: { ar: 'تفريغ', en: 'Unloading', ur: 'ان لوڈنگ', tone: 'active' },
  WEIGHED_DESTINATION: { ar: 'وُزنت عند التفريغ', en: 'Weighed at destination', ur: 'ان لوڈنگ پر وزن', tone: 'active' },
  OFFLOADED: { ar: 'فُرّغت', en: 'Offloaded', ur: 'ان لوڈ ہو گیا', tone: 'active' },
  COMPLETED: { ar: 'مكتملة', en: 'Completed', ur: 'مکمل', tone: 'done' },
  REJECTED: { ar: 'مرفوضة', en: 'Rejected', ur: 'مسترد', tone: 'danger' },
  CANCELLED: { ar: 'ملغاة', en: 'Cancelled', ur: 'منسوخ', tone: 'neutral' },
};

const EXCEPTION: Record<string, Label> = {
  OPEN: { ar: 'مفتوح', en: 'Open', ur: 'کھلا', tone: 'danger' },
  UNDER_REVIEW: { ar: 'قيد المراجعة', en: 'Under review', ur: 'زیر جائزہ', tone: 'attention' },
  RESOLVED: { ar: 'تمت المعالجة', en: 'Resolved', ur: 'حل شدہ', tone: 'done' },
  REJECTED: { ar: 'مرفوض', en: 'Rejected', ur: 'مسترد', tone: 'neutral' },
};

export const STATUS_LABELS = { project: PROJECT, trip: TRIP, exception: EXCEPTION } as const;
export type StatusKind = keyof typeof STATUS_LABELS;

export function statusLabel(kind: StatusKind, code: string | null | undefined, locale: Locale): { text: string; tone: StatusTone } {
  const entry = code ? STATUS_LABELS[kind][code] : undefined;
  if (!entry) return { text: code || '—', tone: 'neutral' };
  return { text: entry[locale] ?? entry.en, tone: entry.tone };
}

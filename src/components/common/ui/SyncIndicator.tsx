import React from 'react';
import { useI18n } from '../../../i18n';
import { TONE_BADGE, TONE_DOT, cx } from './tones';

export type SyncState = 'online' | 'offline' | 'pending';

const TEXT = {
  ar: { online: 'متصل', offline: 'بدون اتصال', pending: (n: number) => `${n} بانتظار الإرسال` },
  en: { online: 'Online', offline: 'Offline', pending: (n: number) => `${n} waiting to send` },
  ur: { online: 'آن لائن', offline: 'آف لائن', pending: (n: number) => `${n} بھیجنے کے منتظر` },
};

/** One dot in the header: online / offline / changes waiting to sync. */
export function SyncIndicator({ state, pendingCount = 0 }: { state: SyncState; pendingCount?: number }) {
  const { locale } = useI18n();
  const words = TEXT[locale] ?? TEXT.en;
  const tone = state === 'online' && pendingCount === 0 ? 'done' : 'attention';
  const parts = [state === 'offline' ? words.offline : words.online];
  if (pendingCount > 0) parts.push(words.pending(pendingCount));
  return (
    <span role="status" className={cx('inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold', TONE_BADGE[tone])}>
      <span aria-hidden="true" className={cx('h-2 w-2 rounded-full', TONE_DOT[tone])} />
      {parts.join(' · ')}
    </span>
  );
}

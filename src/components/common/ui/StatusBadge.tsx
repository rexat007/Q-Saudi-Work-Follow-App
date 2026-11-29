import React from 'react';
import { useI18n } from '../../../i18n';
import { statusLabel, type StatusKind, type StatusTone } from '../../../ui/statusLabels';
import { TONE_BADGE, TONE_DOT, cx } from './tones';

type Props =
  | { kind: StatusKind; code: string | null | undefined; tone?: never; children?: never; className?: string }
  | { tone: StatusTone; children: React.ReactNode; kind?: never; code?: never; className?: string };

/** Colour + dot + Arabic text: never colour alone, never a raw status code. */
export function StatusBadge(props: Props) {
  const { locale } = useI18n();
  const { text, tone } = props.kind
    ? statusLabel(props.kind, props.code, locale)
    : { text: props.children, tone: props.tone };
  return (
    <span className={cx('inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold', TONE_BADGE[tone], props.className)}>
      <span aria-hidden="true" className={cx('h-1.5 w-1.5 rounded-full', TONE_DOT[tone])} />
      {text}
    </span>
  );
}

// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { it, expect, vi } from 'vitest';
import { formatDay, formatWhen, formatTonnes } from '../ui/format';
import { statusLabel } from '../ui/statusLabels';
import { StatusBadge, Stepper, ProgressBar, Sheet, RepeatableRows } from '../components/common/ui';
vi.mock('../i18n', () => ({ useI18n: () => ({ locale: 'ar', t: (k: string) => k, direction: 'rtl' }) }));
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

async function render(ui: React.ReactNode, run: (h: HTMLDivElement) => void | Promise<void>) {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try { await act(async () => root.render(ui)); await run(host); } finally { await act(async () => root.unmount()); host.remove(); }
}

it('formats dates as day/month/year with Western digits, plus today/yesterday', () => {
  const now = new Date(2026, 10, 29, 12, 0);
  expect(formatDay(new Date(2026, 9, 26))).toBe('26/10/2026');
  expect(formatDay({ toDate: () => new Date(2026, 0, 5) })).toBe('05/01/2026');
  expect(formatDay(null)).toBe('—');
  expect(formatDay('not a date')).toBe('—');
  expect(formatWhen(new Date(2026, 10, 29, 9, 40), 'ar', now)).toBe('اليوم 09:40');
  expect(formatWhen(new Date(2026, 10, 28, 18, 5), 'ar', now)).toBe('أمس 18:05');
  expect(formatWhen(new Date(2026, 10, 20, 7, 0), 'en', now)).toBe('20/11/2026 07:00');
  expect(formatTonnes(31.42, 'ar')).toBe('31.4 طن');
});

it('maps raw status codes to Arabic labels and never shows an unknown code as tone', () => {
  expect(statusLabel('project', 'SETUP', 'ar')).toEqual({ text: 'قيد التأسيس', tone: 'attention' });
  expect(statusLabel('trip', 'IN_TRANSIT', 'ar').text).toBe('في الطريق');
  expect(statusLabel('exception', 'OPEN', 'en')).toEqual({ text: 'Open', tone: 'danger' });
  expect(statusLabel('trip', 'SOMETHING_NEW', 'ar')).toEqual({ text: 'SOMETHING_NEW', tone: 'neutral' });
});

it('renders badge text, current step, progress and labelled delete buttons', async () => {
  await render(
    <div>
      <StatusBadge kind="project" code="SETUP" />
      <Stepper label="مراحل" steps={[{ id: 'a', label: 'البيانات', state: 'done' }, { id: 'b', label: 'المواد', state: 'current' }]} />
      <ProgressBar value={4} max={7} label="المرحلة 4 من 7" />
      <RepeatableRows title="الورديات" items={[{ id: 's1', name: 'صباحية' }]} getKey={i => i.id} renderItem={i => i.name}
        addLabel="إضافة وردية" onAdd={() => {}} onRemove={() => {}} removeLabel={i => `حذف ${i.name}`} />
    </div>,
    h => {
      expect(h.textContent).toContain('قيد التأسيس');
      expect(h.querySelector('[aria-current="step"]')!.textContent).toContain('المواد');
      expect(h.querySelector('[role=progressbar]')!.getAttribute('aria-valuenow')).toBe('4');
      expect(h.textContent).toContain('57%');
      expect(h.querySelector('button[aria-label="حذف صباحية"]')).not.toBeNull();
    },
  );
});

it('sheet renders only when open and closes on Escape', async () => {
  const close = vi.fn();
  await render(<Sheet open={false} onClose={close} title="t" closeLabel="إغلاق">x</Sheet>, h => { expect(h.querySelector('[role=dialog]')).toBeNull(); });
  await render(<Sheet open onClose={close} title="استيراد" closeLabel="إغلاق">x</Sheet>, async h => {
    const dialog = h.querySelector('[role=dialog]') as HTMLElement;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    await act(async () => { dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(close).toHaveBeenCalledOnce();
  });
});

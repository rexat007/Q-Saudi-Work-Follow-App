// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { it, expect, vi } from 'vitest';
import { ProjectSetupCard, lifecycleIndex, projectFilterOf } from '../components/wizard/ProjectSetupCard';
vi.mock('../i18n', () => ({ useI18n: () => ({ locale: 'ar', t: (k: string) => k, direction: 'rtl' }) }));
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

it('derives lifecycle stage and filter from status alone', () => {
  expect([lifecycleIndex('SETUP'), lifecycleIndex('READY_FOR_REVIEW'), lifecycleIndex('APPROVED'), lifecycleIndex('ACTIVE')]).toEqual([0, 1, 2, 3]);
  expect(projectFilterOf('DRAFT')).toBe('setup');
  expect(projectFilterOf('APPROVED')).toBe('review');
  expect(projectFilterOf('ARCHIVED')).toBe('closed');
});

it('card shows Arabic status, day/month/year date, current stage and opens the project', async () => {
  const open = vi.fn();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const p: any = { projectId: 'P1', projectCode: 'Q-PRJ-007', nameAr: 'نقل الغلال', clientName: 'سابل', status: 'SETUP', startDate: '2026-10-26' };
  await act(async () => root.render(<ProjectSetupCard project={p} onOpen={open} />));
  expect(host.textContent).toContain('قيد التأسيس');
  expect(host.textContent).toContain('26/10/2026');
  expect(host.textContent).not.toContain('SETUP');
  expect(host.querySelector('[aria-current="step"]')!.textContent).toBe('projects.card.stage.setup');
  await act(async () => host.querySelector('button')!.click());
  expect(open).toHaveBeenCalledOnce();
  await act(async () => root.unmount()); host.remove();
});

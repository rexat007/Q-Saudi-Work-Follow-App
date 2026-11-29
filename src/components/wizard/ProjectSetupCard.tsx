import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { ProjectEntity } from '../../types/entities';
import { useI18n } from '../../i18n';
import { Card, StatusBadge, cx } from '../common/ui';
import { formatDay } from '../../ui/format';

/**
 * Project lifecycle as four stages, derived from project.status alone, so the
 * list costs no extra Firestore reads (setup readiness is evaluated only inside a project).
 */
export const LIFECYCLE_STAGES = ['setup', 'review', 'approval', 'operation'] as const;
export type ProjectFilter = 'all' | 'setup' | 'review' | 'active' | 'closed';

export function lifecycleIndex(status: ProjectEntity['status']): number {
  switch (status) {
    case 'READY_FOR_REVIEW': return 1;
    case 'APPROVED': return 2;
    case 'ACTIVE': case 'SUSPENDED': case 'ARCHIVED': return 3;
    default: return 0; // DRAFT, SETUP, PLANNING
  }
}

export function projectFilterOf(status: ProjectEntity['status']): Exclude<ProjectFilter, 'all'> {
  if (status === 'ACTIVE') return 'active';
  if (status === 'SUSPENDED' || status === 'ARCHIVED') return 'closed';
  if (status === 'READY_FOR_REVIEW' || status === 'APPROVED') return 'review';
  return 'setup';
}

interface ProjectSetupCardProps {
  project: ProjectEntity;
  onOpen: () => void;
}

export function ProjectSetupCard({ project: p, onOpen }: ProjectSetupCardProps) {
  const { t } = useI18n();
  const stage = lifecycleIndex(p.status);
  const inSetup = projectFilterOf(p.status) === 'setup';
  return (
    <Card
      title={<span className="line-clamp-2">{p.nameAr}</span>}
      subtitle={p.clientName}
      aside={<StatusBadge kind="project" code={p.status} />}
      footer={
        <button
          type="button"
          onClick={onOpen}
          className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-stone-800 text-sm font-bold text-stone-50 hover:bg-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <span>{inSetup ? t('projects.batch4.continue_setup') : t('projects.card.open')}</span>
          <ArrowLeft className="h-4 w-4 text-stone-400 ltr:rotate-180" aria-hidden="true" />
        </button>
      }
    >
      <ol aria-label={t('projects.card.lifecycle')} className="m-0 grid list-none grid-cols-4 gap-1.5 p-0 text-center text-xs">
        {LIFECYCLE_STAGES.map((key, i) => (
          <li key={key} aria-current={i === stage ? 'step' : undefined} className="flex flex-col gap-1">
            <span className={cx('h-1.5 rounded-full', i < stage || (i === stage && stage === 3) ? 'bg-emerald-500' : i === stage ? 'bg-amber-500' : 'bg-stone-800')} />
            <span className={cx(i === stage ? 'font-bold text-stone-100' : 'text-stone-500')}>{t(`projects.card.stage.${key}`)}</span>
          </li>
        ))}
      </ol>
      <dl className="m-0 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-stone-500">{t('projects.batch4.start_date')}</dt>
          <dd className="m-0 font-semibold text-stone-200">{formatDay(p.startDate)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-stone-500">{t('projects.card.location')}</dt>
          <dd className="m-0 truncate font-semibold text-stone-200">{p.location?.addressAr || t('analytics.ui.kingdom_of_saudi_arabia')}</dd>
        </div>
      </dl>
      <p className="m-0 font-mono text-xs text-stone-500">{p.projectCode}</p>
    </Card>
  );
}

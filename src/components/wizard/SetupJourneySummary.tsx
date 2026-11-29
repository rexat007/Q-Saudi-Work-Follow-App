import React from 'react';
import {useI18n} from '../../i18n';
import {PROJECT_SETUP_LAYERS,type ProjectSetupLayer} from '../../services/projectSetupWorkflow.service';
import {readinessBlockerKey,type EvaluatedReadinessView} from '../../i18n/readinessPresentation';
/** Orientation only. Position is never a readiness percentage or permission to advance. */
export function SetupJourneySummary({current,projectId,statusLabel,result,pending=false,unavailable=false,accessVisible=true}:{current:ProjectSetupLayer;projectId?:string;statusLabel:string;result?:EvaluatedReadinessView|null;pending?:boolean;unavailable?:boolean;accessVisible?:boolean}){
 const {t}=useI18n();const layers=PROJECT_SETUP_LAYERS.filter(l=>l.id!=='ACCESS'||accessVisible),position=layers.findIndex(l=>l.id===current);
 const verified=!pending&&!unavailable&&result?.projectId===projectId?result:null;
 const rows=(['lifecycle','setup','operational'] as const).map(key=>{const ready=Boolean(verified?.[key].ready);const text=t(verified?verified[key].ready?'ui3.confirmed':verified[key].blockers[0]?readinessBlockerKey(verified[key].blockers[0].code):'readiness.notReady':unavailable?'readiness.unavailable':'ui3.pending');return {key,ready,known:Boolean(verified),text};});
 // A vertical checklist: each readiness area gets a full-width row, so long Arabic text never wraps word by word.
 return <section aria-label={t('ui3.setup.title')} className="min-w-0 space-y-3 rounded-2xl border border-stone-800 bg-stone-950 p-4 text-sm leading-relaxed" data-testid="ui3-setup-progress">
  <div className="flex items-baseline justify-between gap-2"><h3 className="m-0 text-base font-bold text-stone-50">{t('ui3.setup.title')}</h3><span className="text-xs text-stone-400">{position>=0?t('ui3.position',{current:position+1,total:layers.length}):t('ui3.pending')}</span></div>
  <p className="m-0 text-stone-300">{t('rb2.project_status')}: <strong className="text-stone-50">{statusLabel}</strong></p>
  <dl className="m-0 flex flex-col gap-2">{rows.map(row=><div key={row.key} className="flex items-start gap-2.5 rounded-xl bg-stone-900 p-2.5"><span aria-hidden="true" className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${row.ready?'bg-emerald-500/15 text-emerald-300':row.known?'bg-amber-500/15 text-amber-300':'bg-stone-800 text-stone-400'}`}>{row.ready?'✓':row.known?'!':'…'}</span><div className="min-w-0"><dt className="text-xs text-stone-400">{t(`readiness.${row.key}`)}</dt><dd className={`m-0 mt-0.5 text-sm font-semibold ${row.ready?'text-emerald-300':'text-amber-200'}`}>{row.text}</dd></div></div>)}</dl>
  <p className="m-0 text-xs text-stone-500">{t('ui3.position_help')} {t('readiness.separation')}</p>
 </section>;
}

import {assertSetupReceiptConverged} from '../../services/setupConvergenceProof';
import {FleetProfileEditor} from '../masterData/FleetProfileEditor';
import {CanonicalFleetIdentityEditor} from '../masterData/CanonicalFleetIdentityEditor';
import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n';
import { canonicalProjectRead } from '../../services/projectReadTransport';
import { projectCanonicalRefreshService, type ProjectCanonicalRefreshSnapshot } from '../../services/projectCanonicalRefresh.service';
import { setupCommand, SetupMutationSession } from '../../services/setupOrchestration.service';
import { setupErrorKey } from '../../i18n/setupErrors';
import type { SetupFleetContext, SetupParticipant } from '../../types/setupFleet';
import { assignmentPreview, allocationPreview, eligibleAffiliatedParticipants, eligibleSetupParticipants } from '../../utils/setupFleetActions';
import { useProjectEditorLifetime } from './useProjectEditorLifetime';

type Action = { mode: 'DRIVER' | 'TRUCK' | 'AFFILIATION' | 'ASSIGNMENT' | 'ALLOCATION' | 'REACTIVATE' | 'SUSPEND' | 'REMOVE' | 'PROFILE'; entity?: SetupParticipant };
interface Props {
  projectId: string;
  mutable: boolean;
  cleanupAllowed?: boolean;
  canonicalContext?: SetupFleetContext|null;
  revision?: number;
  isCurrent: () => boolean;
  apply: (snapshot: ProjectCanonicalRefreshSnapshot) => void;
}
const control = 'w-full min-h-11 rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 focus:border-amber-500 focus:outline-none disabled:opacity-50';

export function FleetSetupWorkspace({ projectId, mutable, revision, isCurrent, apply, cleanupAllowed=false, canonicalContext }: Props) {
  const { t, direction } = useI18n();
  const life = useProjectEditorLifetime(projectId, true, isCurrent);
  const latestRead = useRef<symbol | null>(null);
  const [context, setContext] = useState<SetupFleetContext | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'DRIVER' | 'TRUCK' | 'PARTICIPATION'>('TRUCK');
  const [query, setQuery] = useState('');
  const [action, setAction] = useState<Action | null>(null);
  const editorContext = useRef<SetupFleetContext | null>(null);
  useEffect(()=>{if(!mutable&&!cleanupAllowed){setAction(null);editorContext.current=null;}},[mutable,cleanupAllowed]);
  const openAction = (next: Action) => { if (context) editorContext.current = context; setAction(next); };
  const load = async () => {
    const request = life.capture(), readId = Symbol('setup-read'); latestRead.current = readId; setError(false); setLoading(true);
    try { const snapshot=canonicalContext!==undefined?await projectCanonicalRefreshService.refresh(projectId,{isCurrent:()=>life.isCurrent(request)}):null;const data=snapshot?snapshot.setup:await canonicalProjectRead<SetupFleetContext>(projectId, 'setup-context');
      // A missing/mismatched coherent setup is a read failure, not a new parent revision.
      // Publishing it made the Roster host reload forever (revision -> load -> revision).
      if(!data || data.projectId!==projectId)throw Error('CONTEXT_UNAVAILABLE');
      if (life.isCurrent(request) && latestRead.current === readId){if(snapshot)apply(snapshot);setContext(data);} }
    catch { if (life.isCurrent(request) && latestRead.current === readId) { setContext(null); setError(true); } }
    finally { if (life.isCurrent(request) && latestRead.current === readId) setLoading(false); }
  };
  useEffect(() => {if(canonicalContext?.projectId===projectId){latestRead.current=Symbol('coherent-parent');setContext(canonicalContext);setLoading(false);setError(false);}else void load();}, [projectId, revision,canonicalContext]);

  const allParticipants = (context?.participants || []).filter(p => tab === 'PARTICIPATION' ? p.kind === 'CARRIER' || p.kind === 'MATERIAL' : p.kind === tab);
  const name = (id: string | null | undefined) => context?.participants.find(p => p.id === id)?.name || id || '—';
  const metaOf = (p: SetupParticipant) => [p.affiliation?.carrierId ? name(p.affiliation.carrierId) : '', p.kind === 'DRIVER' ? (p.assignment?.truckId ? name(p.assignment.truckId) : '') : p.kind === 'TRUCK' ? [p.assignment?.driverId ? name(p.assignment.driverId) : '', p.allocation?.materialId ? name(p.allocation.materialId) : ''].filter(Boolean).join(' · ') : ''].filter(Boolean).join(' · ');
  const needle = query.trim().toLowerCase();
  const participants = needle ? allParticipants.filter(p => `${p.name} ${metaOf(p)}`.toLowerCase().includes(needle)) : allParticipants;
  return <section dir={direction} aria-label={t('setup.fleet')} className="min-w-0 space-y-4 rounded-2xl border border-stone-800 bg-stone-950 p-4 sm:p-5">
    {!context ? <div role={error ? 'alert' : 'status'}>{t(error ? 'setup.errors.read' : 'shared.status.loading')}{error && !action && <button className="ms-3 inline-flex h-11 items-center rounded-xl border border-stone-700 px-4 text-sm font-bold text-stone-200 hover:bg-stone-800" onClick={() => void load()}>{t('setup.retry')}</button>}</div> : <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="m-0 text-base font-bold text-stone-50">{t('setup.fleet')}</h3>
      {mutable && !loading && <div className="flex flex-wrap gap-2">{(['DRIVER', 'TRUCK'] as const).map(mode => <button key={mode} className="inline-flex h-11 items-center rounded-xl bg-amber-500 px-4 text-sm font-extrabold text-stone-950 hover:bg-amber-400" onClick={() => openAction({ mode })}>{t(`setup.add.${mode}`)}</button>)}</div>}
    </div>
    <div role="tablist" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">{(['DRIVER', 'TRUCK', 'PARTICIPATION'] as const).map(value => <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)} className={`h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-semibold ${tab === value ? 'border-amber-500 bg-amber-500/15 text-amber-300' : 'border-stone-700 text-stone-300 hover:bg-stone-800'}`}>{t(`setup.tab.${value}`)}</button>)}</div>
    {loading && <p role="status">{t('shared.status.loading')}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('setup.search')} aria-label={t('setup.search')} className="h-11 min-w-0 flex-1 rounded-xl border border-stone-700 bg-stone-950 px-3 text-sm text-stone-100 placeholder:text-stone-500 focus:border-amber-500 focus:outline-none" />
      <span className="shrink-0 rounded-full bg-stone-800 px-3 py-1 text-xs font-semibold text-stone-300">{t('setup.count', { count: participants.length })}</span>
    </div>
    <div role="tabpanel" tabIndex={0} aria-label={t('ui3.fleet_table')} className="min-w-0 overflow-hidden rounded-2xl border border-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
      <table className="block w-full text-start text-sm"><thead className="sr-only"><tr>{['identity', 'membership', 'state', 'actions'].map(key => <th key={key}>{t(`setup.${key}`)}</th>)}</tr></thead>
        <tbody className="block">{participants.map(p => {
          // A driver's state follows the truck it is assigned to; before this, every driver showed as partial.
          const row = p.kind === 'DRIVER' ? context.fleet.rows.find(r => r.driverId === p.id) : context.fleet.rows.find(r => r.truckId === p.id);
          const integrity = Boolean(p.issue || row?.classification === 'INTEGRITY_ERROR');
          const meta = metaOf(p);
          const statusNote = [p.globalStatus && p.globalStatus !== 'ACTIVE' ? t(`setup.status.${p.globalStatus}`) : !p.globalStatus ? t('setup.status.MISSING') : '', p.membershipStatus !== 'ACTIVE' ? t(`setup.status.${p.membershipStatus}`) : '', p.affiliation && p.affiliation.status !== 'ACTIVE' ? t(`setup.status.${p.affiliation.status}`) : ''].filter(Boolean).join(' · ');
          return <tr key={`${p.kind}/${p.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-stone-800 px-3 py-2.5 last:border-b-0 hover:bg-stone-900/60">
            <td className="min-w-0 flex-1 basis-56"><div className="truncate font-bold text-stone-50">{p.name}</div>{meta && <div className="truncate text-xs text-stone-400">{meta}</div>}</td>
            <td className={statusNote ? 'text-xs font-semibold text-amber-300' : 'sr-only'}>{statusNote || t(`setup.status.${p.membershipStatus}`)}</td>
            <td className="flex shrink-0 items-center"><span title={row ? `${t('setup.assignment')}: ${t(row.assignmentEligible ? 'setup.usable' : 'setup.unavailable')} · ${t('setup.allocation')}: ${t(row.allocationEligible ? 'setup.usable' : 'setup.unavailable')}` : undefined} className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${integrity ? 'border-rose-700 text-rose-300' : row?.classification === 'OPERATIONAL' ? 'border-emerald-700 text-emerald-300' : !p.eligible || row?.classification === 'INELIGIBLE' ? 'border-stone-500 text-stone-300' : 'border-amber-700 text-amber-300'}`}>{t(`setup.state.${integrity ? 'INTEGRITY_ERROR' : row?.classification || (p.eligible ? 'PARTIAL' : 'INELIGIBLE')}`)}</span>
              {(!p.eligible || integrity) && <span className="ms-2 text-xs text-stone-300">{t(integrity ? 'setup.errors.integrity' : 'setup.errors.ineligible')}</span>}
              {row && <span className="sr-only">{t('setup.assignment')}: {t(row.assignmentEligible ? 'setup.usable' : 'setup.unavailable')} {t('setup.allocation')}: {t(row.allocationEligible ? 'setup.usable' : 'setup.unavailable')}</span>}
            </td>
            <td className="ms-auto w-40 shrink-0 sm:w-44">{(mutable||cleanupAllowed) && !loading && !integrity && <select aria-label={`${t('setup.actions')} ${p.name}`} value="" className={control} onChange={e => { if (e.target.value) openAction({ mode: e.target.value as Action['mode'], entity: p }); }}>
              <option value="">{t('setup.manage')}</option>
              {mutable && p.membershipStatus !== 'ACTIVE' && <option value="REACTIVATE" disabled={!p.canReactivate}>{t('setup.reactivate')}</option>}
              {cleanupAllowed && <>{p.membershipStatus==='ACTIVE'&&<option value="SUSPEND">{t('rb2.suspend')}</option>}{p.membershipStatus!=='REMOVED'&&<option value="REMOVE">{t('rb2.remove')}</option>}</>}
              {mutable && p.membershipStatus==='ACTIVE' && (p.kind==='DRIVER'||p.kind==='TRUCK') && <option value="PROFILE">{t('rb2.profile')}</option>}
              {(p.kind === 'DRIVER' || p.kind === 'TRUCK') && <><option disabled={!mutable&&!p.affiliation} value="AFFILIATION">{t('setup.manageCarrier')}</option><option disabled={!mutable&&!p.assignment} value="ASSIGNMENT">{t('setup.manageAssignment')}</option></>}
              {p.kind === 'TRUCK' && <option disabled={!mutable&&!p.allocation} value="ALLOCATION">{t('setup.manageAllocation')}</option>}
            </select>}</td>
          </tr>;
        })}</tbody></table>
      {!loading && !participants.length && <p className="m-0 p-6 text-center text-sm text-stone-400">{t('setup.empty')}</p>}
    </div>
    </>}
    {action && editorContext.current && <FleetCommandEditor key={`${action.mode}/${action.entity?.id || 'new'}`} projectId={projectId} context={context || editorContext.current} action={action} cleanupOnly={!mutable} readAvailable={Boolean(context) && !loading} isCurrent={isCurrent}
      onClose={() => setAction(null)} onDependency={() => openAction({ mode: !action.entity?.assignment&&action.entity?.allocation?'ALLOCATION':'ASSIGNMENT', entity: action.entity })}
      refresh={async (verify) => {
        const request = life.capture(), readId = Symbol('setup-refresh'); latestRead.current = readId;
        try {
          const snapshot=await projectCanonicalRefreshService.refresh(projectId,{isCurrent:()=>life.isCurrent(request)}),next=snapshot.setup!;
          verify?.(snapshot);
          if (life.isCurrent(request) && latestRead.current === readId) { setContext(next); setLoading(false); setError(false); apply(snapshot); }
          return snapshot;
        } catch (error) {
          if (life.isCurrent(request) && latestRead.current === readId) { setContext(null); setLoading(false); setError(true); }
          throw error;
        }
      }} />}
  </section>;
}

export function FleetCommandEditor({ projectId, context, action, isCurrent, onClose, onDependency, refresh, readAvailable = true, cleanupOnly=false }: {
  projectId: string; context: SetupFleetContext; action: Action; isCurrent: () => boolean; onClose: () => void; onDependency: () => void;
  refresh: (verify?:(snapshot:ProjectCanonicalRefreshSnapshot)=>void) => Promise<ProjectCanonicalRefreshSnapshot>; readAvailable?: boolean;cleanupOnly?:boolean;
}) {
  const { t, direction } = useI18n();
  const life = useProjectEditorLifetime(projectId, true, isCurrent);
  const session = useRef(new SetupMutationSession()).current;
  const receipt=useRef<{surface:string;payload:any;result:any}|null>(null);
  const execute=async(surface:string,payload:any)=>{const result=await setupCommand(projectId,surface,payload);receipt.current={surface,payload,result};return result;};
  const refreshWithProof=()=>refresh(snapshot=>{const r=receipt.current;if(!r)throw Error('REFRESH_INCOHERENT');assertSetupReceiptConverged(projectId,r.surface,r.payload,r.result,snapshot);});
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const [dependencies,setDependencies]=useState<Record<string,number>|null>(null);
  const [carrierId, setCarrierId] = useState(action.entity?.affiliation?.carrierId || '');
  const [driverId, setDriverId] = useState(action.entity?.kind === 'DRIVER' ? action.entity.id : action.entity?.assignment?.driverId || '');
  const [truckId, setTruckId] = useState(action.entity?.kind === 'TRUCK' ? action.entity.id : action.entity?.assignment?.truckId || '');
  const [materialId, setMaterialId] = useState(action.entity?.allocation?.materialId || '');
  const [close, setClose] = useState(cleanupOnly), [confirmed, setConfirmed] = useState('');
  const { mode, entity } = action;
  const carriers = eligibleSetupParticipants(context, 'CARRIER');
  const drivers = eligibleAffiliatedParticipants(context, 'DRIVER');
  const trucks = eligibleAffiliatedParticipants(context, 'TRUCK');
  const selectedDriver = drivers.find(d => d.id === driverId);
  const assignment = assignmentPreview(context, driverId, truckId);
  const allocation = allocationPreview(context, truckId, materialId);
  const currentAssignment = entity?.assignment;
  const currentAllocation = entity?.allocation;
  const affiliationCommand = close ? 'INACTIVATE' : !entity?.affiliation ? 'SET_AFFILIATION' : entity.affiliation.carrierId !== carrierId ? 'REASSIGN' : entity.affiliation.status === 'INACTIVE' ? 'REACTIVATE_AFFILIATION' : 'SET_AFFILIATION';
  const replacing = !close && (mode === 'ASSIGNMENT' && assignment?.command === 'REASSIGN' || mode === 'ALLOCATION' && allocation?.command === 'REALLOCATE' || mode === 'AFFILIATION' && affiliationCommand === 'REASSIGN');
  const confirmationSignature = JSON.stringify({ driverId, truckId, materialId, carrierId, affected: assignment?.affected, allocation: allocation?.current, affiliation: entity?.affiliation });
  const confirmationValid = confirmed === confirmationSignature;
  const valid = mode==='REMOVE' ? Boolean(entity&&entity.membershipStatus!=='REMOVED') : mode==='SUSPEND' ? entity?.membershipStatus==='ACTIVE' : mode === 'REACTIVATE' ? Boolean(entity?.canReactivate && entity.membershipStatus !== 'ACTIVE') :
      mode === 'AFFILIATION' ? close ? Boolean(entity?.affiliation) : Boolean(entity?.eligible && carriers.some(c => c.id === carrierId)) :
        mode === 'ASSIGNMENT' ? close ? Boolean(currentAssignment) : Boolean(assignment) : close ? Boolean(currentAllocation) : Boolean(allocation);
  const display = (id?: string) => context.participants.find(p => p.id === id)?.name || id || '—';
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (session.busy || !isCurrent() || !session.committed && readAvailable && (!valid || replacing && !confirmationValid)) return;
    const request = life.capture(); const current = () => life.isCurrent(request);
    setBusy(true); setError(null);
    try {
      if (!readAvailable && !session.committed) { await refresh(); return; }
      const ok = await session.run(projectId, () => {
        if(mode==='SUSPEND'||mode==='REMOVE')return execute('membership-commands',{kind:entity!.kind,entityId:entity!.id,command:mode});
        if (mode === 'REACTIVATE') return execute( 'membership-commands', { kind: entity!.kind, entityId: entity!.id, command: 'REACTIVATE' });
        if (mode === 'AFFILIATION') return execute( 'affiliation-commands', { kind: entity!.kind, entityId: entity!.id, carrierId: close ? entity!.affiliation!.carrierId : carrierId, command: affiliationCommand });
        if (mode === 'ASSIGNMENT') return execute( 'assignment-commands', close ? { command: 'CLOSE', assignmentId: currentAssignment!.assignmentId } : { command: assignment!.command, driverId, truckId });
        return execute( 'allocation-commands', close ? { command: 'CLOSE', allocationId: currentAllocation!.allocationId } : { command: allocation!.command, truckId, materialId });
      }, current, () => { }, refreshWithProof);
      if (ok && current()) onClose();
    } catch (err: any) { if (current()){setError(session.committed ? 'setup.errors.refresh' : !readAvailable ? 'setup.errors.read' : setupErrorKey(err));setDependencies(err.dependencies||null);} }
    finally { if (current()) setBusy(false); }
  };
  const select = (label: string, value: string, change: (v: string) => void, options: SetupParticipant[]) => <label className="block space-y-1">{t(label)}<select required className={control} value={value} disabled={busy || session.committed || !readAvailable} onChange={e => { change(e.target.value); setConfirmed(''); }}><option value="">{t('setup.choose')}</option>{options.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>;
  if(mode==='PROFILE')return <FleetProfileEditor projectId={projectId} entity={entity!} isCurrent={isCurrent} onClose={onClose} refresh={refresh}/>;
  if(mode==='DRIVER'||mode==='TRUCK')return <CanonicalFleetIdentityEditor projectId={projectId} kind={mode} carriers={carriers} isCurrent={isCurrent} onClose={onClose} readAvailable={readAvailable} committed={session.committed} onSubmit={async data=>{
    if(!readAvailable&&!session.committed){await refresh();return false;}
    const request=life.capture(),current=()=>life.isCurrent(request);setBusy(true);
    try{const ok=await session.run(projectId,()=>mode==='DRIVER'?execute('setup-driver',{driverData:{driverName:data.driverName,residencyId:data.residencyId,carrierId:data.carrierId,...(data.phone?{phone:data.phone}:{})}}):execute('setup-truck',{truckData:{plateNumber:data.plateNumber,carrierId:data.carrierId,...(data.truckType?{truckType:data.truckType}:{}),...(data.tareWeightKg!==undefined?{tareWeightKg:data.tareWeightKg}:{}),...(data.maxGrossWeightKg!==undefined?{maxGrossWeightKg:data.maxGrossWeightKg}:{})}}),current,()=>{},refreshWithProof);if(!ok)throw Error('PROJECT_CONTEXT_STALE');}
    catch(e){if(session.committed)throw Error('MUTATION_REFRESH_PENDING');throw e;}finally{if(current())setBusy(false);}
  }}/>;
  return <div dir={direction} className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-stone-950/80 p-4" role="dialog" aria-modal="true" aria-label={t(mode==='SUSPEND'?'rb2.suspend':mode==='REMOVE'?'rb2.remove':`setup.editor.${mode}`)}>
    <form onSubmit={submit} className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl border border-stone-700 bg-stone-900 p-4 sm:p-6">
      <h3 className="font-bold">{t(mode==='SUSPEND'?'rb2.suspend':mode==='REMOVE'?'rb2.remove':`setup.editor.${mode}`)} {entity?.name}</h3>

      {mode === 'REACTIVATE' && <p>{entity?.name} · {t(`setup.status.${entity?.membershipStatus}`)} · {t(`setup.status.${entity?.globalStatus || 'MISSING'}`)}</p>}
      {mode === 'AFFILIATION' && <><p>{t('setup.current')}: {display(entity?.affiliation?.carrierId)}</p>{!close && select('setup.carrier', carrierId, setCarrierId, carriers)}</>}
      {mode === 'ASSIGNMENT' && <><p>{t('setup.current')}: {display(currentAssignment?.driverId)} → {display(currentAssignment?.truckId)}</p>{!close && <>{select('setup.driver', driverId, setDriverId, drivers)}{select('setup.truck', truckId, setTruckId, trucks.filter(p => !selectedDriver || p.affiliation?.carrierId === selectedDriver.affiliation?.carrierId))}</>}</>}
      {mode === 'ALLOCATION' && <><p>{t('setup.current')}: {display(currentAllocation?.materialId)}</p>{!close && <>{select('setup.truck', truckId, setTruckId, trucks)}{select('setup.material', materialId, setMaterialId, eligibleSetupParticipants(context, 'MATERIAL'))}</>}</>}
      {((mode === 'ASSIGNMENT' && currentAssignment) || (mode === 'ALLOCATION' && currentAllocation) || (mode === 'AFFILIATION' && entity?.affiliation?.status === 'ACTIVE')) && <label className="flex gap-2"><input type="checkbox" checked={close} disabled={busy || session.committed || !readAvailable || cleanupOnly} onChange={e => { setClose(e.target.checked); setConfirmed(''); }} />{t(mode === 'AFFILIATION' ? 'setup.inactivate' : 'setup.closeRelationship')}</label>}
      {replacing && <div className="space-y-2 rounded-lg border border-amber-700 p-3"><p>{t('setup.displacement')}</p>
        {mode === 'ASSIGNMENT' && assignment?.affected.map(r => <p key={r.assignmentId}>{display(r.driverId)} → {display(r.truckId)}</p>)}
        <p>{t('setup.requested')}: {mode === 'ASSIGNMENT' ? `${display(driverId)} → ${display(truckId)}` : mode === 'ALLOCATION' ? `${display(currentAllocation?.materialId)} → ${display(materialId)}` : `${display(entity?.affiliation?.carrierId)} → ${display(carrierId)}`}</p>
        <label className="flex gap-2"><input type="checkbox" checked={confirmationValid} disabled={busy || session.committed || !readAvailable} onChange={e => setConfirmed(e.target.checked ? confirmationSignature : '')} />{t('setup.confirmDisplacement')}</label>
      </div>}
      {error && <div role="alert"><p>{t(error)}</p>{dependencies&&Object.entries(dependencies).filter(([,count])=>count>0).map(([kind,count])=><p key={kind}>{t(`rb2.dependencies.${kind}`)}: {count}</p>)}{error === 'setup.errors.dependency' && (entity?.kind==='DRIVER'||entity?.kind==='TRUCK') && <button type="button" onClick={onDependency}>{t(!entity?.assignment&&entity?.allocation?'setup.manageAllocation':'setup.manageAssignment')}</button>}</div>}
      <div className="flex flex-wrap justify-end gap-3"><button type="button" className="inline-flex h-11 items-center rounded-xl border border-stone-700 px-4 text-sm font-bold text-stone-200 hover:bg-stone-800" disabled={busy} onClick={onClose}>{t('shared.actions.cancel')}</button><button className="inline-flex h-11 items-center rounded-xl bg-amber-500 px-5 text-sm font-extrabold text-stone-950 hover:bg-amber-400 disabled:opacity-50" disabled={busy || readAvailable && !session.committed && (!valid || replacing && !confirmationValid)}>{t(busy ? 'shared.status.loading' : session.committed || !readAvailable ? 'setup.retry' : 'shared.actions.confirm')}</button></div>
    </form>
  </div>;
}

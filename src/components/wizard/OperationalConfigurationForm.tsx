import React,{useEffect,useState} from 'react';
import type {ProjectEntity} from '../../types/entities';
import type {OperationalConfiguration,OperationalCheckpoint,OperationalImpactAssessment} from '../../types/operationalProfile';
import {validateOperationalConfiguration} from '../../services/operationalProfileResolver';
import {projectService} from '../../services/project.service';
import {useI18n} from '../../i18n';
import {Plus,Trash2} from 'lucide-react';
import {fieldClass} from '../common/ui';
const empty:OperationalConfiguration={schemaVersion:1,loadingMeasurementMode:'WEIGHBRIDGE',unloadingMeasurementMode:'WEIGHBRIDGE',driverIntakeMode:'MIXED',routeConfiguration:{loadingLocation:'',unloadingLocation:''},capacityEstimationPolicy:{mode:'NONE'},shiftConfiguration:{mode:'NONE'},requiredCheckpoints:[]};
export function OperationalConfigurationForm({project,canEdit,onSaved}:{project:ProjectEntity;canEdit:boolean;onSaved?:(project:ProjectEntity)=>void}){
 const {t}=useI18n(),[config,setConfig]=useState<OperationalConfiguration>(()=>structuredClone(project.operationalConfiguration||empty)),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[errorNotice,setErrorNotice]=useState(''),[ack,setAck]=useState(false),[assessment,setAssessment]=useState<OperationalImpactAssessment|null>(null);
 useEffect(()=>{setConfig(structuredClone(project.operationalConfiguration||empty));setNotice('');setErrorNotice('');setAck(false);setAssessment(null);},[project.projectId,project.version]);
 const off=!canEdit||busy;
 const labelText=(key:string)=><span className="text-sm font-semibold text-stone-200">{t(key)}</span>;
 const select=(label:string,value:string,values:string[],change:(value:string)=>void)=><label className="flex flex-col gap-1.5">{labelText(`op.${label}`)}<select disabled={off} className={fieldClass} value={value} onChange={e=>change(e.target.value)}>{values.map(v=><option key={v} value={v}>{t(`op.${v}`)}</option>)}</select></label>;
 const rowCard="relative grid grid-cols-1 gap-3 rounded-2xl border border-stone-800 bg-stone-900/60 p-3 pe-14 sm:grid-cols-2";
 const removeBtn=(onClick:()=>void)=><button type="button" disabled={off} aria-label={t('op.remove')} title={t('op.remove')} onClick={onClick} className="absolute end-2 top-2 flex h-11 w-11 items-center justify-center rounded-xl bg-stone-800 text-rose-300 hover:bg-stone-700 disabled:opacity-40"><Trash2 size={18} aria-hidden="true"/></button>;
 const addBtn=(onClick:()=>void)=><button type="button" disabled={off} onClick={onClick} className="inline-flex h-11 items-center gap-1.5 self-start rounded-xl border border-dashed border-stone-600 px-3 text-sm font-bold text-amber-400 hover:bg-stone-800 disabled:opacity-40"><Plus size={16} aria-hidden="true"/>{t('op.add')}</button>;
 const toTime=(m:number)=>String(Math.floor(Number(m)/60)).padStart(2,'0')+':'+String(Number(m)%60).padStart(2,'0');
 const fromTime=(v:string)=>v.split(':').reduce((a,n,index)=>a+Number(n)*(index===0?60:1),0);
 const setShift=(i:number,k:string,value:string|number)=>setConfig({...config,shiftConfiguration:{...config.shiftConfiguration,shifts:config.shiftConfiguration.shifts!.map((v,index)=>index===i?{...v,[k]:value}:v)}});
 const setEntry=(index:number,k:'truckType'|'materialId'|'tonnes',raw:string)=>{if(config.capacityEstimationPolicy.mode!=='MATERIAL_TRUCK_MATRIX')return;const entries=config.capacityEstimationPolicy.entries.map((v,i)=>i===index?{...v,[k]:k==='tonnes'?Number(raw):raw}:v);setConfig({...config,capacityEstimationPolicy:{mode:'MATERIAL_TRUCK_MATRIX',entries}});};
 const route=config.routeConfiguration;
 async function save(){
   setBusy(true);setNotice('');setErrorNotice('');setAssessment(null);
   try{
     const valid=validateOperationalConfiguration(config);
     if(project.operationalConfiguration&&JSON.stringify(project.operationalConfiguration)===JSON.stringify(valid)){
       setNotice('op.no_change');return;
     }
     if(typeof projectService.assessOperationalImpact==='function'){
       const res=await projectService.assessOperationalImpact(project.projectId,valid,project.version||0);
       if(res.decision==='NO_CHANGE'){setNotice('op.no_change');return;}
       if(res.decision==='BLOCKED'){
         const code=res.reasons[0]||'save_failed';
         setErrorNotice(`op.${code}`);return;
       }
       if(res.decision==='REVIEW_REQUIRED'){
         setAssessment(res);return;
       }
       const saved=await projectService.configureOperations(project.projectId,valid,project.version||0,ack,res.assessmentSignature);
       if(saved)onSaved?.(saved);setNotice('op.saved');return;
     }
     const saved=await projectService.configureOperations(project.projectId,valid,project.version||0,ack);
     if(saved)onSaved?.(saved);setNotice('op.saved');
   }catch(err:any){
     const code=err?.code||err?.message;
     if(code&&typeof code==='string'&&(code.startsWith('OPERATIONAL_')||code.startsWith('PROJECT_')||code.includes('MIGRATION')||code.includes('WORKSPACE'))){
       setErrorNotice(`op.${code}`);
     }else{
       setNotice('op.save_failed');
     }
   }finally{setBusy(false);}
 }
 async function applyReviewed(){
   if(!assessment)return;
   setBusy(true);setNotice('');setErrorNotice('');
   try{
     const valid=validateOperationalConfiguration(config);
     const saved=await projectService.configureOperations(project.projectId,valid,project.version||0,ack,assessment.assessmentSignature);
     if(saved)onSaved?.(saved);
     setNotice(assessment.workspaceState==='CONNECTED'?'op.saved_maintenance_required':'op.saved');
     setAssessment(null);
   }catch(err:any){
     const code=err?.code||err?.message;
     if(code&&typeof code==='string'){
       setErrorNotice(`op.${code}`);
     }else{
       setNotice('op.save_failed');
     }
   }finally{setBusy(false);}
 }
 return <section className="bg-stone-950 border border-stone-800 rounded-2xl p-4 sm:p-5 space-y-5"><div className="space-y-1"><h3 className="m-0 text-base font-bold text-stone-50">{t('op.configuration')}</h3><p className="m-0 text-sm leading-relaxed text-stone-400">{t('op.configuration_help')}</p></div>
 <div className="grid gap-4 sm:grid-cols-2">{select('loading_question',config.loadingMeasurementMode,['WEIGHBRIDGE','NONE'],v=>setConfig({...config,loadingMeasurementMode:v as any}))}{select('unloading_question',config.unloadingMeasurementMode,['WEIGHBRIDGE','NONE'],v=>setConfig({...config,unloadingMeasurementMode:v as any}))}
 {select('intake_question',config.driverIntakeMode,['PRELOADED_ROSTER','ON_FIRST_OPERATION','MIXED'],v=>setConfig({...config,driverIntakeMode:v as any}))}
 {(['loadingLocation','unloadingLocation','distanceKm','expectedTravelMinutes','toleranceMinutes'] as const).map(k=><label key={k} className="flex flex-col gap-1.5">{labelText(`op.${k}`)}<input disabled={off} className={fieldClass} type={k.endsWith('Location')?'text':'number'} inputMode={k.endsWith('Location')?undefined:'numeric'} min="0" value={route[k]??''} onChange={e=>{const next={...route};if(k.endsWith('Location'))(next as any)[k]=e.target.value;else if(e.target.value==='')delete next[k];else (next as any)[k]=Number(e.target.value);setConfig({...config,routeConfiguration:next});}}/></label>)}
 {select('capacity_question',config.capacityEstimationPolicy.mode,['NONE','TRUCK_CAPACITY','PROJECT_STANDARD','MATERIAL_TRUCK_MATRIX'],v=>setConfig({...config,capacityEstimationPolicy:v==='PROJECT_STANDARD'?{mode:v,tonnes:0}:v==='MATERIAL_TRUCK_MATRIX'?{mode:v,entries:[]}:{mode:v as 'NONE'|'TRUCK_CAPACITY'}}))}
 {config.capacityEstimationPolicy.mode==='PROJECT_STANDARD'&&<label className="flex flex-col gap-1.5">{labelText('op.tonnes')}<input className={fieldClass} type="number" inputMode="decimal" min="0.001" step="any" disabled={off} value={config.capacityEstimationPolicy.tonnes} onChange={e=>setConfig({...config,capacityEstimationPolicy:{mode:'PROJECT_STANDARD',tonnes:Number(e.target.value)}})}/></label>}
 </div>
 {config.capacityEstimationPolicy.mode==='MATERIAL_TRUCK_MATRIX'&&<fieldset className="m-0 flex flex-col gap-3 border-0 p-0"><legend className="mb-2 text-sm font-bold text-stone-100">{t('op.capacity_matrix')}</legend><datalist id="op-truck-types">{['TIPPER_32M3','TRAILER_24M','FLATBED','DUMPER'].map(type=><option key={type} value={type}>{t(`rb2.truckType.${type}`)}</option>)}</datalist>{config.capacityEstimationPolicy.entries.map((entry,index)=><div key={index} className={rowCard}>{(['truckType','materialId','tonnes'] as const).map(k=><label key={k} className="flex flex-col gap-1.5">{labelText(`op.${k}`)}<input className={fieldClass} disabled={off} list={k==='truckType'?'op-truck-types':undefined} type={k==='tonnes'?'number':'text'} value={entry[k]} onChange={e=>setEntry(index,k,e.target.value)}/></label>)}{removeBtn(()=>{if(config.capacityEstimationPolicy.mode==='MATERIAL_TRUCK_MATRIX')setConfig({...config,capacityEstimationPolicy:{...config.capacityEstimationPolicy,entries:config.capacityEstimationPolicy.entries.filter((_,i)=>i!==index)}});})}</div>)}{addBtn(()=>{if(config.capacityEstimationPolicy.mode==='MATERIAL_TRUCK_MATRIX')setConfig({...config,capacityEstimationPolicy:{...config.capacityEstimationPolicy,entries:[...config.capacityEstimationPolicy.entries,{truckType:'DUMPER',materialId:'',tonnes:0}]}});})}</fieldset>}
 <div className="grid gap-4 sm:grid-cols-2">{select('shift_question',config.shiftConfiguration.mode,['NONE','DAY_NIGHT','CUSTOM'],v=>setConfig({...config,shiftConfiguration:v==='NONE'?{mode:v}:{mode:v as 'DAY_NIGHT'|'CUSTOM',shifts:[]}}))}</div>
 {config.shiftConfiguration.mode!=='NONE'&&<fieldset className="m-0 flex flex-col gap-3 border-0 p-0"><legend className="mb-2 text-sm font-bold text-stone-100">{t('op.shift_windows')}</legend>{(config.shiftConfiguration.shifts||[]).map((shift,i)=><div key={i} className={rowCard}>{(['nameAr','nameEn','startMinute','endMinute','id'] as const).map(k=><label key={k} className="flex flex-col gap-1.5">{labelText(`op.${k}`)}<input className={fieldClass} disabled={off} dir={k==='nameEn'||k==='id'?'ltr':undefined} type={k.endsWith('Minute')?'time':'text'} value={k.endsWith('Minute')?toTime(Number(shift[k])):String(shift[k])} onChange={e=>setShift(i,k,k.endsWith('Minute')?fromTime(e.target.value):e.target.value)}/></label>)}{removeBtn(()=>setConfig({...config,shiftConfiguration:{...config.shiftConfiguration,shifts:config.shiftConfiguration.shifts!.filter((_,index)=>index!==i)}}))}</div>)}{addBtn(()=>setConfig({...config,shiftConfiguration:{...config.shiftConfiguration,shifts:[...(config.shiftConfiguration.shifts||[]),{id:'',nameAr:'',nameEn:'',startMinute:0,endMinute:0}]}}))}</fieldset>}
 <details className="rounded-2xl border border-stone-800 bg-stone-900/60"><summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-bold text-stone-100">{t('op.checkpoints')}</summary><div className="grid gap-1 px-3 pb-3 sm:grid-cols-2">{(['loadingStartedAt','loadingCompletedAt','departedAt','arrivedAt','unloadingStartedAt','unloadingCompletedAt'] as OperationalCheckpoint[]).map(k=><label key={k} className="flex min-h-11 items-center gap-3 text-sm text-stone-200"><input className="h-5 w-5 accent-amber-500" disabled={off} type="checkbox" checked={config.requiredCheckpoints?.includes(k)||false} onChange={e=>setConfig({...config,requiredCheckpoints:e.target.checked?[...(config.requiredCheckpoints||[]),k]:(config.requiredCheckpoints||[]).filter(v=>v!==k)})}/>{t(`op.${k}`)}</label>)}</div></details>
 {!project.operationalConfiguration&&project.settings?.googleSpreadsheetId&&<label className="flex min-h-11 items-center gap-3 text-sm text-stone-200"><input className="h-5 w-5 accent-amber-500" disabled={off} type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/>{t('op.adopt_dual')}</label>}
 
 {assessment&&(
   <div className="bg-stone-900 border border-amber-600/40 rounded-xl p-4 space-y-3" role="region" aria-label={t('op.review_title')}>
     <h4 className="font-bold text-amber-400">{t('op.review_title')}</h4>
     <p className="text-sm text-stone-300">{t('op.review_help')}</p>
     <div className="flex flex-wrap items-center gap-3 text-sm bg-stone-950 p-3 rounded border border-stone-800">
       <span>{t('op.current_profile')}: <strong>{assessment.currentProfile?t(`op.profile.${assessment.currentProfile}`):t('op.NONE')}</strong></span>
       <span>→</span>
       <span>{t('op.proposed_profile')}: <strong>{t(`op.profile.${assessment.proposedProfile}`)}</strong></span>
     </div>
     {assessment.changedDomains.length>0&&(
       <div className="space-y-1">
         <span className="text-xs text-stone-400 font-medium">{t('op.checkpoints')}:</span>
         <div className="flex flex-wrap gap-1">
           {assessment.changedDomains.map(d=><span key={d} className="bg-stone-800 text-stone-200 text-xs px-2 py-0.5 rounded">{t(`op.domain.${d}`)}</span>)}
         </div>
       </div>
     )}
     {assessment.hasTrips&&<div className="text-sm bg-sky-950/40 border border-sky-800/60 p-3 rounded-xl text-sky-200">{t('op.historical_snapshot_safe')}</div>}
     {assessment.workspaceState==='CONNECTED'&&<div className="text-sm bg-emerald-950/40 border border-emerald-800/60 p-3 rounded text-emerald-200">{assessment.workspaceImpact==='IN_PLACE_MAINTENANCE_REQUIRED'?t('op.workspace_preserved_maintenance_needed'):t('op.workspace_refresh_needed')}</div>}
     <div className="flex items-center gap-3 pt-2">
       <button type="button" disabled={!canEdit||busy} className="h-11 rounded-xl bg-amber-500 px-4 font-extrabold text-stone-950 hover:bg-amber-400 disabled:opacity-40" onClick={applyReviewed}>{t('op.apply_reviewed')}</button>
       <button type="button" disabled={busy} className="h-11 rounded-xl border border-stone-700 px-4 font-bold text-stone-200 hover:bg-stone-800" onClick={()=>setAssessment(null)}>{t('op.cancel_review')}</button>
     </div>
   </div>
 )}

 {!assessment&&<button type="button" disabled={!canEdit||busy} className="h-12 w-full rounded-xl bg-amber-500 px-5 text-base font-extrabold text-stone-950 hover:bg-amber-400 disabled:opacity-40 sm:w-auto" onClick={save}>{t('op.save')}</button>}
 {errorNotice&&<p role="alert" className="m-0 text-sm font-medium text-rose-300">{t(errorNotice)}</p>}
 {notice&&<p role="status" className="m-0 text-sm font-medium text-emerald-300">{t(notice)}</p>}
 </section>;
}

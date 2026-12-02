import { filterProjectScope } from '../../utils/projectScope';
import { tripNames } from '../../ui/tripNames';
import { statusLabel } from '../../ui/statusLabels';
import { formatTime } from '../../ui/format';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ShieldAlert, 
  Activity, 
  AlertOctagon, 
  FileSpreadsheet, 
  Users, 
  CheckCircle2, 
  AlertTriangle,
  RefreshCw,
  Navigation,
  Clock,
  Scale
} from 'lucide-react';
import { AuthUserContext } from '../../types/common';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useI18n } from '../../i18n';
import { ExcelCsvImportSection } from '../importCenter/ExcelCsvImportSection';
import { GoogleSheetsImportSection } from '../importCenter/GoogleSheetsImportSection';
import { indexedDBService } from '../../services/offline/indexedDB.service';
import { tripRepository } from '../../repositories/trip.repository';
import {exceptionRepository} from '../../repositories/exception.repository';
import {sendExceptionDecision} from '../../services/exceptionCommandClient.service';
import type {TripExceptionEntity} from '../../types/entities';

const isToday = (value: unknown): boolean => {
  const v: any = value;
  const date = v?.toDate ? v.toDate() : typeof v?.seconds === 'number' ? new Date(v.seconds * 1000) : v ? new Date(v) : null;
  if (!date || Number.isNaN(date.getTime())) return false;
  const now = new Date();
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
};

export interface FieldSupervisionViewProps {
  authContext: AuthUserContext;
  onNotification?: (notif: { type: 'SUCCESS' | 'ERROR' | 'SECURITY'; message: string }) => void;
  selectedProjectId?: string;
}

export const FieldSupervisionView: React.FC<FieldSupervisionViewProps> = ({ 
  authContext, 
  onNotification,
  selectedProjectId
}) => {
  const { isOnline, isSimulatedOffline } = useOnlineStatus();
  const { t, locale } = useI18n();
  const [activeTab, setActiveTab] = useState<'LIVE' | 'EXCEPTIONS' | 'IMPORTS' | 'UNRESOLVED'>('LIVE');
  const [importSource, setImportSource] = useState<'EXCEL_CSV' | 'GOOGLE_SHEETS'>('EXCEL_CSV');

  // Safe project-scope fail-closed derivation
  const targetProjectId = useMemo(() => {
    // 1. Explicit selectedProjectId wins if operator is authorized for it
    if (selectedProjectId && selectedProjectId !== 'ALL') {
      const isGlobalScope = authContext.role === 'SUPER_ADMIN';
      const isAuthorized = isGlobalScope || authContext.assignedProjectIds?.includes(selectedProjectId);
      if (isAuthorized) {
        return selectedProjectId;
      } else {
        // Explicitly selected but unauthorized -> fail closed
        return undefined;
      }
    }

    // 2. Otherwise collect assigned project IDs, excluding ALL and empty
    const validAssignedProjects = (authContext.assignedProjectIds || []).filter(
      (pid) => pid && pid !== '' && pid !== 'ALL'
    );

    // 3. Exactly one assigned project may be safely inferred
    if (validAssignedProjects.length === 1) {
      return validAssignedProjects[0];
    }

    // 4. Zero or more than one assigned project -> unresolved (fail closed)
    return undefined;
  }, [selectedProjectId, authContext.assignedProjectIds, authContext.role]);
  const [storedTrips, setTrips] = useState<any[]>([]);

  useEffect(() => {
    let isMounted = true;
    const unsubs: (() => void)[] = [];

    const loadCanonicalTrips = async () => {
      try {
        if (!isOnline || isSimulatedOffline || !targetProjectId) {
          // Fallback to IndexedDB if offline or no project
          const allTrips: any[] = await indexedDBService.getAll('trips').catch(() => []);
          const filteredTrips = targetProjectId
            ? allTrips.filter(t => t.projectId === targetProjectId)
            : authContext.role === 'SUPER_ADMIN' ? filterProjectScope(allTrips, authContext) : [];
          if (isMounted) setTrips(filteredTrips);
          return;
        }

        // Realtime bounded to targetProjectId
        // Two bounded listeners instead of every trip in the project:
        // active trips + trips completed since the start of today (for "completed today").
        const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
        let activeRows: any[] = [], completedRows: any[] = [];
        const publish = (changed: any[]) => {
          if (!isMounted) return;
          setTrips([...activeRows, ...completedRows]);
          // Background cache hydration
          void indexedDBService.putMany('trips', changed,authContext.userId).catch(() => {});
        };
        unsubs.push(tripRepository.subscribeActiveByProject(targetProjectId, (data) => { activeRows = data; publish(data); }));
        unsubs.push(tripRepository.subscribeRecentCompletedByProject(targetProjectId, (data) => { completedRows = data; publish(data); }, undefined, 200, startOfToday.toISOString()));

      } catch (err) {
        console.warn('FieldSupervisionView: Error setting up realtime trips:', err);
      }
    };

    loadCanonicalTrips();
    return () => {
      isMounted = false;
      unsubs.forEach(u => u());
    };
  }, [targetProjectId, isOnline, isSimulatedOffline, authContext]);

  const trips = filterProjectScope(storedTrips, authContext);

  const exceptionScope=JSON.stringify([authContext.userId,targetProjectId,authContext.role,authContext.assignedProjectIds]);
  const currentScope=useRef(exceptionScope);currentScope.current=exceptionScope;
  const [exceptionSnapshot,setExceptionSnapshot]=useState<{scope:string;rows:TripExceptionEntity[];error:boolean;loading:boolean}>({scope:'',rows:[],error:false,loading:true});
  const [decisionNotes,setDecisionNotes]=useState<Record<string,string>>({});
  const [decisionBusy,setDecisionBusy]=useState<string|null>(null);
  const decisionOperations=useRef(new Map<string,string>());
  useEffect(()=>{
    let active=true;
    setDecisionNotes({});setDecisionBusy(null);decisionOperations.current.clear();
    setExceptionSnapshot({scope:exceptionScope,rows:[],error:false,loading:true});
    if(!targetProjectId||!isOnline||isSimulatedOffline||!['SUPERVISOR','SITE_SUPERVISOR','PROJECT_ADMIN','SUPER_ADMIN'].includes(authContext.role)){
      setExceptionSnapshot({scope:exceptionScope,rows:[],error:true,loading:false});return;
    }
    const unsubscribe=exceptionRepository.subscribeOpenByProject(targetProjectId,rows=>{
      if(active)setExceptionSnapshot({scope:exceptionScope,rows:rows.filter(e=>e.projectId===targetProjectId),error:false,loading:false});
    },()=>{if(active)setExceptionSnapshot({scope:exceptionScope,rows:[],error:true,loading:false});});
    return ()=>{active=false;unsubscribe();};
  },[exceptionScope,targetProjectId,isOnline,isSimulatedOffline]);
  const exceptionReady=exceptionSnapshot.scope===exceptionScope&&!exceptionSnapshot.loading&&!exceptionSnapshot.error;
  const exceptions=exceptionReady?exceptionSnapshot.rows.filter(e=>e.status==='OPEN'||e.status==='UNDER_REVIEW'):[];

  const loadingQueueCount = useMemo(() => trips.filter(t => t.status === 'LOADED').length, [trips]);
  const inTransitCount = useMemo(() => trips.filter(t => t.status === 'LOADED' || t.status === 'IN_TRANSIT').length, [trips]);
  const unloadingQueueCount = useMemo(() => trips.filter(t => t.status === 'UNLOADING' || t.status === 'ARRIVED' || t.status === 'AT_DESTINATION').length, [trips]);
  const completedTodayCount = useMemo(() => trips.filter(t => t.status === 'COMPLETED' && isToday(t.updatedAt)).length, [trips]);

  // Role Guard
  const allowedRoles = ['SUPERVISOR', 'SITE_SUPERVISOR', 'PROJECT_ADMIN', 'SUPER_ADMIN'];
  if (!allowedRoles.includes(authContext.role)) {
    return (
      <div className="bg-rose-500/10 border border-rose-500/30 p-6 rounded-2xl flex flex-col items-center justify-center text-center">
        <ShieldAlert className="w-12 h-12 text-rose-500 mb-4" />
        <h2 className="text-xl font-bold text-rose-300 mb-2">{t("driver.unauthorized_title")}</h2>
        <p className="text-sm text-rose-400 mb-4">
          {t("operations.this_interface_is_for_field_supervision_only_your_current")}{t(`navigation.roles.${String(authContext.role).toLowerCase()}`)}{t("operations.does_not_permit_access")}</p>
      </div>
    );
  }

  const handleDecision = async (exception:TripExceptionEntity, action:'RESOLVE'|'REJECT') => {
    if(decisionBusy||authContext.role!=='PROJECT_ADMIN'||!exception.tripId||exception.projectId!==targetProjectId)return;
    const key=JSON.stringify([exceptionScope,exception.tripId,exception.exceptionId,action,decisionNotes[JSON.stringify([exception.tripId,exception.exceptionId])]?.trim()]);
    const notes=decisionNotes[JSON.stringify([exception.tripId,exception.exceptionId])]?.trim();if(!notes)return;
    let operationId=decisionOperations.current.get(key);if(!operationId){operationId=crypto.randomUUID();decisionOperations.current.set(key,operationId);}
    const scope=exceptionScope;setDecisionBusy(exception.exceptionId);
    try{
      await sendExceptionDecision(exception.projectId,exception.tripId,exception.exceptionId,action,notes,operationId);
      if(currentScope.current===scope)onNotification?.({type:'SUCCESS',message:t('operations.exception.decision_confirmed')});
    }catch{if(currentScope.current===scope)onNotification?.({type:'ERROR',message:t('operations.exception.decision_unconfirmed')});}
    finally{if(currentScope.current===scope)setDecisionBusy(null);}
  };

  return (
    <div className="space-y-6">
      {/* Supervision Header & Tabs */}
      <div className="bg-stone-900 rounded-2xl p-5 border border-stone-800 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center border border-amber-500/30">
              <ShieldAlert className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-stone-50">{t("field_supervision.title")}</h2>
              <p className="text-xs text-stone-400">{t("field_supervision.subtitle")}</p>
            </div>
          </div>
          
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-1 sm:gap-2 bg-stone-800 p-1 rounded-xl w-full md:w-auto">
            <button 
              onClick={() => setActiveTab('LIVE')}
              className={`min-h-11 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center justify-center gap-1.5 text-center ${activeTab === 'LIVE' ? 'bg-stone-900 shadow-sm text-amber-300' : 'text-stone-300 hover:bg-stone-700'}`}
            >
              <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
              {t("field_supervision.tab_live")}</button>
            <button 
              onClick={() => setActiveTab('EXCEPTIONS')}
              className={`min-h-11 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center justify-center gap-1.5 text-center ${activeTab === 'EXCEPTIONS' ? 'bg-stone-900 shadow-sm text-rose-300' : 'text-stone-300 hover:bg-stone-700'}`}
            >
              <AlertOctagon className="w-4 h-4 shrink-0" aria-hidden="true" />
              {t("field_supervision.tab_exceptions")}{exceptions.length > 0 && ` (${exceptions.length})`}
            </button>
            <button 
              onClick={() => setActiveTab('UNRESOLVED')}
              className={`min-h-11 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center justify-center gap-1.5 text-center ${activeTab === 'UNRESOLVED' ? 'bg-stone-900 shadow-sm text-amber-300' : 'text-stone-300 hover:bg-stone-700'}`}
            >
              <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
              {t("field_supervision.tab_unresolved")}</button>
            <button 
              onClick={() => setActiveTab('IMPORTS')}
              className={`min-h-11 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center justify-center gap-1.5 text-center ${activeTab === 'IMPORTS' ? 'bg-stone-900 shadow-sm text-emerald-300' : 'text-stone-300 hover:bg-stone-700'}`}
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
              {t("field_supervision.tab_imports")}</button>
          </div>
        </div>

        {/* Offline indicator */}
        {(!isOnline || isSimulatedOffline) && (
          <div className="bg-amber-500/10 text-amber-300 p-3 rounded-xl text-xs font-bold flex items-center justify-between border border-amber-500/30 mb-4">
            <div className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>{t("field_supervision.pending_offline_sync")}</span>
            </div>
            <span>{t("field_supervision.status_offline")}</span>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {activeTab === 'LIVE' && (
        <div className="space-y-6">
          {/* Quick Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-stone-900 p-4 rounded-xl border border-stone-800 shadow-sm">
              <div className="text-xs text-stone-400 mb-1">{t("field_supervision.queue_loading")}</div>
              <div className="text-2xl font-black text-stone-50">{loadingQueueCount}</div>
            </div>
            <div className="bg-stone-900 p-4 rounded-xl border border-stone-800 shadow-sm">
              <div className="text-xs text-stone-400 mb-1">{t("field_supervision.queue_in_transit")}</div>
              <div className="text-2xl font-black text-amber-400">{inTransitCount}</div>
            </div>
            <div className="bg-stone-900 p-4 rounded-xl border border-stone-800 shadow-sm">
              <div className="text-xs text-stone-400 mb-1">{t("field_supervision.queue_unloading")}</div>
              <div className="text-2xl font-black text-amber-400">{unloadingQueueCount}</div>
            </div>
            <div className="bg-stone-900 p-4 rounded-xl border border-stone-800 shadow-sm">
              <div className="text-xs text-stone-400 mb-1">{t("field_supervision.queue_completed_today")}</div>
              <div className="text-2xl font-black text-emerald-400">{completedTodayCount}</div>
            </div>
          </div>

          {/* Trip Monitoring */}
          <div className="bg-stone-900 rounded-xl border border-stone-800 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-stone-800 bg-stone-950/60 flex items-center justify-between">
              <h3 className="text-sm font-bold text-stone-50 flex items-center gap-2">
                <Navigation className="w-4 h-4 text-amber-400" />
                {t("field_supervision.trip_monitoring_title")}</h3>
              <span className="text-xs text-stone-400 font-mono font-bold">
                {t("operations.total")}{trips.length} {t("dashboard.labels.trip")}</span>
            </div>
            {/* Phones: one compact row per trip (growable list rule). */}
            <ul className="md:hidden divide-y divide-stone-800" aria-label={t("field_supervision.trip_monitoring_title")}>
              {trips.length === 0 ? (
                <li className="p-8 text-center text-stone-500">
                  <Navigation className="w-8 h-8 mx-auto mb-2 text-stone-300" />
                  <p className="font-bold text-sm text-stone-300">{t("field_supervision.no_active_trips")}</p>
                  <p className="text-xs text-stone-500 mt-1">{t("field_supervision.no_active_trips_desc")}</p>
                </li>
              ) : trips.map(trip => {
                const names = tripNames(trip);
                const dest = trip.destNetWeight || trip.weights?.destinationNetKg;
                return (
                  <li key={trip.tripId} className="p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-stone-50">{trip.tripSerial || trip.ticketId || '-'}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        trip.status === 'COMPLETED' ? 'bg-emerald-500/15 text-emerald-300' :
                        trip.status === 'IN_TRANSIT' || trip.status === 'LOADED' ? 'bg-sky-500/15 text-sky-300' :
                        trip.status === 'EXCEPTION' ? 'bg-rose-500/15 text-rose-300' :
                        'bg-stone-800 text-stone-100'
                      }`}>{statusLabel('trip', trip.status, locale).text}</span>
                    </div>
                    <div className="text-stone-300 truncate">{names.carrier} · {names.truck} · {names.material}</div>
                    <div className="flex items-center justify-between gap-2 text-stone-400">
                      <span>{(trip.netWeight || trip.weights?.originNetKg || 0).toLocaleString()} {t("shared.units.kg")}{dest ? ` / ${dest.toLocaleString()} ${t("shared.units.kg")}` : ''}</span>
                      <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" aria-hidden="true" />{formatTime(trip.createdAt)}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-stone-950/60 text-stone-400 border-b border-stone-800">
                  <tr>
                    <th className="p-3 font-bold">{t("field_supervision.col_trip_ticket")}</th>
                    <th className="p-3 font-bold">{t("field_supervision.col_carrier_truck")}</th>
                    <th className="p-3 font-bold">{t("legacyMigration.labels.material_2")}</th>
                    <th className="p-3 font-bold">{t("field_operations.origin_net_label")}</th>
                    <th className="p-3 font-bold">{t("field_supervision.col_dest_weight")}</th>
                    <th className="p-3 font-bold">{t("field_supervision.col_status")}</th>
                    <th className="p-3 font-bold">{t("field_supervision.col_time")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-800">
                  {trips.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-stone-500">
                        <Navigation className="w-8 h-8 mx-auto mb-2 text-stone-300" />
                        <p className="font-bold text-sm text-stone-300">{t("field_supervision.no_active_trips")}</p>
                        <p className="text-xs text-stone-500 mt-1">{t("field_supervision.no_active_trips_desc")}</p>
                      </td>
                    </tr>
                  ) : (
                    trips.map(trip => (
                      <tr key={trip.tripId} className="hover:bg-stone-800 transition-colors">
                        <td className="p-3">
                          <div className="font-bold text-stone-50 font-mono">{trip.tripSerial || trip.tripId}</div>
                          <div className="text-[10px] text-stone-400 font-mono">{trip.ticketId || '-'}</div>
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-stone-50">{tripNames(trip).carrier}</div>
                          <div className="text-[10px] text-stone-400 font-mono">{tripNames(trip).truck}</div>
                        </td>
                        <td className="p-3 text-stone-200">{tripNames(trip).material}</td>
                        <td className="p-3 font-mono">{(trip.netWeight || trip.weights?.originNetKg || 0).toLocaleString()} {t("shared.units.kg")}</td>
                        <td className="p-3 font-mono">{trip.destNetWeight || trip.weights?.destinationNetKg ? t("operations.value_kg", { p0: (trip.destNetWeight || trip.weights?.destinationNetKg).toLocaleString() }) : '-'}</td>
                        <td className="p-3">
                          <span className={`px-2 py-1 rounded text-[10px] font-bold ${
                            trip.status === 'COMPLETED' ? 'bg-emerald-500/15 text-emerald-300' :
                            trip.status === 'IN_TRANSIT' || trip.status === 'LOADED' ? 'bg-sky-500/15 text-sky-300' :
                            trip.status === 'EXCEPTION' ? 'bg-rose-500/15 text-rose-300' :
                            'bg-stone-800 text-stone-100'
                          }`}>
                            {statusLabel('trip', trip.status, locale).text}
                          </span>
                        </td>
                        <td className="p-3 flex items-center gap-1 text-stone-400 font-mono">
                          <Clock className="w-3 h-3" />
                          {formatTime(trip.createdAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'EXCEPTIONS' && (
        <div className="space-y-4">
          {!exceptionReady?<p role="alert">{t(exceptionSnapshot.loading&&exceptionSnapshot.scope===exceptionScope?'shared.status.loading':'operations.exception.read_unavailable')}</p>:exceptions.length === 0 ? (
            <div className="bg-stone-900 p-8 rounded-xl border border-stone-800 shadow-sm text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
              <h3 className="font-bold text-stone-50 text-sm mb-1">{t("field_supervision.no_exceptions")}</h3>
              <p className="text-xs text-stone-400">{t("field_supervision.no_exceptions_desc")}</p>
            </div>
          ) : (
            exceptions.map(exc => (
              <div key={JSON.stringify([exc.projectId,exc.tripId,exc.exceptionId])} className="bg-stone-900 p-5 rounded-xl border border-stone-800 shadow-sm flex flex-col md:flex-row gap-6">
                <div className="flex-1">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-rose-500" />
                      <h3 className="font-bold text-stone-50">{statusLabel('exceptionType', exc.type, locale).text}</h3>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-1 rounded ${
                      ['BLOCKING','CRITICAL','HIGH'].includes(exc.severity) ? 'bg-rose-500/15 text-rose-300' : 'bg-amber-500/15 text-amber-300'
                    }`}>
                      {statusLabel('severity', exc.severity, locale).text}
                    </span>
                  </div>
                  <p className="text-xs text-stone-300 mb-4">{exc.description}</p>
                  
                  {/* OPERATIONAL DECISION PANEL */}
                  <div className="bg-stone-950/60 p-4 rounded-xl border border-stone-800">
                    <h4 className="text-xs font-bold text-stone-50 mb-3">{t("field_supervision.decision_panel_title")}</h4>
                    <textarea aria-label={t('operations.exception.review_note')} value={decisionNotes[JSON.stringify([exc.tripId,exc.exceptionId])]||''} maxLength={2000} disabled={Boolean(decisionBusy)||authContext.role!=='PROJECT_ADMIN'} onChange={e=>setDecisionNotes(old=>({...old,[JSON.stringify([exc.tripId,exc.exceptionId])]:e.target.value}))}/>
                    <div className="flex gap-2">
                      <button 
                        disabled={Boolean(decisionBusy)||authContext.role!=='PROJECT_ADMIN'||!decisionNotes[JSON.stringify([exc.tripId,exc.exceptionId])]?.trim()}
                        onClick={() => void handleDecision(exc, 'RESOLVE')}
                        className="bg-amber-500 hover:bg-amber-400 text-white text-xs font-bold py-2 px-4 rounded-lg transition-colors"
                      >
                        {t("field_supervision.approve_exception_btn")}</button>
                      <button 
                        disabled={Boolean(decisionBusy)||authContext.role!=='PROJECT_ADMIN'||!decisionNotes[JSON.stringify([exc.tripId,exc.exceptionId])]?.trim()}
                        onClick={() => void handleDecision(exc, 'REJECT')}
                        className="bg-stone-900 border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 text-xs font-bold py-2 px-4 rounded-lg transition-colors"
                      >
                        {t("field_supervision.reject_exception_btn")}</button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'UNRESOLVED' && (
        <div className="space-y-4">
          <div className="bg-stone-900 p-8 rounded-xl border border-stone-800 shadow-sm text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
            <h3 className="font-bold text-stone-50 text-sm mb-1">{t("field_supervision.no_unresolved")}</h3>
            <p className="text-xs text-stone-400">{t("field_supervision.no_unresolved_desc")}</p>
          </div>
        </div>
      )}

      {activeTab === 'IMPORTS' && (
        <div className="space-y-6">
          {!targetProjectId ? (
            /* Unresolved project UX - Fail Closed */
            <div className="bg-amber-500/10 border border-amber-500/30 p-8 rounded-2xl flex flex-col items-center justify-center text-center space-y-3">
              <ShieldAlert className="w-10 h-10 text-amber-500" />
              <h3 className="text-sm font-bold text-amber-300">{t("field_supervision.project_required_title")}</h3>
              <p className="text-xs text-amber-400 max-w-md">
                {t("field_supervision.project_required_desc")}</p>
            </div>
          ) : (
            <>
              {/* Smart Ingestion Source Header & Selection Control */}
              <div className="bg-stone-900 rounded-2xl p-5 border border-stone-800 shadow-xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-bold text-stone-50 flex items-center gap-2">
                      <Scale className="w-5 h-5 text-emerald-400" />
                      <span>{t("operations.smart_operational_import_center")}</span>
                    </h3>
                    <p className="text-xs text-stone-400 mt-1">
                      {t("operations.import_and_analyze_weighbridge_tickets_match_entities_and_verify")}</p>
                  </div>

                  {/* Source Choice Selector Button Group */}
                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-1 sm:gap-2 bg-stone-800 p-1 rounded-xl w-full sm:w-auto sm:self-start md:self-auto">
                    <button
                      type="button"
                      onClick={() => setImportSource('EXCEL_CSV')}
                      className={`min-h-11 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                        importSource === 'EXCEL_CSV'
                          ? 'bg-stone-900 shadow-xs text-amber-300'
                          : 'text-stone-300 hover:bg-stone-700'
                      }`}
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>{t("operations.excel_csv_files")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportSource('GOOGLE_SHEETS')}
                      className={`min-h-11 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                        importSource === 'GOOGLE_SHEETS'
                          ? 'bg-stone-900 shadow-xs text-emerald-300'
                          : 'text-stone-300 hover:bg-stone-700'
                      }`}
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>{t("operations.google_sheets_spreadsheets")}</span>
                    </button>
                  </div>
                </div>

                {/* Project Context Isolation Scope Metadata Ribbon */}
                <div className="mt-4 pt-3 border-t border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-400">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-stone-500">{t("operations.active_project_scope")}</span>
                    <span className="bg-stone-950/60 px-2 py-0.5 rounded-md border border-stone-800 text-stone-200">
                      {targetProjectId}
                    </span>
                  </div>
                  <div className="text-stone-500">
                    {t("operations.role")} {t(`navigation.roles.${String(authContext.role).toLowerCase()}`)}
                  </div>
                </div>
              </div>

              {/* Conditional rendering of selected child import section */}
              <div className="bg-stone-900 rounded-2xl border border-stone-800 shadow-xs overflow-hidden p-4">
                {importSource === 'EXCEL_CSV' ? (
                  <ExcelCsvImportSection key={`excel:${targetProjectId}:${authContext.userId}:${authContext.role}:${authContext.assignedProjectIds?.join(',')}`}
                    currentProjectId={targetProjectId}
                    authContext={authContext}
                  />
                ) : (
                  <GoogleSheetsImportSection key={`sheets:${targetProjectId}:${authContext.userId}:${authContext.role}:${authContext.assignedProjectIds?.join(',')}`}
                    projectId={targetProjectId}
                    authContext={authContext}
                  />
                )}
              </div>
            </>
          )}
        </div>
      )}

    </div>
  );
};

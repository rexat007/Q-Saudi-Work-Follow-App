import {auth} from '../../firebase/config';
import { shortId } from '../../ui/tripNames';
import {dashboardSourceIds,dashboardSourceNames,dashboardStateLabels,emptyDashboardSources,completedDashboardSource,failedDashboardSource,dashboardWidgetState,hasDashboardDataAccess,type DashboardSources,type DashboardSourceId} from './dashboardPresentation';
import {ProjectOperationalReadiness} from '../wizard/ProjectOperationalReadiness';
import { filterProjectScope } from '../../utils/projectScope';
import { presentAnalyticsText } from '../../i18n/analyticsPresentation';
import React, { useState, useMemo, useEffect, useRef, useCallback, useLayoutEffect } from 'react';
import { 
  LayoutDashboard, 
  ShieldCheck, 
  ShieldAlert, 
  Filter, 
  RotateCcw, 
  Building2, 
  Calendar, 
  Truck, 
  Layers, 
  Calculator, 
  CheckCircle2, 
  Clock, 
  RotateCw, 
  AlertTriangle, 
  Banknote, 
  Scale, 
  Activity, 
  Search, 
  X, 
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  UserCheck,
  TrendingUp,
  Radio
} from 'lucide-react';
import { 
  DashboardFilterParams, 
  UserSecurityProfile 
} from '../../types/dashboard';
import { 
  dashboardService
} from '../../services/dashboard.service';
import { WidgetFilterBar } from './WidgetFilterBar';
import { AuthUserContext } from '../../types/common';
import { useI18n } from '../../i18n';
import { offlineCacheService } from '../../services/offline/offlineCache.service';
import { projectProvisioningService } from '../../services/projectProvisioning.service';
import { projectFleetReadModelService } from '../../services/projectFleetReadModel.service';
import { projectRepository } from '../../repositories/project.repository';
import { indexedDBService } from '../../services/offline/indexedDB.service';
import { TripRecord } from '../../types/tripEngine';
import { ProjectEntity, CarrierEntity, MaterialEntity, TruckEntity, DriverEntity } from '../../types/entities';

export interface OperationsDashboardViewProps {
  authContext?: AuthUserContext;
  profileAvailable?: boolean;
  authorityKey?: string;
}

export const OperationsDashboardView: React.FC<OperationsDashboardViewProps> = ({authContext,profileAvailable=true,authorityKey=''}) => {
  const {t:translate,isRTL}=useI18n();
  const key=JSON.stringify([authContext?.userId,authContext?.role,[...(authContext?.assignedProjectIds||[])].sort(),profileAvailable,authorityKey]);
  const owner=useRef({key,generation:0});
  if(owner.current.key!==key)owner.current={key,generation:owner.current.generation+1};
  const captured=owner.current;
  const contextCurrent=useCallback(()=>owner.current===captured,[captured]);
  if(!authContext){
    return (
      <div data-ui7-access="unavailable" className="border border-stone-800 bg-stone-950 rounded-2xl p-12 text-center max-w-xl mx-auto space-y-6 shadow-xl my-12" dir={isRTL ? 'rtl' : 'ltr'}>
        <div className="w-16 h-16 bg-stone-900 border border-stone-800 text-stone-400 rounded-full flex items-center justify-center mx-auto">
          <ShieldAlert className="w-8 h-8 text-rose-500" />
        </div>
        <div className="space-y-2">
          <h3 className="text-lg font-bold text-white uppercase tracking-wider">{translate("dashboard.login_required_title")}</h3>
          <p className="text-xs text-stone-500 max-w-xs mx-auto leading-relaxed">
            {translate("dashboard.login_required_desc")}</p>
        </div>
      </div>
    );
  }
  if(!profileAvailable||auth.currentUser?.uid!==authContext.userId||!hasDashboardDataAccess(authContext.role,authContext.assignedProjectIds))return <section data-ui7-access="unavailable" dir={isRTL?'rtl':'ltr'} role="status" className="rounded-xl border p-5">{translate('ui7.access_unavailable')}</section>;
  return <DashboardWorkspace key={captured.generation} authContext={authContext} contextCurrent={contextCurrent}/>;
};
const DashboardWorkspace:React.FC<{authContext:AuthUserContext;contextCurrent:()=>boolean}>=({authContext,contextCurrent})=>{
  const {t:translate,isRTL,locale}=useI18n();
  // 1. Canonical User Security Profile & Project Authorization derived from real session
  const activeProfile: UserSecurityProfile = useMemo(() => {
    const isSuperAdmin = authContext.role === 'SUPER_ADMIN';
    const isProjectAdmin = authContext.role === 'PROJECT_ADMIN';
    const isSiteSupervisor = authContext.role === 'SITE_SUPERVISOR';
    const isAuditor = (authContext.role as string) === 'FINANCE_AUDITOR' || (authContext.role as string) === 'AUDITOR';

    let role: UserSecurityProfile['role'] = 'AUDITOR';
    let isSupportedRole = false;
    if (isSuperAdmin) {
      role = 'SUPER_ADMIN';
      isSupportedRole = true;
    } else if (isProjectAdmin) {
      role = 'PROJECT_ADMIN';
      isSupportedRole = true;
    } else if (isSiteSupervisor) {
      role = 'SITE_SUPERVISOR';
      isSupportedRole = true;
    } else if (isAuditor) {
      role = 'AUDITOR';
      isSupportedRole = true;
    }

    // When role is not an operational dashboard role (e.g. unprivileged/unknown), or when project-scoped,
    // strictly constrain to assignedProjectIds without defaulting to ALL or PROJECT_ADMIN
    const authorizedProjects = isSuperAdmin
      ? ['ALL']
      : (isSupportedRole && authContext.assignedProjectIds && authContext.assignedProjectIds.length > 0
          ? authContext.assignedProjectIds
          : []);

    return {
      userId: authContext.userId,
      userNameAr: authContext.displayName || 'مستخدم النظام',
      roleTitleAr: authContext.displayName || authContext.role,
      role,
      authorizedProjectIds: authorizedProjects,
      isRestricted: !isSuperAdmin,
    };
  }, [authContext]);
  
  const [sources,setSources]=useState<DashboardSources>(emptyDashboardSources);
  const canonicalProjects=sources.PROJECTS.data as ProjectEntity[],canonicalCarriers=sources.CARRIERS.data as CarrierEntity[],canonicalMaterials=sources.MATERIALS.data as MaterialEntity[],canonicalTrucks=sources.TRUCKS.data as TruckEntity[],canonicalDrivers=sources.DRIVERS.data as DriverEntity[],canonicalTrips=sources.TRIPS.data as TripRecord[];
  const assignedProjectScopeKey=JSON.stringify([...new Set(authContext.assignedProjectIds||[])].sort());
  const lifetime=useRef({retired:false}),sequence=useRef(0);
  useLayoutEffect(()=>{const lease={retired:false};lifetime.current=lease;return()=>{lease.retired=true;};},[]);
  const loadCanonicalData=useCallback(async()=>{
    const lease=lifetime.current,request=++sequence.current;
    const current=()=>!lease.retired&&lifetime.current===lease&&contextCurrent()&&auth.currentUser?.uid===authContext.userId&&sequence.current===request;
    if(!current())return;
    setSources(old=>current()?Object.fromEntries(dashboardSourceIds.map(id=>[id,{...old[id],state:'LOADING',availability:'LOADING'}])) as DashboardSources:old);
    const publish=(id:DashboardSourceId,value:DashboardSources[DashboardSourceId]|((old:DashboardSources[DashboardSourceId])=>DashboardSources[DashboardSourceId]))=>{if(current())setSources(old=>current()?{...old,[id]:typeof value==='function'?value(old[id]):value}:old);};
    const fail=(id:DashboardSourceId,reason?:DashboardSources[DashboardSourceId]['reason'])=>publish(id,old=>failedDashboardSource(old,reason));
    const scoped=(rows:any[])=>filterProjectScope(rows,authContext);
    const readTrips=async()=>{try{const rows=await indexedDBService.getAll<TripRecord>('trips');if(current())publish('TRIPS',completedDashboardSource(scoped(rows),'LOCAL_CACHE'));}catch{fail('TRIPS');}};
    let projectReadCompleted=false;
    const readProjects=async()=>{
      let projects:ProjectEntity[]=[],canonicalFailed=false,local=false;
      try{projects=await projectRepository.listAll(JSON.parse(assignedProjectScopeKey),authContext.role==='SUPER_ADMIN');}catch{canonicalFailed=true;}
      if(!current())return;
      if(!projects?.length){
        try{const cached=await offlineCacheService.getProjects();if(!current())return;
          if(cached?.length){projects=cached as any;local=true;}
          else if(canonicalFailed){fail('PROJECTS','CACHE_EMPTY_UNKNOWN');for(const id of ['CARRIERS','MATERIALS','TRUCKS','DRIVERS'] as DashboardSourceId[])fail(id);return;}
        }catch{if(!current())return;if(canonicalFailed){fail('PROJECTS','CACHE_FAILED');for(const id of ['CARRIERS','MATERIALS','TRUCKS','DRIVERS'] as DashboardSourceId[])fail(id);return;}publish('PROJECTS',completedDashboardSource([], 'CANONICAL_READ'));}
      }
      if(!current())return;
      projects=scoped(projects||[]);
      if(local&&!projects.length&&canonicalFailed){fail('PROJECTS','CACHE_EMPTY_UNKNOWN');for(const id of ['CARRIERS','MATERIALS','TRUCKS','DRIVERS'] as DashboardSourceId[])fail(id);return;}
      publish('PROJECTS',completedDashboardSource(projects,local?'LOCAL_CACHE':'CANONICAL_READ'));projectReadCompleted=true;
      const ids=projects.map(p=>p.projectId);
      const results=await Promise.all([
        Promise.allSettled(ids.map(id=>projectProvisioningService.listProjectCarriers(id))),
        Promise.allSettled(ids.map(id=>projectProvisioningService.listProjectMaterials(id))),
        Promise.allSettled(ids.map(id=>projectFleetReadModelService.getProjectFleetReadModel(id))),
      ]);
      if(!current())return;
      const record=(id:DashboardSourceId,group:PromiseSettledResult<any>[],rows:any[])=>{const failed=group.filter(x=>x.status==='rejected').length;if(group.length&&failed===group.length)fail(id);else publish(id,completedDashboardSource(rows,'CANONICAL_READ',Boolean(failed)||local,failed));};
      try{
        const carriers=results[0].flatMap(x=>x.status==='fulfilled'?x.value:[]),materials=results[1].flatMap(x=>x.status==='fulfilled'?x.value:[]),fleetRows=results[2].flatMap(x=>x.status==='fulfilled'?x.value.rows:[]);
        const trucks=fleetRows.map(r=>({truckId:r.truckId,plate:r.plateNumber,carrierId:r.carrierId,status:'ACTIVE',isActive:true})),drivers=fleetRows.filter(r=>r.driverId).map(r=>({driverId:r.driverId!,name:r.driverName||r.driverId!,carrierId:r.carrierId,status:'ACTIVE',isActive:true}));
        record('CARRIERS',results[0],carriers);record('MATERIALS',results[1],materials);record('TRUCKS',results[2],trucks);record('DRIVERS',results[2],drivers);
      }catch{
        // Preserve the existing master-cache fallback for malformed aggregation.
        const cached=await Promise.allSettled([offlineCacheService.getCarriers(),offlineCacheService.getMaterials(),offlineCacheService.getTrucks(),offlineCacheService.getDrivers()]);if(!current())return;
        const [cachedCrs,cachedMats,cachedTrks,cachedDrvs]=cached.map(x=>x.status==='fulfilled'?x.value:[]);let crs:any[]=[],mats:any[]=[],trks:any[]=[],drvs:any[]=[];
          crs = cachedCrs.map(c => ({
            carrierId: c.carrierId,
            projectId: c.projectId,
            name: c.name,
            companyNameAr: c.companyNameAr,
            commercialRegistrationNo: c.commercialRegistrationNo,
            transportLicenseNo: c.transportLicenseNo,
            status: c.status,
            isActive: c.status === 'ACTIVE',
            createdAt: new Date(),
            createdBy: 'SYSTEM',
            updatedAt: new Date(),
            updatedBy: 'SYSTEM',
          })) as any;
          mats = cachedMats.map(m => ({
            materialId: m.materialId,
            projectId: m.projectId,
            name: m.name,
            nameAr: m.nameAr,
            code: m.code,
            unitOfMeasure: m.unitOfMeasure,
            standardDensityTonPerM3: m.standardDensityTonPerM3,
            status: m.status,
            isActive: m.status === 'ACTIVE',
            createdAt: new Date(),
            createdBy: 'SYSTEM',
            updatedAt: new Date(),
            updatedBy: 'SYSTEM',
          })) as any;
          trks = cachedTrks.map(t => ({
            truckId: t.truckId,
            carrierId: t.carrierId,
            projectId: t.projectId,
            plate: t.plate,
            plateNumberAr: t.plateNumberAr,
            truckType: t.truckType,
            tareWeightKg: t.tareWeightKg,
            legalPayloadLimitKg: t.legalPayloadLimitKg,
            status: t.status,
            isActive: t.status === 'ACTIVE',
            createdAt: new Date(),
            createdBy: 'SYSTEM',
            updatedAt: new Date(),
            updatedBy: 'SYSTEM',
          })) as any;
          drvs = cachedDrvs.map(d => ({
            driverId: d.driverId,
            carrierId: d.carrierId,
            projectId: d.projectId,
            name: d.name,
            fullNameAr: d.fullNameAr,
            phone: d.phone,
            idNumber: d.idNumber,
            status: d.status,
            isActive: d.status === 'ACTIVE',
            createdAt: new Date(),
            createdBy: 'SYSTEM',
            updatedAt: new Date(),
            updatedBy: 'SYSTEM',
          })) as any;
        const arrays=[crs,mats,trks,drvs];(['CARRIERS','MATERIALS','TRUCKS','DRIVERS'] as DashboardSourceId[]).forEach((id,i)=>{const rows=scoped(arrays[i]);if(cached[i].status==='rejected'||!rows.length)fail(id);else publish(id,completedDashboardSource(rows,'LOCAL_CACHE',true));});
      }
    };
    await Promise.allSettled([readProjects().catch(()=>{for(const id of ['PROJECTS','CARRIERS','MATERIALS','TRUCKS','DRIVERS'] as DashboardSourceId[])if(id!=='PROJECTS'||!projectReadCompleted)fail(id);}),readTrips()]);
  },[authContext.userId,authContext.role,assignedProjectScopeKey,contextCurrent]);
  useEffect(()=>{void loadCanonicalData();},[loadCanonicalData]);

  // 2. Global Dashboard Filters
  const [globalFilters, setGlobalFilters] = useState<DashboardFilterParams>({
    projectId: 'ALL',
    shiftDateFrom: '',
    shiftDateTo: '',
    carrierId: 'ALL',
    materialId: 'ALL',
    pricingType: 'ALL',
  });

  // 3. Per-Widget Override Filters State
  const [widgetFilterOverrides, setWidgetFilterOverrides] = useState<{
    tripsCard?: DashboardFilterParams;
    tonnageCard?: DashboardFilterParams;
    settlementCard?: DashboardFilterParams;
    carrierPerf?: DashboardFilterParams;
    materialDist?: DashboardFilterParams;
    pricingDist?: DashboardFilterParams;
    terminalBoard?: DashboardFilterParams;
  }>({});

  // 4. Expanded Widget Filter Toggles
  const [expandedWidgetFilters, setExpandedWidgetFilters] = useState<Record<string, boolean>>({});

  const toggleWidgetFilter = (widgetKey: string) => {
    setExpandedWidgetFilters(prev => ({
      ...prev,
      [widgetKey]: !prev[widgetKey],
    }));
  };

  const getEffectiveFilters = (widgetKey: string): { filters: DashboardFilterParams; isCustomized: boolean } => {
    const override = (widgetFilterOverrides as any)[widgetKey];
    if (override) {
      return { filters: override, isCustomized: true };
    }
    return { filters: globalFilters, isCustomized: false };
  };

  const setWidgetFilter = (widgetKey: string, newFilters: DashboardFilterParams) => {
    setWidgetFilterOverrides(prev => ({
      ...prev,
      [widgetKey]: newFilters,
    }));
  };

  const resetWidgetFilter = (widgetKey: string) => {
    setWidgetFilterOverrides(prev => {
      const copy = { ...prev };
      delete (copy as any)[widgetKey];
      return copy;
    });
  };

  // 5. Authorized Projects for Active Profile
  const authorizedProjects = useMemo(() => {
    return dashboardService.getAuthorizedProjects(activeProfile, canonicalProjects);
  }, [activeProfile, canonicalProjects]);

  const availableCarriers = useMemo(() => {
    if (globalFilters.projectId === 'ALL') {
      return canonicalCarriers;
    }
    return canonicalCarriers.filter(c => c.projectId === globalFilters.projectId || !c.projectId);
  }, [canonicalCarriers, globalFilters.projectId]);

  const availableMaterials = useMemo(() => {
    if (globalFilters.projectId === 'ALL') {
      return canonicalMaterials;
    }
    return canonicalMaterials.filter(m => m.projectId === globalFilters.projectId || !m.projectId);
  }, [canonicalMaterials, globalFilters.projectId]);

  const masterDataContext = useMemo(() => ({
    projects: canonicalProjects,
    carriers: canonicalCarriers,
    materials: canonicalMaterials,
    trucks: canonicalTrucks,
    drivers: canonicalDrivers,
  }), [canonicalProjects, canonicalCarriers, canonicalMaterials, canonicalTrucks, canonicalDrivers]);

  // Keep project filter within authorized boundaries of the activeProfile
  useEffect(() => {
    if (globalFilters.projectId !== 'ALL' && !dashboardService.isProjectAuthorized(globalFilters.projectId, activeProfile)) {
      setGlobalFilters(prev => ({
        ...prev,
        projectId: activeProfile.isRestricted && activeProfile.authorizedProjectIds.length > 0
          ? activeProfile.authorizedProjectIds[0]
          : 'ALL',
      }));
      setWidgetFilterOverrides({});
    }
  }, [activeProfile, globalFilters.projectId]);

  // 6. Live Terminal Board Search & Filter
  const [terminalSearch, setTerminalSearch] = useState<string>('');
  const [terminalStatusFilter, setTerminalStatusFilter] = useState<string>('ALL');

  // 8. Computations for each widget
  // (A) Trips Volume & Status Cards
  const tripsFilters = getEffectiveFilters('tripsCard').filters;
  const tripsData = useMemo(() => {
    const { trips, securityViolated } = dashboardService.getFilteredTrips(tripsFilters, activeProfile, canonicalTrips);
    return {
      metrics: dashboardService.computeTripStatusMetrics(trips),
      securityViolated,
    };
  }, [tripsFilters, activeProfile, canonicalTrips]);

  // (B) Tonnage & Weighbridge Variance Cards
  const tonnageFilters = getEffectiveFilters('tonnageCard').filters;
  const tonnageData = useMemo(() => {
    const { trips, securityViolated } = dashboardService.getFilteredTrips(tonnageFilters, activeProfile, canonicalTrips);
    return {
      metrics: dashboardService.computeTonnageMetrics(trips),
      securityViolated,
    };
  }, [tonnageFilters, activeProfile, canonicalTrips]);

  // (C) Financial Settlement Cards
  const settlementFilters = getEffectiveFilters('settlementCard').filters;
  const settlementData = useMemo(() => {
    const { trips, securityViolated } = dashboardService.getFilteredTrips(settlementFilters, activeProfile, canonicalTrips);
    return {
      metrics: dashboardService.computeSettlementMetrics(trips),
      securityViolated,
    };
  }, [settlementFilters, activeProfile, canonicalTrips]);

  // (D) Carrier Performance Widget
  const carrierFilters = getEffectiveFilters('carrierPerf').filters;
  const carrierData = useMemo(() => {
    const { trips, securityViolated } = dashboardService.getFilteredTrips(carrierFilters, activeProfile, canonicalTrips);
    return {
      items: dashboardService.computeCarrierPerformance(trips, canonicalCarriers),
      securityViolated,
    };
  }, [carrierFilters, activeProfile, canonicalTrips, canonicalCarriers]);

  // (E) Material Distribution Widget
  const materialFilters = getEffectiveFilters('materialDist').filters;
  const materialData = useMemo(() => {
    const { trips, securityViolated } = dashboardService.getFilteredTrips(materialFilters, activeProfile, canonicalTrips);
    return {
      items: dashboardService.computeMaterialDistribution(trips, canonicalMaterials),
      securityViolated,
    };
  }, [materialFilters, activeProfile, canonicalTrips, canonicalMaterials]);

  // (F) Pricing Distribution Widget
  const pricingFilters = getEffectiveFilters('pricingDist').filters;
  const pricingData = useMemo(() => {
    const { trips, securityViolated } = dashboardService.getFilteredTrips(pricingFilters, activeProfile, canonicalTrips);
    return {
      items: dashboardService.computePricingDistribution(trips),
      securityViolated,
    };
  }, [pricingFilters, activeProfile, canonicalTrips]);

  // (G) Live Terminal Board Widget
  const terminalFilters = getEffectiveFilters('terminalBoard').filters;
  const terminalData = useMemo(() => {
    const { trips, securityViolated } = dashboardService.getFilteredTrips(terminalFilters, activeProfile, canonicalTrips);
    let board = dashboardService.generateLiveTerminalBoard(trips, masterDataContext);

    if (terminalStatusFilter !== 'ALL') {
      board = board.filter(b => b.status === terminalStatusFilter);
    }

    if (terminalSearch.trim()) {
      const q = terminalSearch.toLowerCase();
      board = board.filter(b => 
        b.tripSerial.toLowerCase().includes(q) ||
        b.ticketId.toLowerCase().includes(q) ||
        b.truckPlateAr.toLowerCase().includes(q) ||
        b.driverNameAr.toLowerCase().includes(q) ||
        b.carrierNameAr.toLowerCase().includes(q) ||
        b.materialNameAr.toLowerCase().includes(q)
      );
    }

    return {
      items: board,
      securityViolated,
    };
  }, [terminalFilters, activeProfile, canonicalTrips, masterDataContext, terminalStatusFilter, terminalSearch]);

  const widgetProps=(id:string,filters:DashboardFilterParams,auxiliary:DashboardSourceId[]=[],count?:number)=>({id,sources,state:dashboardWidgetState(sources,auxiliary,count??dashboardService.getFilteredTrips(filters,activeProfile,canonicalTrips).trips.length)});
  return (
    <div data-ui7-dashboard className="space-y-6 min-w-0" dir={isRTL ? 'rtl' : 'ltr'}>
      
      <ProjectOperationalReadiness projectId={globalFilters.projectId} status={canonicalProjects.find(p=>p.projectId===globalFilters.projectId)?.status} scopeKey={JSON.stringify([authContext.userId,authContext.role,authContext.assignedProjectIds])}/>
      <section aria-label={translate('ui7.sources')} className="rounded-xl border border-stone-700 bg-stone-900 p-3 space-y-2 min-w-0">
        <p role="status" className="text-sm">{translate('ui7.snapshot')}</p>
        <button type="button" data-ui7-refresh disabled={dashboardSourceIds.some(id=>sources[id].availability==='LOADING')} onClick={()=>void loadCanonicalData()} className="rounded border px-3 py-2 disabled:opacity-50">{translate('ui7.read_again')}</button>
        <details><summary className="cursor-pointer py-2">{translate('ui7.sources')}</summary><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{dashboardSourceIds.map(id=><section key={id} data-ui7-source={id} data-state={sources[id].state} data-availability={sources[id].availability} data-provenance={sources[id].provenance} className="rounded border p-2 text-xs min-w-0" aria-busy={sources[id].availability==='LOADING'}>
          <strong>{translate(dashboardSourceNames[id])}</strong><p role="status">{translate(dashboardStateLabels[sources[id].state])}</p>
          <p>{translate(sources[id].provenance==='CANONICAL_READ'?'ui7.canonical_read':'ui7.local_read')}</p>
          {sources[id].availability==='UNAVAILABLE'&&sources[id].data.length>0&&<p>{translate('ui7.retained')}</p>}
          {sources[id].reason&&<p>{translate(sources[id].reason==='CACHE_EMPTY_UNKNOWN'?'ui7.cache_empty_unknown':'ui7.cache_failed')}</p>}
          {sources[id].observedAt&&<p>{translate('ui7.observed')} <time dateTime={sources[id].observedAt}>{new Date(sources[id].observedAt!).toLocaleString(locale)}</time></p>}
        </section>)}</div></details>
      </section>

      {/* 1. Header & Security Role Switcher (Project Authorization Enforcement) */}
      <div className="bg-stone-900 rounded-2xl border border-stone-800 p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-300">
                <LayoutDashboard className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-stone-50 flex items-center gap-2">
                  <span>{translate("dashboard.labels.txt_7d6fcd")}</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-bold border border-emerald-500/30">
                    {translate("ui7.local_badge")}</span>
                </h1>
                <p className="text-xs text-stone-400 mt-0.5">
                  {translate("ui7.snapshot")}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Security Boundary Active Notice */}
        <div className="mt-4 pt-3 border-t border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-300">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>{translate("dashboard.labels.projects_2")}</span>
            {activeProfile.authorizedProjectIds.includes('ALL') ? (
              <span className="font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-md">
                {translate("dashboard.labels.projects_3")}</span>
            ) : (
              <div className="flex flex-wrap gap-1">
                {authorizedProjects.map(p => (
                  <span key={p.projectId} className="font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-md text-[11px]">
                    {p.nameAr} ({p.projectCode})
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="text-[11px] text-stone-400">
            {activeProfile.isRestricted ? (
              <span className="text-amber-300 font-bold flex items-center gap-1">
                <ShieldAlert className="w-3 h-3" />
                {translate("analytics.correction.restricted_to_assigned_projects")}</span>
            ) : (
              <span className="text-stone-400">{translate("dashboard.labels.txt_11a6ad")}</span>
            )}
          </div>
        </div>
      </div>

      {/* 2. Global Dashboard Filter Bar */}
      <div className="bg-stone-900 rounded-2xl border border-stone-800 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3 text-xs">
          <div className="flex items-center gap-2 font-bold text-stone-100">
            <Filter className="w-4 h-4 text-amber-400" />
            <span className="text-sm">{translate("dashboard.labels.txt_52e654")}</span>
            <span className="text-[11px] font-normal text-stone-400">
              {translate("dashboard.labels.txt_36b0b2")}</span>
          </div>

          <button
            onClick={() => {
              setGlobalFilters({
                projectId: 'ALL',
                shiftDateFrom: '',
                shiftDateTo: '',
                carrierId: 'ALL',
                materialId: 'ALL',
                pricingType: 'ALL',
              });
              setWidgetFilterOverrides({});
            }}
            className="flex items-center gap-1.5 text-xs text-stone-300 hover:text-stone-50 font-bold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{translate("dashboard.labels.txt_38efc7")}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          {/* Project Filter */}
          <div>
            <label className="block text-[11px] font-bold text-stone-300 mb-1 flex items-center gap-1">
              <Building2 className="w-3 h-3 text-stone-500" />
              <span>{translate("dashboard.labels.project")}</span>
            </label>
            <select
              value={globalFilters.projectId}
              onChange={(e) => setGlobalFilters(prev => ({ ...prev, projectId: e.target.value }))}
              className="w-full bg-stone-950/60 border border-stone-800 rounded-xl px-3 py-2 text-xs font-semibold text-stone-100 focus:bg-stone-900 focus:border-amber-500 outline-none"
            >
              {!activeProfile.isRestricted && (
                <option value="ALL">{translate("dashboard.labels.projects_7")}</option>
              )}
              {authorizedProjects.map(p => (
                <option key={p.projectId} value={p.projectId}>
                  {p.nameAr}
                </option>
              ))}
            </select>
          </div>

          {/* Shift Date Filter */}
          <div>
            <label className="block text-[11px] font-bold text-stone-300 mb-1 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-stone-500" />
              <span>{translate("dashboard.labels.shift_date")}</span>
            </label>
            <input
              type="date"
              value={globalFilters.shiftDateFrom}
              onChange={(e) => setGlobalFilters(prev => ({ ...prev, shiftDateFrom: e.target.value }))}
              className="w-full bg-stone-950/60 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 focus:bg-stone-900 focus:border-amber-500 outline-none"
            />
          </div>

          {/* Carrier Filter */}
          <div>
            <label className="block text-[11px] font-bold text-stone-300 mb-1 flex items-center gap-1">
              <Truck className="w-3 h-3 text-stone-500" />
              <span>{translate("analytics.ui.carrier")}</span>
            </label>
            <select
              value={globalFilters.carrierId}
              onChange={(e) => setGlobalFilters(prev => ({ ...prev, carrierId: e.target.value }))}
              className="w-full bg-stone-950/60 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 focus:bg-stone-900 focus:border-amber-500 outline-none"
            >
              <option value="ALL">{translate("dashboard.labels.all_carriers")}</option>
              {availableCarriers.map(c => (
                <option key={c.carrierId} value={c.carrierId}>
                  {c.companyNameAr || c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Material Filter */}
          <div>
            <label className="block text-[11px] font-bold text-stone-300 mb-1 flex items-center gap-1">
              <Layers className="w-3 h-3 text-stone-500" />
              <span>{translate("analytics.ui.material")}</span>
            </label>
            <select
              value={globalFilters.materialId}
              onChange={(e) => setGlobalFilters(prev => ({ ...prev, materialId: e.target.value }))}
              className="w-full bg-stone-950/60 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 focus:bg-stone-900 focus:border-amber-500 outline-none"
            >
              <option value="ALL">{translate("dashboard.labels.all_materials")}</option>
              {availableMaterials.map(m => (
                <option key={m.materialId} value={m.materialId}>
                  {m.nameAr || m.name}
                </option>
              ))}
            </select>
          </div>

          {/* Pricing Type Filter */}
          <div>
            <label className="block text-[11px] font-bold text-stone-300 mb-1 flex items-center gap-1">
              <Calculator className="w-3 h-3 text-stone-500" />
              <span>{translate("loading.labels.pricing_2")}</span>
            </label>
            <select
              value={globalFilters.pricingType}
              onChange={(e) => setGlobalFilters(prev => ({ ...prev, pricingType: e.target.value as any }))}
              className="w-full bg-stone-950/60 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 focus:bg-stone-900 focus:border-amber-500 outline-none"
            >
              <option value="ALL">{translate("dashboard.labels.txt_6f8552")}</option>
              <option value="PER_TRIP">{translate("dashboard.labels.txt_176fe6")}</option>
              <option value="PER_TON">{translate("dashboard.labels.per_metric_ton")}</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3. SECTION ONE: Trips Volume & Status Cards */}
      <div className="bg-stone-900 rounded-2xl border border-stone-800 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-stone-50">
              {translate("dashboard.labels.trips")}</h3>
          </div>

          <button
            onClick={() => toggleWidgetFilter('tripsCard')}
            className="flex items-center gap-1.5 text-xs text-stone-300 hover:text-stone-50 bg-stone-800 hover:bg-stone-700 px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{translate("dashboard.labels.txt_4ab700")}</span>
            {getEffectiveFilters('tripsCard').isCustomized && (
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
            )}
            {expandedWidgetFilters['tripsCard'] ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {/* Collapsible Widget Filter */}
        {expandedWidgetFilters['tripsCard'] && (
          <WidgetFilterBar
            filters={tripsFilters}
            onFilterChange={(f) => setWidgetFilter('tripsCard', f)}
            authorizedProjects={authorizedProjects}
            userProfile={activeProfile}
            carriersList={canonicalCarriers}
            materialsList={canonicalMaterials}
            isCustomized={getEffectiveFilters('tripsCard').isCustomized}
            onResetToGlobal={() => resetWidgetFilter('tripsCard')}
          />
        )}

<DashboardValues {...widgetProps('tripsCard',tripsFilters)}>
        {/* 5 Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* Total Trips */}
          <div className="bg-stone-950/60 border border-stone-800 rounded-xl p-4 flex flex-col justify-between">
            <span className="text-xs font-bold text-stone-400">{translate("analytics.ui.total_trips")}</span>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-stone-50 font-mono">
                {tripsData.metrics.totalTrips}
              </span>
              <span className="text-xs text-stone-400">{translate("analytics.correction.restricted_to_assigned_projects")}</span>
            </div>
            <div className="mt-2 text-[11px] text-stone-300 font-medium">
              {translate("dashboard.labels.txt_196321")}</div>
          </div>

          {/* Completed */}
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-300">{translate("dashboard.status.txt_4f5139")}</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-emerald-300 font-mono">
                {tripsData.metrics.completedTrips}
              </span>
              <span className="text-xs font-bold text-emerald-300 bg-emerald-500/15 px-1.5 py-0.2 rounded">
                {tripsData.metrics.completedRatePercent}%
              </span>
            </div>
            <div className="mt-2 text-[11px] text-emerald-300">
              {translate("dashboard.labels.txt_7a5a12")}</div>
          </div>

          {/* In Transit */}
          <div className="bg-sky-500/10 border border-sky-500/30 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-sky-300">{translate("dashboard.labels.txt_44dad6")}</span>
              <Clock className="w-4 h-4 text-sky-400 animate-spin" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-sky-300 font-mono">
                {tripsData.metrics.inTransitTrips}
              </span>
              <span className="text-xs text-sky-300">{translate("dashboard.labels.txt_77aa19")}</span>
            </div>
            <div className="mt-2 text-[11px] text-sky-300">
              {translate("dashboard.labels.download")}</div>
          </div>

          {/* Returned */}
          <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-rose-300">{translate("dashboard.labels.txt_2ca1cc")}</span>
              <RotateCw className="w-4 h-4 text-rose-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-rose-300 font-mono">
                {tripsData.metrics.returnedTrips}
              </span>
              <span className="text-xs font-bold text-rose-300 bg-rose-500/15 px-1.5 py-0.2 rounded">
                {tripsData.metrics.returnedRatePercent}%
              </span>
            </div>
            <div className="mt-2 text-[11px] text-rose-300">
              {translate("dashboard.labels.location")}</div>
          </div>

          {/* Exceptions */}
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-300">{translate("dashboard.labels.txt_1137e3")}</span>
              <AlertTriangle className="w-4 h-4 text-amber-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-amber-300 font-mono">
                {tripsData.metrics.exceptionTrips}
              </span>
              <span className="text-xs text-amber-300">{translate("dashboard.labels.pending_suffix")}</span>
            </div>
            <div className="mt-2 text-[11px] text-amber-300">
              {translate("dashboard.labels.txt_5ac4f2")}</div>
          </div>
        </div>
</DashboardValues>
      </div>

      {/* 4. SECTION TWO: Tonnage & Weighbridge Variance Cards */}
      <div className="bg-stone-900 rounded-2xl border border-stone-800 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-stone-50">
              {translate("dashboard.labels.txt_125b36")}</h3>
          </div>

          <button
            onClick={() => toggleWidgetFilter('tonnageCard')}
            className="flex items-center gap-1.5 text-xs text-stone-300 hover:text-stone-50 bg-stone-800 hover:bg-stone-700 px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{translate("dashboard.labels.txt_4ab700")}</span>
            {getEffectiveFilters('tonnageCard').isCustomized && (
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
            )}
            {expandedWidgetFilters['tonnageCard'] ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {/* Collapsible Widget Filter */}
        {expandedWidgetFilters['tonnageCard'] && (
          <WidgetFilterBar
            filters={tonnageFilters}
            onFilterChange={(f) => setWidgetFilter('tonnageCard', f)}
            authorizedProjects={authorizedProjects}
            userProfile={activeProfile}
            carriersList={canonicalCarriers}
            materialsList={canonicalMaterials}
            isCustomized={getEffectiveFilters('tonnageCard').isCustomized}
            onResetToGlobal={() => resetWidgetFilter('tonnageCard')}
          />
        )}

        {/* 3 Cards */}
<DashboardValues {...widgetProps('tonnageCard',tonnageFilters)}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Total Loaded Tons */}
          <div className="bg-stone-950/60 border border-stone-800 rounded-xl p-4">
            <span className="text-xs font-bold text-stone-400">{translate("dashboard.labels.download_2")}</span>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-stone-50 font-mono">
                {tonnageData.metrics.totalLoadedTons.toLocaleString()}
              </span>
              <span className="text-xs font-bold text-stone-300">{translate("dashboard.labels.metric_ton")}</span>
            </div>
            <div className="mt-1 text-[11px] text-stone-400">
              {translate("dashboard.labels.txt_7caf8b")}</div>
          </div>

          {/* Total Received Tons */}
          <div className="bg-stone-950/60 border border-stone-800 rounded-xl p-4">
            <span className="text-xs font-bold text-stone-400">{translate("dashboard.labels.location_2")}</span>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-stone-50 font-mono">
                {tonnageData.metrics.totalReceivedTons.toLocaleString()}
              </span>
              <span className="text-xs font-bold text-stone-300">{translate("dashboard.labels.metric_ton")}</span>
            </div>
            <div className="mt-1 text-[11px] text-stone-400">
              {translate("dashboard.labels.txt_18b638")}</div>
          </div>

          {/* Total Variance */}
          <div className={`rounded-xl p-4 border ${
            tonnageData.metrics.isVarianceAcceptable 
              ? 'bg-emerald-500/10 border-emerald-500/30' 
              : 'bg-rose-500/10 border-rose-500/30'
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-200">{translate("dashboard.labels.txt_1b110d")}</span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                tonnageData.metrics.isVarianceAcceptable 
                  ? 'bg-emerald-500/15 text-emerald-300' 
                  : 'bg-rose-500/15 text-rose-300'
              }`}>
                {tonnageData.metrics.isVarianceAcceptable ? translate("dashboard.labels.within_tolerance_1pct") : translate("dashboard.labels.out_of_tolerance_1pct")}
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className={`text-2xl font-black font-mono ${
                tonnageData.metrics.isVarianceAcceptable ? 'text-emerald-300' : 'text-rose-300'
              }`}>
                {tonnageData.metrics.totalVarianceTons > 0 ? `+${tonnageData.metrics.totalVarianceTons}` : tonnageData.metrics.totalVarianceTons}
              </span>
              <span className="text-xs font-bold text-stone-300">{translate("shared.units.ton")}</span>
              <span className={`text-xs font-bold font-mono ${
                tonnageData.metrics.isVarianceAcceptable ? 'text-emerald-300' : 'text-rose-300'
              }`}>
                ({tonnageData.metrics.variancePercent}%)
              </span>
            </div>
            <div className="mt-1 text-[11px] text-stone-400">
              {translate("dashboard.labels.variance_diff_desc")}</div>
          </div>
        </div>
</DashboardValues>
      </div>

      {/* 5. SECTION THREE: Financial Settlement Cards */}
      <div className="bg-stone-900 rounded-2xl border border-stone-800 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Banknote className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-stone-50">
              {translate("dashboard.labels.txt_18193c")}</h3>
          </div>

          <button
            onClick={() => toggleWidgetFilter('settlementCard')}
            className="flex items-center gap-1.5 text-xs text-stone-300 hover:text-stone-50 bg-stone-800 hover:bg-stone-700 px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{translate("dashboard.labels.txt_4ab700")}</span>
            {getEffectiveFilters('settlementCard').isCustomized && (
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
            )}
            {expandedWidgetFilters['settlementCard'] ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {/* Collapsible Widget Filter */}
        {expandedWidgetFilters['settlementCard'] && (
          <WidgetFilterBar
            filters={settlementFilters}
            onFilterChange={(f) => setWidgetFilter('settlementCard', f)}
            authorizedProjects={authorizedProjects}
            userProfile={activeProfile}
            carriersList={canonicalCarriers}
            materialsList={canonicalMaterials}
            isCustomized={getEffectiveFilters('settlementCard').isCustomized}
            onResetToGlobal={() => resetWidgetFilter('settlementCard')}
          />
        )}

        {/* 3 Cards */}
<DashboardValues {...widgetProps('settlementCard',settlementFilters)}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Total Settlement */}
          <div className="bg-stone-900 text-white rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-bold text-stone-500">{translate("dashboard.labels.txt_588cfc")}</span>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-black font-mono text-amber-400">
                {settlementData.metrics.totalSettlementAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="text-xs font-bold text-stone-300">{translate("shared.units.sar")}</span>
            </div>
            <div className="mt-2 text-[11px] text-stone-500">
              {translate("dashboard.labels.pricing_2")}</div>
          </div>

          {/* Trip-based Settlement */}
          <div className="bg-stone-950/60 border border-stone-800 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-300">{translate("dashboard.labels.txt_42b243")}</span>
              <span className="text-[10px] font-mono bg-sky-500/15 text-sky-300 px-1.5 py-0.2 rounded font-bold">
                PER_TRIP
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-black font-mono text-stone-50">
                {settlementData.metrics.tripBasedSettlementAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="text-xs font-bold text-stone-400">{translate("shared.units.sar")}</span>
            </div>
            <div className="mt-2 text-[11px] text-stone-300 flex items-center justify-between">
              <span>{settlementData.metrics.tripBasedTripsCount} {" "}{translate("analytics.ui.fixed_rate_trips")}</span>
              <span className="font-mono text-[10px] text-stone-500">{translate("dashboard.labels.trip_based_rate_sub")}</span>
            </div>
          </div>

          {/* Ton-based Settlement */}
          <div className="bg-stone-950/60 border border-stone-800 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-300">{translate("dashboard.labels.txt_b1749a")}</span>
              <span className="text-[10px] font-mono bg-emerald-500/15 text-emerald-300 px-1.5 py-0.2 rounded font-bold">
                PER_TON
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-black font-mono text-stone-50">
                {settlementData.metrics.tonBasedSettlementAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="text-xs font-bold text-stone-400">{translate("shared.units.sar")}</span>
            </div>
            <div className="mt-2 text-[11px] text-stone-300 flex items-center justify-between">
              <span>{settlementData.metrics.tonBasedTripsCount} {" "}{translate("analytics.ui.weight_based_trips")}</span>
              <span className="font-mono text-[10px] text-stone-500">{translate("dashboard.labels.ton_based_rate_sub")}</span>
            </div>
          </div>
        </div>
</DashboardValues>
      </div>

      {/* 6. SECTION FOUR & FIVE: Carrier Performance & Material Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Carrier Performance Widget */}
        <div className="bg-stone-900 rounded-2xl border border-stone-800 p-5 shadow-xs space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-bold text-stone-50">
                  {translate("dashboard.labels.txt_45844d")}</h3>
              </div>

              <button
                onClick={() => toggleWidgetFilter('carrierPerf')}
                className="flex items-center gap-1 text-xs text-stone-300 hover:text-stone-50 bg-stone-800 hover:bg-stone-700 px-2 py-1 rounded-lg font-bold cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>{translate("dashboard.labels.txt_2f010a")}</span>
                {getEffectiveFilters('carrierPerf').isCustomized && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                )}
              </button>
            </div>

            {expandedWidgetFilters['carrierPerf'] && (
              <div className="mb-3">
                <WidgetFilterBar
                  filters={carrierFilters}
                  onFilterChange={(f) => setWidgetFilter('carrierPerf', f)}
                  authorizedProjects={authorizedProjects}
                  userProfile={activeProfile}
                  carriersList={canonicalCarriers}
                  materialsList={canonicalMaterials}
                  isCustomized={getEffectiveFilters('carrierPerf').isCustomized}
                  onResetToGlobal={() => resetWidgetFilter('carrierPerf')}
                />
              </div>
            )}

<DashboardValues {...widgetProps('carrierPerf',carrierFilters,['CARRIERS'])}>
            {/* Carrier Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-stone-800 text-stone-400 font-bold">
                    <th className="py-2 px-1">{translate("entityResolution.labels.carrier_3")}</th>
                    <th className="py-2 px-1 text-center">{translate("dashboard.labels.trips")}</th>
                    <th className="py-2 px-1 text-center">{translate("dashboard.labels.completed_col")}</th>
                    <th className="py-2 px-1 text-center">{translate("analytics.correction.total_loaded_tons")}</th>
                    <th className="py-2 px-1 text-left">{translate("dashboard.labels.txt_3b0cf8")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-800 font-medium">
                  {carrierData.items.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-stone-500">
                        {translate("dashboard.labels.txt_15b1d1")}</td>
                    </tr>
                  ) : (
                    carrierData.items.map((c) => (
                      <tr key={c.carrierId} className="hover:bg-stone-800/80">
                        <td className="py-2.5 px-1 font-bold text-stone-100">
                          <div>{c.carrierNameAr || shortId(c.carrierId)}</div>
                        </td>
                        <td className="py-2.5 px-1 text-center font-mono font-bold text-stone-50">
                          {c.totalTrips}
                        </td>
                        <td className="py-2.5 px-1 text-center">
                          <span className="font-mono font-bold text-emerald-300">
                            {c.completedTrips}
                          </span>
                          <span className="text-[10px] text-stone-500 ml-1">({c.completionRatePercent}%)</span>
                        </td>
                        <td className="py-2.5 px-1 text-center font-mono text-stone-200">
                          {c.loadedTons.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-1 text-left font-mono font-bold text-stone-50">
                          {c.settlementAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
</DashboardValues>
          </div>
        </div>

        {/* Material Distribution Widget */}
        <div className="bg-stone-900 rounded-2xl border border-stone-800 p-5 shadow-xs space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-bold text-stone-50">
                  {translate("analytics.correction.material_distribution")}</h3>
              </div>

              <button
                onClick={() => toggleWidgetFilter('materialDist')}
                className="flex items-center gap-1 text-xs text-stone-300 hover:text-stone-50 bg-stone-800 hover:bg-stone-700 px-2 py-1 rounded-lg font-bold cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>{translate("dashboard.labels.txt_2f010a")}</span>
                {getEffectiveFilters('materialDist').isCustomized && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                )}
              </button>
            </div>

            {expandedWidgetFilters['materialDist'] && (
              <div className="mb-3">
                <WidgetFilterBar
                  filters={materialFilters}
                  onFilterChange={(f) => setWidgetFilter('materialDist', f)}
                  authorizedProjects={authorizedProjects}
                  userProfile={activeProfile}
                  carriersList={canonicalCarriers}
                  materialsList={canonicalMaterials}
                  isCustomized={getEffectiveFilters('materialDist').isCustomized}
                  onResetToGlobal={() => resetWidgetFilter('materialDist')}
                />
              </div>
            )}

<DashboardValues {...widgetProps('materialDist',materialFilters,['MATERIALS'])}>
            {/* Material Items List */}
            <div className="space-y-3">
              {materialData.items.length === 0 ? (
                <div className="py-8 text-center text-xs text-stone-500">
                  {translate("dashboard.labels.txt_5fc7c1")}</div>
              ) : (
                materialData.items.map((m) => (
                  <div key={m.materialId} className="bg-stone-950/60 rounded-xl p-3 border border-stone-800 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="font-bold text-stone-50 flex items-center gap-1.5">
                        <span>{m.materialNameAr}</span>
                        <span className="text-[10px] text-stone-400 font-mono">({m.code})</span>
                      </div>
                      <div className="text-left font-mono font-bold text-stone-50">
                        {m.loadedTons.toLocaleString()} {" "}{translate("shared.units.ton")}<span className="text-[10px] text-amber-300 mr-1.5">({m.sharePercent}%)</span>
                      </div>
                    </div>

                    {/* Visual Progress Bar */}
                    <div className="w-full bg-stone-700 rounded-full h-2 mt-2 overflow-hidden">
                      <div 
                        className="bg-amber-500 h-full rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, Math.max(5, m.sharePercent))}%` }}
                      ></div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-stone-400 mt-2">
                      <span>{m.totalTrips} {" "}{translate("analytics.ui.transport_trips")}</span>
                      <span className="font-mono">{m.settlementAmount.toLocaleString()} {" "}{translate("shared.units.sar")}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
</DashboardValues>
          </div>
        </div>

      </div>

      {/* 7. SECTION SIX: Pricing Distribution Widget */}
      <div className="bg-stone-900 rounded-2xl border border-stone-800 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-stone-50">
              {translate("analytics.correction.pricing_model_distribution")}</h3>
          </div>

          <button
            onClick={() => toggleWidgetFilter('pricingDist')}
            className="flex items-center gap-1.5 text-xs text-stone-300 hover:text-stone-50 bg-stone-800 hover:bg-stone-700 px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{translate("dashboard.labels.txt_550c13")}</span>
            {getEffectiveFilters('pricingDist').isCustomized && (
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
            )}
          </button>
        </div>

        {expandedWidgetFilters['pricingDist'] && (
          <WidgetFilterBar
            filters={pricingFilters}
            onFilterChange={(f) => setWidgetFilter('pricingDist', f)}
            authorizedProjects={authorizedProjects}
            userProfile={activeProfile}
            carriersList={canonicalCarriers}
            materialsList={canonicalMaterials}
            isCustomized={getEffectiveFilters('pricingDist').isCustomized}
            onResetToGlobal={() => resetWidgetFilter('pricingDist')}
          />
        )}

<DashboardValues {...widgetProps('pricingDist',pricingFilters)}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {pricingData.items.map((p) => (
            <div 
              key={p.pricingType} 
              className={`rounded-xl p-4 border flex flex-col justify-between ${
                p.pricingType === 'PER_TRIP' 
                  ? 'bg-sky-500/10 border-sky-500/30' 
                  : 'bg-emerald-500/10 border-emerald-500/30'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-stone-50">{presentAnalyticsText(p.titleAr, translate)}</span>
                  <span className="text-xs font-mono font-bold bg-stone-900 px-2 py-0.5 rounded border border-stone-800">
                    {p.sharePercent}{translate("analytics.ui.of_total")}</span>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                  <div className="bg-stone-900/80 p-2.5 rounded-lg border border-stone-800">
                    <span className="block text-[10px] text-stone-400 font-bold">{translate("dashboard.labels.trips")}</span>
                    <span className="text-lg font-black font-mono text-stone-50">{p.totalTrips}</span>
                  </div>
                  <div className="bg-stone-900/80 p-2.5 rounded-lg border border-stone-800">
                    <span className="block text-[10px] text-stone-400 font-bold">{translate("dashboard.labels.txt_7ef999")}</span>
                    <span className="text-lg font-black font-mono text-stone-50">{p.totalTons.toLocaleString()}</span>
                  </div>
                  <div className="bg-stone-900/80 p-2.5 rounded-lg border border-stone-800">
                    <span className="block text-[10px] text-stone-400 font-bold">{translate("analytics.ui.average_rate")}</span>
                    <span className="text-lg font-black font-mono text-stone-50">{p.averageRate}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-stone-800 flex items-center justify-between text-xs">
                <span className="font-bold text-stone-300">{translate("dashboard.labels.txt_356679")}</span>
                <span className="font-mono font-bold text-stone-50 text-sm">
                  {p.totalSettlementAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {" "}{translate("shared.units.sar")}</span>
              </div>
            </div>
          ))}
        </div>
</DashboardValues>
      </div>

      {/* 8. SECTION SEVEN: Live Terminal Board */}
      <div className="bg-stone-900 rounded-2xl border border-stone-800 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-2.5 h-2.5 rounded-full bg-stone-400"></div>
            <div>
              <h3 className="text-sm font-bold text-stone-50 flex items-center gap-2">
                <span>{translate("ui7.terminal_title")}</span>
                <span className="text-[10px] bg-stone-800 text-stone-200 px-2 py-0.5 rounded-full font-mono font-bold border border-stone-800">
                  {sources.TRIPS.availability!=='AVAILABLE'&&!canonicalTrips.length?'—':terminalData.items.length} {" "}{translate("analytics.ui.active_movements")}</span>
              </h3>
              <p className="text-[11px] text-stone-400">
                {translate("ui7.snapshot")}</p>
            </div>
          </div>

          {/* Search and Quick Filters */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="relative min-w-0">
              <Search className="w-3.5 h-3.5 absolute right-3 top-2.5 text-stone-500" />
              <input
                type="text"
                placeholder={translate("dashboard.labels.search_placeholder")}
                value={terminalSearch}
                onChange={(e) => setTerminalSearch(e.target.value)}
                className="pr-8 pl-3 py-1.5 bg-stone-950/60 border border-stone-800 rounded-xl text-xs focus:bg-stone-900 focus:border-amber-500 outline-none w-full sm:w-60"
              />
            </div>

            <select
              value={terminalStatusFilter}
              onChange={(e) => setTerminalStatusFilter(e.target.value)}
              className="bg-stone-950/60 border border-stone-800 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-stone-200 focus:bg-stone-900 focus:border-amber-500 outline-none cursor-pointer"
            >
              <option value="ALL">{translate("dashboard.labels.txt_3318a9")}</option>
              <option value="IN_TRANSIT">{translate("dashboard.labels.status_in_transit")}</option>
              <option value="LOADED">{translate("dashboard.labels.download")}</option>
              <option value="COMPLETED">{translate("dashboard.labels.status_completed")}</option>
              <option value="RETURNED">{translate("dashboard.labels.status_returned")}</option>
              <option value="EXCEPTION">{translate("dashboard.labels.status_exception")}</option>
            </select>

            <button
              onClick={() => toggleWidgetFilter('terminalBoard')}
              className="p-2 bg-stone-800 hover:bg-stone-700 text-stone-200 rounded-xl cursor-pointer"
              title={translate("dashboard.labels.txt_8d4f12")}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {expandedWidgetFilters['terminalBoard'] && (
          <WidgetFilterBar
            filters={terminalFilters}
            onFilterChange={(f) => setWidgetFilter('terminalBoard', f)}
            authorizedProjects={authorizedProjects}
            userProfile={activeProfile}
            carriersList={canonicalCarriers}
            materialsList={canonicalMaterials}
            isCustomized={getEffectiveFilters('terminalBoard').isCustomized}
            onResetToGlobal={() => resetWidgetFilter('terminalBoard')}
          />
        )}

<DashboardValues {...widgetProps('terminalBoard',terminalFilters,['PROJECTS','CARRIERS','MATERIALS','TRUCKS','DRIVERS'],terminalData.items.length)}>
        {/* Terminal Table */}
        <div className="overflow-x-auto border border-stone-800 rounded-xl">
          <table className="w-full text-right text-xs">
            <thead className="bg-stone-950/60 border-b border-stone-800 text-stone-400 font-bold">
              <tr>
                <th className="py-2.5 px-3">{translate("driver.trip_ticket_no")}</th>
                <th className="py-2.5 px-3">{translate("dashboard.labels.truckDriver")}</th>
                <th className="py-2.5 px-3">{translate("dashboard.labels.projectMaterial")}</th>
                <th className="py-2.5 px-3">{translate("entityResolution.labels.carrier_3")}</th>
                <th className="py-2.5 px-3 text-center">{translate("field_supervision.col_status")}</th>
                <th className="py-2.5 px-3 text-center">{translate("dashboard.labels.downloadLocation")}</th>
                <th className="py-2.5 px-3 text-center">{translate("dashboard.labels.weighbridge")}</th>
                <th className="py-2.5 px-3 text-left">{translate("dashboard.labels.txt_12bb4c")}</th>
                <th className="py-2.5 px-3 text-center">{translate("dashboard.labels.txt_7f63ed")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800 font-medium">
              {terminalData.items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-stone-500">
                    {translate("dashboard.labels.search")}</td>
                </tr>
              ) : (
                terminalData.items.map((row) => (
                  <tr key={row.tripId} className="hover:bg-stone-800/80 transition-colors">
                    <td className="py-3 px-3">
                      <span className="font-mono font-bold text-stone-50 block">{row.tripSerial}</span>
                      <span className="text-[10px] text-stone-500 font-mono">{row.ticketId}</span>
                    </td>

                    <td className="py-3 px-3">
                      <div className="font-bold text-stone-100 flex items-center gap-1">
                        <Truck className="w-3 h-3 text-stone-500" />
                        <span>{row.truckPlateAr}</span>
                      </div>
                      <span className="text-[10px] text-stone-400 block">{row.driverNameAr}</span>
                    </td>

                    <td className="py-3 px-3">
                      <span className="font-bold text-stone-100 block">{row.materialNameAr}</span>
                      <span className="text-[10px] text-stone-500">{row.projectNameAr}</span>
                    </td>

                    <td className="py-3 px-3 text-stone-200">
                      {row.carrierNameAr}
                    </td>

                    <td className="py-3 px-3 text-center">
                      <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        row.status === 'COMPLETED' 
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : row.status === 'IN_TRANSIT'
                          ? 'bg-sky-500/15 text-sky-300 animate-pulse'
                          : row.status === 'LOADED'
                          ? 'bg-sky-500/15 text-sky-300'
                          : row.status === 'RETURNED'
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}>
                        {row.status === 'COMPLETED' && translate("analytics.ui.completed")}
                        {row.status === 'IN_TRANSIT' && translate("analytics.ui.in_transit")}
                        {row.status === 'LOADED' && translate("dashboard.labels.download_2")}
                        {row.status === 'RETURNED' && translate("analytics.ui.returned")}
                        {row.status === 'EXCEPTION' && translate("analytics.ui.exception")}
                        {row.status === 'DRAFT' && translate("operations.draft")}
                      </span>
                    </td>

                    <td className="py-3 px-3 text-center font-mono">
                      <div>{(row.loadedWeightKg / 1000).toFixed(2)} {" "}{translate("shared.units.ton")}</div>
                      {row.receivedWeightKg !== null ? (
                        <div className="text-[10px] text-stone-400">{translate("dashboard.labels.location")}{" "}{(row.receivedWeightKg / 1000).toFixed(2)} {" "}{translate("shared.units.ton")}</div>
                      ) : (
                        <div className="text-[10px] text-amber-400 font-bold">{translate("dashboard.labels.txt_11cccb")}</div>
                      )}
                    </td>

                    <td className="py-3 px-3 text-center font-mono">
                      {row.varianceKg !== null ? (
                        <span className={`font-bold ${
                          Math.abs(row.variancePercent || 0) <= 1 ? 'text-emerald-300' : 'text-rose-300'
                        }`}>
                          {row.varianceKg > 0 ? `+${row.varianceKg}` : row.varianceKg} {" "}{translate("shared.units.kg")}<span className="text-[10px] block">({row.variancePercent}%)</span>
                        </span>
                      ) : (
                        <span className="text-stone-300">-</span>
                      )}
                    </td>

                    <td className="py-3 px-3 text-left font-mono font-bold text-stone-50">
                      {row.settlementAmount > 0 ? (
                        <span>{row.settlementAmount.toLocaleString()} {row.currency}</span>
                      ) : (
                        <span className="text-stone-500 text-xs">{translate("dashboard.labels.txt_5049eb")}</span>
                      )}
                      <span className="text-[9px] block text-stone-500">{row.pricingType}</span>
                    </td>

                    <td className="py-3 px-3 text-center text-[11px] text-stone-400 font-mono">
                      {row.eventTimeFormatted}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
</DashboardValues>
      </div>

    </div>
  );
};

function DashboardValues({id,sources,state,children}:{id:string;sources:DashboardSources;state:ReturnType<typeof dashboardWidgetState>;children:React.ReactNode}){
 const {t}=useI18n();const visible=state!=='LOADING'&&state!=='UNAVAILABLE';
 return <section data-ui7-widget={id} data-state={state} className="min-w-0 space-y-2" aria-busy={state==='LOADING'}><p role="status" className="text-xs text-stone-300">{t(state==='RETAINED_LOCAL_SNAPSHOT'?'ui7.local_badge':dashboardStateLabels[state])}{visible&&state!=='RETAINED_LOCAL_SNAPSHOT'?' '+t('ui7.local_badge'):''}</p>{sources.TRIPS.availability==='UNAVAILABLE'&&sources.TRIPS.data.length>0&&<p role="status" className="text-xs">{t('ui7.retained')}</p>}{visible&&<div data-ui7-values>{children}</div>}</section>;
}

import {navigationService} from '../../services/navigation.service';
import {AdaptiveOperationsView} from './AdaptiveOperationsView';
import React, { useState } from 'react';
import { 
  Scale, 
  Truck, 
  ArrowRightLeft, 
  UserCheck, 
  AlertTriangle, 
  CheckCircle2, 
  ShieldAlert,
  Wifi,
  WifiOff
} from 'lucide-react';
import { LoadingOperatorView } from './LoadingOperatorView';
import { UnloadingOperatorView } from './UnloadingOperatorView';
import { FieldSupervisionView } from './FieldSupervisionView';
import { DriverView } from './DriverView';
import { AuthUserContext, UserRole } from '../../types/common';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { ProjectEntity } from '../../types/entities';
import { useI18n } from '../../i18n';

export type FieldTab = 'LOADING_STATION' | 'UNLOADING_STATION' | 'SUPERVISION' | 'DRIVER_VIEW';

export interface FieldOperationsViewProps {
  initialTab?: FieldTab;
  initialRole?: UserRole;
  projects?: ProjectEntity[];
  selectedProjectId?: string;
  setSelectedProjectId?: (id: string) => void;
  onNavigateToWizard?: () => void;
  onManageFleet?: (projectId:string)=>void;
  authContext?: AuthUserContext;
}

export const FieldOperationsView: React.FC<FieldOperationsViewProps> = ({
  initialTab = 'LOADING_STATION',
  initialRole = 'SCALE_OPERATOR',
  projects = [],
  selectedProjectId = '',
  setSelectedProjectId = () => {},
  onNavigateToWizard,
  onManageFleet,
  authContext
}) => {
  const { t, isRTL } = useI18n();
  const [activeTab, setActiveTab] = useState<FieldTab>(initialTab);
  const [notification, setNotification] = useState<{
    type: 'SUCCESS' | 'ERROR' | 'SECURITY';
    message: string;
  } | null>(null);

  const { isOnline, isSimulatedOffline, toggleSimulatedOffline } = useOnlineStatus();

  // Fail-closed guard: missing or unauthenticated context must never manufacture operational authority
  if (!authContext) {
    return (
      <div className="border border-stone-800 bg-stone-950 rounded-2xl p-12 text-center max-w-xl mx-auto space-y-6 shadow-xl" dir={isRTL ? 'rtl' : 'ltr'}>
        <div className="w-16 h-16 bg-stone-900 border border-stone-800 text-stone-500 rounded-full flex items-center justify-center mx-auto">
          <ShieldAlert className="w-8 h-8 text-rose-500" />
        </div>
        <div className="space-y-2">
          <h3 className="text-lg font-bold text-white uppercase tracking-wider">{t("dashboard.login_required_title")}</h3>
          <p className="text-xs text-stone-400 max-w-xs mx-auto leading-relaxed">
            {t("operations.field_operations_require_an_approved_user_session_and_active")}</p>
        </div>
      </div>
    );
  }

  // Derive role exclusively from real authenticated context
  const activeRole: UserRole = authContext.role;
  const currentAuthContext: AuthUserContext = authContext;

  if (!projects || projects.length === 0) {
    return (
      <div className="border border-stone-800 bg-stone-950 rounded-2xl p-12 text-center max-w-xl mx-auto space-y-6 shadow-xl" dir={isRTL ? 'rtl' : 'ltr'}>
        <div className="w-16 h-16 bg-stone-900 border border-stone-800 text-stone-500 rounded-full flex items-center justify-center mx-auto">
          <Scale className="w-8 h-8 text-amber-500" />
        </div>
        <div className="space-y-2">
          <h3 className="text-lg font-bold text-white uppercase tracking-wider">{t("field_operations.no_active_projects")}</h3>
          <p className="text-xs text-stone-400 max-w-xs mx-auto leading-relaxed">
            {t("operations.field_operations_require_an_active_project_and_approved_database")}</p>
        </div>
        {onNavigateToWizard && (
          <button
            type="button"
            id="btn-field-empty-create"
            onClick={onNavigateToWizard}
            className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-black rounded-xl transition-all shadow-md inline-flex items-center gap-2"
          >
            <span>{t("field_operations.provision_project_btn")}</span>
          </button>
        )}
      </div>
    );
  }

  const handleNotification = (notif: { type: 'SUCCESS' | 'ERROR' | 'SECURITY'; message: string }) => {
    setNotification(notif);
    if (notif.type === 'SUCCESS') {
      setTimeout(() => setNotification(null), 6000);
    }
  };

  const isDriverRole = activeRole === 'DRIVER';
  const effectiveTab = isDriverRole ? 'DRIVER_VIEW' : activeTab;
  const configuredProject=projects.find(p=>p.projectId===selectedProjectId);
  const configured=Boolean(configuredProject?.operationalConfiguration);
  const canSupervise=navigationService.isFieldStationAuthorized('SUPERVISION',activeRole);

  return (
    <div className="space-y-6" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Top Field Workplace Control Header */}
      <div className="bg-stone-900 text-white rounded-2xl p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-amber-400">{t("field_operations.suite_title")}</span>
                <span className="text-stone-500">•</span>
                <span className="text-xs text-stone-300 font-mono">{t("field_operations.suite_title")}</span>
              </div>
              <h1 className="text-base sm:text-lg font-black text-white mt-0.5">
                {t("field_operations.subtitle")}
              </h1>
            </div>
          </div>

          {/* Quick Tab Switcher & Role Simulator Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Field Station Tabs — Hidden for DRIVER role */}
            {!isDriverRole && (
              <div className="flex flex-wrap bg-stone-800 p-1 rounded-xl border border-stone-700/60">
                {configured ? <>
                  <button type="button" aria-pressed={effectiveTab!=='SUPERVISION'} onClick={()=>setActiveTab('LOADING_STATION')} className="min-h-11 rounded-lg px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-emerald-400">{t('ui1.title')}</button>
                  {canSupervise&&<button type="button" aria-pressed={effectiveTab==='SUPERVISION'} onClick={()=>setActiveTab('SUPERVISION')} className="min-h-11 rounded-lg px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-emerald-400">{t('field_operations.supervision')}</button>}
                </> : <>
                <button
                  type="button"
                  onClick={() => setActiveTab('LOADING_STATION')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                    effectiveTab === 'LOADING_STATION'
                      ? 'bg-amber-500 text-stone-950 shadow-xs'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>{t("field_operations.loading_station_tab")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('UNLOADING_STATION')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                    effectiveTab === 'UNLOADING_STATION'
                      ? 'bg-amber-500 text-stone-950 shadow-xs'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>{t("field_operations.unloading_station_tab")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('SUPERVISION')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                    effectiveTab === 'SUPERVISION'
                      ? 'bg-amber-500 text-stone-950 shadow-xs'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>{t("field_operations.supervision")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('DRIVER_VIEW')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                    effectiveTab === 'DRIVER_VIEW'
                      ? 'bg-amber-500 text-stone-950 shadow-xs'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{t("field_operations.driver")}</span>
                </button>
                </>}
              </div>
            )}

            {/* Project Context Selector */}
            <div className="flex items-center gap-1.5 bg-stone-800 px-3 py-1.5 rounded-xl border border-stone-700/60 text-xs">
              <span className="text-stone-400 text-[11px]">{t("field_operations.active_project")}</span>
              <select
                id="select-field-active-project"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="bg-transparent text-white font-bold font-mono focus:outline-hidden text-xs cursor-pointer max-w-[160px]"
              >
                {projects.map((p) => (
                  <option key={p.projectId} value={p.projectId} className="bg-stone-800">
                    {p.nameAr}
                  </option>
                ))}
              </select>
            </div>

            {/* Offline Simulation Toggle */}
            <button
              type="button"
              onClick={toggleSimulatedOffline}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
                isSimulatedOffline
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-stone-800 text-stone-300 border-stone-700/60 hover:text-white'
              }`}
            >
              {isSimulatedOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              <span>{isSimulatedOffline ? t("field_operations.simulated_offline_active") : t("field_operations.simulate_offline")}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Global Notification Banner */}
      {notification && (
        <div className={`p-4 rounded-2xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 shadow-xs animate-fadeIn ${
          notification.type === 'SUCCESS'
            ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
            : notification.type === 'SECURITY'
            ? 'bg-amber-500/10 text-amber-300 border-amber-500/40'
            : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
        }`}>
          <div className="flex items-center gap-2.5">
            {notification.type === 'SUCCESS' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : notification.type === 'SECURITY' ? (
              <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
            )}
            <span>{notification.message}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="text-stone-400 hover:text-stone-700 text-xs px-2 py-1 rounded"
          >
            {t("shared.actions.close")}</button>
        </div>
      )}

      {/* Active Station View */}
      {configured && effectiveTab!=='DRIVER_VIEW' && (effectiveTab!=='SUPERVISION'||!canSupervise) ? (
        <AdaptiveOperationsView key={selectedProjectId} project={configuredProject!} authContext={currentAuthContext} onManageRoster={onManageFleet?()=>onManageFleet(selectedProjectId):undefined}/>
      ) : effectiveTab === 'LOADING_STATION' ? (
        <LoadingOperatorView
          authContext={currentAuthContext}
          onNotification={handleNotification}
        />
      ) : effectiveTab === 'UNLOADING_STATION' ? (
        <UnloadingOperatorView
          authContext={currentAuthContext}
          onNotification={handleNotification}
        />
      ) : effectiveTab === 'SUPERVISION' ? (
        <FieldSupervisionView
          authContext={currentAuthContext}
          onNotification={handleNotification}
          selectedProjectId={selectedProjectId}
        />
      ) : (
        <DriverView
          authContext={currentAuthContext}
        />
      )}
    </div>
  );
};

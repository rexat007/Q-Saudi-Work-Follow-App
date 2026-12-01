import { tripCommandErrorKey } from '../../i18n/tripCommandErrors';
import { statusLabel } from '../../ui/statusLabels';
import { tripNames } from '../../ui/tripNames';
import { operationalTripProjection } from '../../utils/operationalTripProjection';
import { filterProjectScope } from '../../utils/projectScope';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Truck, MapPin, Navigation, QrCode, WifiOff, ShieldAlert } from 'lucide-react';
import { AuthUserContext } from '../../types/common';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useI18n } from '../../i18n';
import { indexedDBService } from '../../services/offline/indexedDB.service';
import { outboxService } from '../../services/offline/outbox.service';
import { tripRepository } from '../../repositories/trip.repository';

export interface DriverViewProps {
  authContext: AuthUserContext;
}

export const DriverView: React.FC<DriverViewProps> = ({ authContext }) => {
  const { isOnline, isSimulatedOffline } = useOnlineStatus();
  const { t, isRTL, locale } = useI18n();

  const [actionError, setActionError] = useState('');
  const [storedActiveTrip, setActiveTrip] = useState<any | null>(null);

  const scopeKey = JSON.stringify([authContext.userId, authContext.linkedDriverId, authContext.role, [...(authContext.assignedProjectIds || [])].sort()]);
  const scopeRef = useRef(scopeKey); scopeRef.current = scopeKey;
  const activeTrip = storedActiveTrip && (Boolean(authContext.linkedDriverId) && storedActiveTrip.driverId === authContext.linkedDriverId) && filterProjectScope([storedActiveTrip], authContext).length ? storedActiveTrip : null;

  const refreshActiveTrip = useCallback(async () => {
    const requestedScope = scopeKey;
    try {
      if (isOnline && authContext?.assignedProjectIds && authContext.assignedProjectIds.length > 0) {
        for (const pId of authContext.assignedProjectIds) {
          const remoteTrips = await tripRepository.listActiveByProject(pId).catch(() => []);
          if (remoteTrips && remoteTrips.length > 0) {
            await indexedDBService.putMany('trips', remoteTrips.map(operationalTripProjection),authContext.userId).catch(() => {});
          }
        }
      }

      const all: any[] = filterProjectScope(await indexedDBService.getAll<any>('trips').catch(() => []), authContext);
      const driverActive = all.find(t => 
        (Boolean(authContext.linkedDriverId) && t.driverId === authContext.linkedDriverId) &&
        (t.status === 'LOADED' || t.status === 'IN_TRANSIT' || t.status === 'ARRIVED' || t.status === 'UNLOADING')
      );
      if (requestedScope === scopeRef.current) setActiveTrip(driverActive || null);
    } catch (e) {
      console.warn('[DriverView] Failed to refresh active trip:', e);
    }
  }, [authContext, isOnline]);

  useEffect(() => {
    let isMounted = true;
    const unsubs: (() => void)[] = [];

    const setupRealtime = async () => {
      if (!isOnline || !authContext?.assignedProjectIds || authContext.assignedProjectIds.length === 0) {
        await refreshActiveTrip();
        return;
      }

      // Realtime bounded to assigned projects
      authContext.assignedProjectIds.forEach(pId => {
        if (!pId || pId === 'ALL') return;
        const unsub = tripRepository.subscribeActiveByProject(pId, (data) => {
          if (!isMounted) return;
          const projected = data.map(operationalTripProjection);
          void indexedDBService.putMany('trips', projected,authContext.userId).catch(() => {});
          
          const driverActive = projected.find(t => 
            (Boolean(authContext.linkedDriverId) && t.driverId === authContext.linkedDriverId) &&
            (t.status === 'LOADED' || t.status === 'IN_TRANSIT' || t.status === 'ARRIVED' || t.status === 'UNLOADING')
          );
          if (driverActive) setActiveTrip(driverActive);
        });
        unsubs.push(unsub);
      });
    };

    setupRealtime();
    return () => {
      isMounted = false;
      unsubs.forEach(u => u());
    };
  }, [authContext, isOnline, refreshActiveTrip]);

  // Role Guard
  if (authContext.role !== 'DRIVER') {
    return (
      <div className="bg-rose-500/10 border border-rose-500/30 p-6 rounded-2xl flex flex-col items-center justify-center text-center">
        <ShieldAlert className="w-12 h-12 text-rose-500 mb-4" />
        <h2 className="text-xl font-bold text-rose-300 mb-2">{t("driver.unauthorized_title")}</h2>
        <p className="text-sm text-rose-400 mb-4">
          {t("operations.this_interface_is_for_drivers_only_your_role_does")}{t(`navigation.roles.${String(authContext.role).toLowerCase()}`)}.
        </p>
      </div>
    );
  }

  const handleRecordArrival = async () => {
    if (!activeTrip) return;
    setActionError('');
    try {
      const now = new Date().toISOString();
      const updatedTrip = {
        ...activeTrip,
        status: 'ARRIVED',
        arrivedAt: now,
        updatedAt: now,
        updatedBy: authContext.userId,
      };

      await indexedDBService.put('trips', { ...updatedTrip, syncStatus: 'PENDING' },authContext.userId);

      const arrival=await outboxService.queueOperation({
        projectId: activeTrip.projectId,
        userId: authContext.userId,
        operationType: 'UPDATE_TRIP_STATUS',
        payload: {
          tripId: activeTrip.tripId,
          status: 'AT_DESTINATION',
          arrivedAt: now,
          timestamp: now,
          actorId: authContext.userId,
          actorName: authContext.displayName || 'السائق',
          actorRole: 'DRIVER',
        },
      });

      if (isOnline && !isSimulatedOffline) {
        await outboxService.syncAll(false);
        setActiveTrip(await outboxService.acknowledgedTrip(arrival.operationId,activeTrip.projectId));
      }else{
        setActiveTrip(updatedTrip);
      }
    } catch (e: any) {
      setActionError(tripCommandErrorKey(e.message || '') || 'trip_commands.errors.failed');
      console.warn('Failed to record arrival:', e);
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-4 pb-12" dir={isRTL ? 'rtl' : 'ltr'}>
      {actionError && <p role="alert">{t(actionError)}</p>}
      {/* Offline Indicator */}
      {(!isOnline || isSimulatedOffline) && (
        <div className="bg-amber-500/15 text-amber-300 px-4 py-2 rounded-xl flex items-center justify-between text-xs font-bold border border-amber-500/40">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4" />
            <span>{t("field_operations.simulated_offline_active")}</span>
          </div>
          <span className="text-amber-300">{t("operations.offline_mode")}</span>
        </div>
      )}

      {/* Driver Header */}
      <div className="bg-stone-900 text-white p-5 rounded-2xl shadow-sm">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-full bg-stone-800 flex items-center justify-center border border-stone-700">
            <Truck className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-sm font-bold">{authContext.displayName || t("driver.field_driver")}</h2>
          </div>
        </div>
      </div>

      {/* Current Trip */}
      {!activeTrip ? (
        <div className="bg-stone-900 p-8 rounded-2xl shadow-sm border border-stone-800 text-center space-y-3">
          <Truck className="w-12 h-12 text-stone-300 mx-auto" />
          <h3 className="text-base font-bold text-stone-50">{t("driver.no_active_trip_title")}</h3>
          <p className="text-xs text-stone-400 max-w-xs mx-auto">
            {t("driver.no_active_trip_desc")}</p>
        </div>
      ) : (
        <>
          <div className="bg-stone-900 p-5 rounded-2xl shadow-sm border border-stone-800">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-stone-50 flex items-center gap-2">
                <Navigation className="w-4 h-4 text-amber-400" />
                <span>{t("driver.current_trip_title")}</span>
              </h3>
              <span className="bg-sky-500/15 text-sky-300 text-[10px] font-bold px-2 py-1 rounded border border-sky-500/30">
                {activeTrip.status === 'IN_TRANSIT' ? t("driver.status_in_transit") : statusLabel('trip', activeTrip.status, locale).text}
              </span>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between bg-stone-950/60 p-3 rounded-xl border border-stone-800">
                <div>
                  <div className="text-[10px] text-stone-400 mb-0.5">{t("driver.trip_ticket_no")}</div>
                  <div className="text-sm font-bold text-stone-50 font-mono">{activeTrip.tripSerial || activeTrip.tripId}</div>
                </div>
                <div className="text-left font-mono text-xs font-bold text-stone-300">
                  {activeTrip.ticketId || '-'}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-stone-400 mb-0.5">{t("entityResolution.labels.carrier_3")}</div>
                  <div className="font-bold text-stone-50">{tripNames(activeTrip).carrier}</div>
                </div>
                <div>
                  <div className="text-stone-400 mb-0.5">{t("legacyMigration.labels.truck_2")}</div>
                  <div className="font-bold text-stone-50">{tripNames(activeTrip).truck}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-stone-400 mb-0.5">{t("field_operations.loaded_material")}</div>
                  <div className="font-bold text-stone-50">{tripNames(activeTrip).material} ({activeTrip.operationalSnapshot ? activeTrip.operationalWeights?.loadingEffectiveWeight!=null ? <>{activeTrip.operationalWeights.loadingEffectiveWeight} {t('shared.units.ton')} · {t(`op.${activeTrip.operationalWeights.loadingWeightBasis}`)}</> : t('op.UNAVAILABLE') : <>{(activeTrip.netWeight || 0).toLocaleString()} {t("operations.kg")}</>}</div>
                </div>
              </div>

              <div className="relative pr-4 border-r-2 border-stone-800 space-y-4 py-2">
                <div className="relative">
                  <div className="absolute -right-[21px] top-1 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white shadow-xs" />
                  <div className="text-[10px] text-stone-400 mb-0.5">{t("driver.origin_loaded")}</div>
                  <div className="text-xs font-bold text-stone-50">{t("driver.loading_station")}</div>
                </div>
                <div className="relative">
                  <div className="absolute -right-[21px] top-1 w-3 h-3 rounded-full bg-stone-600 border-2 border-white shadow-xs" />
                  <div className="text-[10px] text-stone-400 mb-0.5">{t("driver.destination_heading")}</div>
                  <div className="text-xs font-bold text-stone-50">{activeTrip.projectId || t("driver.project_site")}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Arrival / Trip Status Action */}
          {activeTrip.status === 'IN_TRANSIT' && (
            <button 
              onClick={handleRecordArrival}
              className="w-full bg-amber-500 text-white font-bold py-3.5 rounded-xl shadow-xs flex items-center justify-center gap-2 hover:bg-amber-400 transition-colors"
            >
              <MapPin className="w-5 h-5" />
              <span>{t("driver.record_arrival")}</span>
            </button>
          )}

          {/* QR Waybill */}
          <div className="bg-stone-900 p-5 rounded-2xl shadow-sm border border-stone-800 flex flex-col items-center justify-center text-center">
            <QrCode className="w-32 h-32 text-stone-50 mb-3" />
            <h3 className="text-sm font-bold text-stone-50 mb-1">{t("driver.qr_waybill_title")}</h3>
            <p className="text-xs text-stone-400">
              {t("driver.qr_waybill_desc")}</p>
          </div>
        </>
      )}
    </div>
  );
};

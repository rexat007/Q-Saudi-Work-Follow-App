/**
 * Human names for a trip's parties. Opaque IDs (CAR-/TRK-/DRV-/MAT-<hex>) stay in the data
 * and are never shown; when no snapshot name exists we show a short tail instead.
 */
type Named = {nameAr?: string; companyNameAr?: string; plateNumberAr?: string; fullNameAr?: string; code?: string} | null | undefined;

export function shortId(id?: string | null): string {
  if (!id) return '—';
  const m = /^([A-Z]{2,5})-([0-9A-Za-z]{10,})$/.exec(id);
  return m ? `${m[1]}…${m[2].slice(-4)}` : id;
}

export interface TripLike {
  carrierId?: string | null; truckId?: string | null; driverId?: string | null; materialId?: string | null;
  carrierSnapshot?: Named; truckSnapshot?: Named; driverSnapshot?: Named; materialSnapshot?: Named;
  entitySnapshots?: {carrier?: Named; truck?: Named; driver?: Named; material?: Named} | null;
}

export function tripNames(trip: TripLike) {
  const e = trip.entitySnapshots || {};
  return {
    carrier: e.carrier?.companyNameAr || trip.carrierSnapshot?.companyNameAr || shortId(trip.carrierId),
    truck: e.truck?.plateNumberAr || trip.truckSnapshot?.plateNumberAr || shortId(trip.truckId),
    driver: e.driver?.fullNameAr || trip.driverSnapshot?.fullNameAr || shortId(trip.driverId),
    material: e.material?.nameAr || trip.materialSnapshot?.nameAr || shortId(trip.materialId),
  };
}

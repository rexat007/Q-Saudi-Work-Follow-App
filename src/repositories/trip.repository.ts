import { sanitizeUndefined } from '../utils/sanitize';
import { decodeTrip } from '../utils/persistenceBoundary';
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  getDocsFromServer,
  setDoc, 
  updateDoc, 
  serverTimestamp, 
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  Transaction,
  documentId,
  startAfter,
  Timestamp,
  type QueryConstraint
} from 'firebase/firestore';
import { syncReportTrips, indexedDbReportTripStore, type ReportTripDoc } from './reportTripSync';
import { db, auth } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errors';
import { TripEntity, TripStatus } from '../types/entities';

import { ACTIVE_TRIP_STATUSES } from '../types/activeTrips';
import { subscribeActiveTripFeed } from '../services/activeTripFeedClient';
export { ACTIVE_TRIP_STATUSES };

export const REPORT_CACHE_TTL_MS = 5 * 60 * 1000;
const reportReadCache = new Map<string, { at: number; trips: TripEntity[] }>();
const REPORT_PAGE = 500, REPORT_MAX_ROWS = 50000;

/** Device storage keeps Firestore Timestamps as tagged values and restores them before decoding. */
function encodeStored(value: any): any {
  if (value instanceof Timestamp) return { __fsTimestamp: [value.seconds, value.nanoseconds] };
  if (Array.isArray(value)) return value.map(encodeStored);
  if (value && typeof value === 'object' && !(value instanceof Date)) { const out: any = {}; for (const [k, v] of Object.entries(value)) out[k] = encodeStored(v); return out; }
  return value;
}
function decodeStored(value: any): any {
  if (Array.isArray(value)) return value.map(decodeStored);
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    if (Array.isArray(value.__fsTimestamp) && Object.keys(value).length === 1) return new Timestamp(value.__fsTimestamp[0], value.__fsTimestamp[1]);
    const out: any = {}; for (const [k, v] of Object.entries(value)) out[k] = decodeStored(v); return out;
  }
  return value;
}

export class TripRepository {
  /** Complete bounded report read; reaching the safety bound is an error, never
   * an apparently complete truncated export. Each page remains Rules-authorized. */
  /** Report read reused for REPORT_CACHE_TTL_MS so opening a report, switching report
   * type or navigating back does not re-read every trip from the server. `force`
   * (the "reload source" button) always reads fresh. Keyed by principal + project. */
  async listCompleteByProjectCached(projectId: string, options: { force?: boolean } = {}): Promise<{ trips: TripEntity[]; readAt: string }> {
    const principal = auth.currentUser?.uid;
    if (!principal) throw new Error('UNAUTHENTICATED');
    const key = `${principal}:${projectId}`, hit = reportReadCache.get(key);
    if (!options.force && hit && Date.now() - hit.at < REPORT_CACHE_TTL_MS) return { trips: hit.trips, readAt: new Date(hit.at).toISOString() };
    const at = Date.now(), trips = await this.listReportTrips(projectId);
    if (auth.currentUser?.uid !== principal) throw new Error('AUTH_CONTEXT_CHANGED');
    for (const k of reportReadCache.keys()) if (!k.startsWith(`${principal}:`)) reportReadCache.delete(k);
    reportReadCache.set(key, { at, trips });
    return { trips, readAt: new Date(at).toISOString() };
  }

  /** Report trips from the device copy plus the trips changed since it was taken
   * (see reportTripSync). Falls back to a complete read when no usable copy exists. */
  async listReportTrips(projectId: string): Promise<TripEntity[]> {
    const principal = auth.currentUser?.uid;
    if (!principal) throw new Error('UNAUTHENTICATED');
    const trips = collection(db, 'projects', projectId, 'trips');
    const pages = async (build: (cursor: any) => QueryConstraint[]): Promise<ReportTripDoc[]> => {
      const rows: ReportTripDoc[] = []; let cursor: any;
      for (;;) {
        if (auth.currentUser?.uid !== principal) throw new Error('AUTH_CONTEXT_CHANGED');
        const snapshot = await getDocsFromServer(query(trips, ...build(cursor)));
        if (rows.length + snapshot.docs.length > REPORT_MAX_ROWS) throw new Error('REPORT_DATASET_LIMIT');
        rows.push(...snapshot.docs.map(d => ({ id: d.id, data: encodeStored(d.data()) })));
        if (snapshot.docs.length < REPORT_PAGE) return rows;
        cursor = snapshot.docs.at(-1);
      }
    };
    void indexedDbReportTripStore.keepOnly(`${principal}|`);
    const result = await syncReportTrips(`${principal}|${projectId}`, {
      fetchAll: () => pages(cursor => [orderBy(documentId()), limit(REPORT_PAGE), ...(cursor ? [startAfter(cursor)] : [])]),
      fetchChangedSince: since => pages(cursor => [where('updatedAt', '>=', since), orderBy('updatedAt'), limit(REPORT_PAGE), ...(cursor ? [startAfter(cursor)] : [])]),
      load: key => indexedDbReportTripStore.load(key),
      save: (key, snapshot) => indexedDbReportTripStore.save(key, snapshot),
      now: () => Date.now(),
    });
    if (auth.currentUser?.uid !== principal) throw new Error('AUTH_CONTEXT_CHANGED');
    if (result.docs.length > REPORT_MAX_ROWS) throw new Error('REPORT_DATASET_LIMIT');
    return result.docs.map(d => decodeTrip<TripEntity>(decodeStored(d.data), d.id, projectId));
  }

  async listCompleteByProject(projectId: string, maxRows = 50000): Promise<TripEntity[]> {
    const principal = auth.currentUser?.uid;
    if (!principal) throw new Error('UNAUTHENTICATED');
    if (!Number.isSafeInteger(maxRows) || maxRows < 1 || maxRows > 50000) throw new Error('INVALID_REPORT_BOUND');
    const rows: TripEntity[] = []; let cursor: any;
    for (;;) {
      if (auth.currentUser?.uid !== principal) throw new Error('AUTH_CONTEXT_CHANGED');
      const constraints = [orderBy(documentId()), limit(500), ...(cursor ? [startAfter(cursor)] : [])];
      const snapshot = await getDocsFromServer(query(collection(db, 'projects', projectId, 'trips'), ...constraints));
      if (auth.currentUser?.uid !== principal) throw new Error('AUTH_CONTEXT_CHANGED');
      if (rows.length + snapshot.docs.length > maxRows) throw new Error('REPORT_DATASET_LIMIT');
      rows.push(...snapshot.docs.map(d => decodeTrip<TripEntity>(d.data(), d.id, projectId)));
      if (snapshot.docs.length < 500) return rows;
      cursor = snapshot.docs.at(-1);
    }
  }
  private getPath(projectId: string, tripId?: string): string {
    return tripId ? `projects/${projectId}/trips/${tripId}` : `projects/${projectId}/trips`;
  }

  async findById(projectId: string, tripId: string): Promise<TripEntity | null> {
    const path = this.getPath(projectId, tripId);
    if (!auth.currentUser) {
      return null;
    }
    try {
      const snap = await getDoc(doc(db, 'projects', projectId, 'trips', tripId));
      if (!snap.exists()) return null;
      return decodeTrip<TripEntity>(snap.data(), tripId, projectId);
    } catch (error) {
      if ((error as any)?.code === 'PERSISTENCE_BOUNDARY_INVALID') throw error;
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  async listByProject(projectId: string, maxLimit = 100): Promise<TripEntity[]> {
    const path = this.getPath(projectId);
    if (!auth.currentUser) {
      return [];
    }
    try {
      const q = query(
        collection(db, 'projects', projectId, 'trips'),
        orderBy('createdAt', 'desc'),
        limit(maxLimit)
      );
      const snap = await getDocs(q);
      return snap.docs.map(d => decodeTrip<TripEntity>(d.data(), d.id, projectId));
    } catch (error) {
      if ((error as any)?.code === 'PERSISTENCE_BOUNDARY_INVALID') throw error;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async listByStatus(projectId: string, status: TripStatus): Promise<TripEntity[]> {
    const path = this.getPath(projectId);
    if (!auth.currentUser) {
      return [];
    }
    try {
      const q = query(
        collection(db, 'projects', projectId, 'trips'),
        where('status', '==', status)
      );
      const snap = await getDocs(q);
      return snap.docs.map(d => decodeTrip<TripEntity>(d.data(), d.id, projectId));
    } catch (error) {
      if ((error as any)?.code === 'PERSISTENCE_BOUNDARY_INVALID') throw error;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async create(
    trip: Omit<TripEntity, 'createdAt' | 'updatedAt'> & { createdBy: string; updatedBy: string },
    transaction?: Transaction
  ): Promise<void> {
    throw new Error('TRIP_COMMAND_REQUIRED');
  }

  async update(
    projectId: string, 
    tripId: string, 
    updates: Partial<TripEntity>, 
    updatedBy: string,
    transaction?: Transaction
  ): Promise<void> {
    throw new Error('TRIP_COMMAND_REQUIRED');
  }

  async findByTripNumber(projectId: string, tripNumber: string): Promise<TripEntity | null> {
    const path = this.getPath(projectId);
    if (!auth.currentUser) return null;
    try {
      const q = query(
        collection(db, 'projects', projectId, 'trips'),
        where('tripNumber', '==', tripNumber),
        limit(1)
      );
      const snap = await getDocs(q);
      if (snap.empty) return null;
      return decodeTrip<TripEntity>(snap.docs[0].data(), snap.docs[0].id, projectId);
    } catch (error) {
      if ((error as any)?.code === 'PERSISTENCE_BOUNDARY_INVALID') throw error;
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  /** Active trips only (bounded by status), instead of every trip in the project. */
  async listActiveByProject(projectId: string): Promise<TripEntity[]> {
    const path = this.getPath(projectId);
    if (!auth.currentUser) return [];
    try {
      const snap = await getDocs(query(collection(db, 'projects', projectId, 'trips'), where('status', 'in', [...ACTIVE_TRIP_STATUSES])));
      return snap.docs.map(d => decodeTrip<TripEntity>(d.data(), d.id, projectId));
    } catch (error) {
      if ((error as any)?.code === 'PERSISTENCE_BOUNDARY_INVALID') throw error;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  /** Active trips only (completed/cancelled history is not re-read), served by the server feed. */
  subscribeActiveByProject(
    projectId: string,
    onData: (trips: TripEntity[]) => void,
    onError?: (error: Error) => void
  ) {
    const listen = () => this.subscribeQuery(projectId, [where('status', 'in', [...ACTIVE_TRIP_STATUSES])], onData, onError);
    const principal = auth.currentUser?.uid;
    if (!principal || typeof window === 'undefined') return listen();
    // One server listener per project serves every device (see activeTripFeed.server.ts).
    return subscribeActiveTripFeed({
      projectId, principal,
      currentPrincipal: () => auth.currentUser?.uid,
      getToken: async () => auth.currentUser?.getIdToken(),
      onRows: rows => onData(rows.map(row => decodeTrip<TripEntity>(decodeStored(row.data), row.id, projectId))),
      fallback: listen,
    });
  }

  /** Realtime listener on the most recently updated completed trips (bounded).
   * Uses composite index trips(status ASC, updatedAt DESC) from firestore.indexes.json. */
  subscribeRecentCompletedByProject(
    projectId: string,
    onData: (trips: TripEntity[]) => void,
    onError?: (error: Error) => void,
    maxRows = 200,
    sinceIso?: string
  ) {
    // `sinceIso` (e.g. start of today) keeps the listener to trips completed since then.
    return this.subscribeQuery(projectId, [where('status', '==', 'COMPLETED'), ...(sinceIso ? [where('updatedAt', '>=', sinceIso)] : []), orderBy('updatedAt', 'desc'), limit(maxRows)], onData, onError);
  }

  private subscribeQuery(
    projectId: string,
    constraints: QueryConstraint[],
    onData: (trips: TripEntity[]) => void,
    onError?: (error: Error) => void
  ) {
    const principal = auth.currentUser?.uid;
    if (!principal) {
      onError?.(new Error('UNAUTHENTICATED'));
      return () => {};
    }
    const path = this.getPath(projectId);
    return onSnapshot(
      query(collection(db, 'projects', projectId, 'trips'), ...constraints),
      (snapshot) => {
        if (auth.currentUser?.uid !== principal) return;
        onData(snapshot.docs.map(d => decodeTrip<TripEntity>(d.data(), d.id, projectId)));
      },
      (error) => {
        if (auth.currentUser?.uid !== principal) return;
        if (onError) onError(error);
        else handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  }

  subscribeByProject(
    projectId: string, 
    onData: (trips: TripEntity[]) => void,
    onError?: (error: Error) => void
  ) {
    const principal=auth.currentUser?.uid;
    if (!principal) {
      onError?.(new Error('UNAUTHENTICATED'));
      return () => {};
    }
    const path = this.getPath(projectId);
    return onSnapshot(
      collection(db, 'projects', projectId, 'trips'),
      (snapshot) => {
        if(auth.currentUser?.uid!==principal)return;
        onData(snapshot.docs.map(d => decodeTrip<TripEntity>(d.data(), d.id, projectId)));
      },
      (error) => {
        if(auth.currentUser?.uid!==principal)return;
        if (onError) {
          onError(error);
        } else handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  }
}

export const tripRepository = new TripRepository();

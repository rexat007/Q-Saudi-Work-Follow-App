/**
 * Report trip sync: keeps the trips of a project on the device and, on each report
 * open, reads only the trips whose `updatedAt` moved since the last read, instead of
 * every trip of the project.
 *
 * Every trip write is a server command that stamps `updatedAt` with the server's
 * ISO time (Firestore rules deny client trip writes and trips are never deleted).
 * The next read asks for `updatedAt >= newest seen - overlap`, so a write that
 * committed slightly out of order is still picked up. A full read is done when no
 * device copy exists, it is in an older format, or it is older than FULL_RESYNC_MS.
 */
export interface ReportTripDoc { id: string; data: any }
export interface ReportTripSnapshot { version: number; docs: Record<string, any>; newestUpdatedAt: string | null; fullReadAt: number; syncedAt: number }
export interface ReportTripSyncPorts {
  fetchAll(): Promise<ReportTripDoc[]>;
  fetchChangedSince(isoTime: string): Promise<ReportTripDoc[]>;
  load(key: string): Promise<ReportTripSnapshot | null>;
  save(key: string, snapshot: ReportTripSnapshot): Promise<void>;
  now(): number;
}
export const REPORT_TRIP_SNAPSHOT_VERSION = 1;
export const REPORT_SYNC_OVERLAP_MS = 2 * 60 * 1000;
export const FULL_RESYNC_MS = 7 * 24 * 60 * 60 * 1000;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

function newest(docs: Iterable<any>, start: string | null) {
  let value = start;
  for (const data of docs) { const at = data?.updatedAt; if (typeof at === 'string' && ISO.test(at) && (!value || at > value)) value = at; }
  return value;
}

export async function syncReportTrips(key: string, ports: ReportTripSyncPorts): Promise<{ docs: ReportTripDoc[]; mode: 'FULL' | 'DELTA'; fetched: number }> {
  const now = ports.now();
  let stored: ReportTripSnapshot | null = null;
  try { stored = await ports.load(key); } catch { stored = null; }
  const usable = stored && stored.version === REPORT_TRIP_SNAPSHOT_VERSION && stored.newestUpdatedAt && ISO.test(stored.newestUpdatedAt) && now - stored.fullReadAt < FULL_RESYNC_MS && stored.docs && typeof stored.docs === 'object';
  let snapshot: ReportTripSnapshot, mode: 'FULL' | 'DELTA', fetched: number;
  if (usable) {
    const since = new Date(Date.parse(stored!.newestUpdatedAt!) - REPORT_SYNC_OVERLAP_MS).toISOString();
    const changed = await ports.fetchChangedSince(since);
    const docs = { ...stored!.docs };
    for (const doc of changed) docs[doc.id] = doc.data;
    snapshot = { ...stored!, docs, newestUpdatedAt: newest(changed.map(d => d.data), stored!.newestUpdatedAt), syncedAt: now };
    mode = 'DELTA'; fetched = changed.length;
  } else {
    const all = await ports.fetchAll();
    const docs: Record<string, any> = {};
    for (const doc of all) docs[doc.id] = doc.data;
    snapshot = { version: REPORT_TRIP_SNAPSHOT_VERSION, docs, newestUpdatedAt: newest(Object.values(docs), null), fullReadAt: now, syncedAt: now };
    mode = 'FULL'; fetched = all.length;
  }
  try { await ports.save(key, snapshot); } catch { /* device storage is an optimisation only */ }
  const docs = Object.entries(snapshot.docs).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([id, data]) => ({ id, data }));
  return { docs, mode, fetched };
}

/** IndexedDB port. Missing or blocked storage degrades to a full read each session. */
const DB_NAME = 'qsa-report-trips', STORE = 'snapshots';
function openStore(): Promise<IDBDatabase | null> {
  return new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
}
export const indexedDbReportTripStore = {
  async load(key: string): Promise<ReportTripSnapshot | null> {
    const db = await openStore(); if (!db) return null;
    return new Promise(resolve => { try { const r = db.transaction(STORE, 'readonly').objectStore(STORE).get(key); r.onsuccess = () => resolve(r.result || null); r.onerror = () => resolve(null); } catch { resolve(null); } });
  },
  async save(key: string, snapshot: ReportTripSnapshot): Promise<void> {
    const db = await openStore(); if (!db) return;
    await new Promise<void>(resolve => { try { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(snapshot, key); tx.oncomplete = () => resolve(); tx.onerror = () => resolve(); tx.onabort = () => resolve(); } catch { resolve(); } });
  },
  /** Removes other accounts' copies from this device. */
  async keepOnly(prefix: string): Promise<void> {
    const db = await openStore(); if (!db) return;
    await new Promise<void>(resolve => { try { const tx = db.transaction(STORE, 'readwrite'), store = tx.objectStore(STORE), r = store.getAllKeys(); r.onsuccess = () => { for (const k of r.result) if (!String(k).startsWith(prefix)) store.delete(k); }; tx.oncomplete = () => resolve(); tx.onerror = () => resolve(); tx.onabort = () => resolve(); } catch { resolve(); } });
  },
};

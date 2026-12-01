import { randomUUID } from 'node:crypto';
import { ACTIVE_TRIP_STATUSES, TIMESTAMP_TAG } from '../types/activeTrips';

/**
 * Active trip feed (server memory).
 *
 * Why: every open field screen kept its own Firestore listener on the project's
 * active trips, so each trip change was read once per open device, and every
 * reconnect re-read all active trips. The server now keeps ONE listener per project
 * and devices ask the server for the list. Firestore reads become one per change for
 * the whole project, whatever the number of devices.
 *
 * A listener that nobody asked for during FEED_IDLE_MS is closed. A listener error
 * drops the project so the next request starts a fresh listener.
 */
export const FEED_IDLE_MS = 15 * 60 * 1000;
export const FEED_FIRST_SNAPSHOT_MS = 15_000;

interface Entry { instance: string; docs: Map<string, any>; version: number; ready: Promise<void>; unsubscribe: () => void; lastAccess: number }
export interface ActiveTripFeedResponse { projectId: string; token: string; unchanged?: true; trips?: { id: string; data: any }[] }

/** Plain JSON copy; Firestore Timestamps become tagged [seconds, nanoseconds]. */
export function encodeFeedValue(value: any): any {
  if (value && typeof value === 'object' && typeof value.toDate === 'function' && typeof value.seconds === 'number' && typeof value.nanoseconds === 'number') return { [TIMESTAMP_TAG]: [value.seconds, value.nanoseconds] };
  if (Array.isArray(value)) return value.map(encodeFeedValue);
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === 'object') { const out: any = {}; for (const [k, v] of Object.entries(value)) out[k] = encodeFeedValue(v); return out; }
  return value;
}

export class ActiveTripFeed {
  private entries = new Map<string, Entry>();
  readonly stats = { listenersStarted: 0, changesReceived: 0 };
  constructor(private database: any, private now: () => number = () => Date.now()) {}

  private sweep() {
    const now = this.now();
    for (const [projectId, entry] of this.entries) if (now - entry.lastAccess > FEED_IDLE_MS) { this.entries.delete(projectId); try { entry.unsubscribe(); } catch { /* already closed */ } }
  }

  private start(projectId: string): Entry {
    const entry: Entry = { instance: randomUUID().slice(0, 8), docs: new Map(), version: 0, ready: Promise.resolve(), unsubscribe: () => {}, lastAccess: this.now() };
    this.entries.set(projectId, entry);
    this.stats.listenersStarted += 1;
    entry.ready = new Promise<void>((resolve, reject) => {
      let first = true;
      const fail = (error: any) => {
        if (this.entries.get(projectId) === entry) this.entries.delete(projectId);
        try { entry.unsubscribe(); } catch { /* closed */ }
        if (first) { first = false; reject(error); }
      };
      const timer = setTimeout(() => fail(Object.assign(new Error('ACTIVE_TRIP_FEED_TIMEOUT'), { code: 'ACTIVE_TRIP_FEED_UNAVAILABLE' })), FEED_FIRST_SNAPSHOT_MS);
      (timer as any).unref?.();
      try {
        entry.unsubscribe = this.database.collection('projects').doc(projectId).collection('trips')
          .where('status', 'in', [...ACTIVE_TRIP_STATUSES])
          .onSnapshot((snapshot: any) => {
            for (const change of snapshot.docChanges()) {
              if (change.type === 'removed') entry.docs.delete(change.doc.id);
              else entry.docs.set(change.doc.id, change.doc.data());
              this.stats.changesReceived += 1;
            }
            entry.version += 1;
            if (first) { first = false; clearTimeout(timer); resolve(); }
          }, (error: any) => { clearTimeout(timer); fail(error); });
      } catch (error) { clearTimeout(timer); fail(error); }
    });
    return entry;
  }

  /** Current active trips of a project. `since` is the token of the caller's last copy. */
  async read(projectId: string, since?: string): Promise<ActiveTripFeedResponse> {
    if (typeof projectId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(projectId) || projectId === 'ALL') throw Object.assign(new Error('INVALID_PROJECT'), { code: 'INVALID_PROJECT' });
    this.sweep();
    const entry = this.entries.get(projectId) || this.start(projectId);
    entry.lastAccess = this.now();
    await entry.ready;
    const token = `${entry.instance}:${entry.version}`;
    if (since && since === token) return { projectId, token, unchanged: true };
    const trips = [...entry.docs].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([id, data]) => ({ id, data: encodeFeedValue(data) }));
    return { projectId, token, trips };
  }

  close() { for (const entry of this.entries.values()) { try { entry.unsubscribe(); } catch { /* closed */ } } this.entries.clear(); }
}

const feeds = new WeakMap<object, ActiveTripFeed>();
export function activeTripFeedFor(database: any): ActiveTripFeed {
  let feed = feeds.get(database);
  if (!feed) { feed = new ActiveTripFeed(database); feeds.set(database, feed); }
  return feed;
}

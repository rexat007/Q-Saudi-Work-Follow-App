/**
 * Foundation read mirror (server memory).
 *
 * Why: the project foundation (memberships, affiliations, assignments, allocations,
 * pricing rules and the global driver/truck/carrier/material identities) was re-read
 * from Firestore on every screen open, about 15 documents and queries per truck.
 * These documents change rarely and only through this server (Firestore rules deny
 * client writes), so the server keeps them in memory and re-reads only what changed.
 *
 * Correctness: every committed server write to a mirrored path also increments a
 * revision document in the same atomic commit (see foundationRevisionHook). A read
 * first reads the revision documents inside its own transaction. If they equal the
 * revisions this process knows (it saw every bump it made and invalidated those
 * paths), the mirror equals the database at that transaction snapshot. Otherwise the
 * mirror for that scope is discarded and rebuilt from the transaction. The derived
 * views are always recomputed per request from the mirrored documents, so time-based
 * rules (effective dates) are evaluated with the current clock.
 */

export const FOUNDATION_PROJECT_COLLECTIONS = new Set([
  'driver_memberships', 'truck_memberships', 'carrier_memberships', 'material_memberships',
  'driver_carrier_affiliations', 'truck_carrier_affiliations',
  'driver_truck_assignments', 'driver_active_assignments', 'truck_active_assignments',
  'truck_material_allocations', 'truck_active_material_allocations',
  'pricing_rules', 'pricingRules', 'materials', 'carriers',
]);
export const FOUNDATION_GLOBAL_COLLECTIONS = new Set(['drivers', 'trucks', 'carriers', 'materials']);
export const READ_MODEL_META = 'read_model_meta';
export const GLOBAL_REVISION_PATH = `${READ_MODEL_META}/foundation_global`;
export const projectRevisionPath = (projectId: string) => `projects/${projectId}/${READ_MODEL_META}/foundation`;

export type WriteScope = { kind: 'PROJECT'; projectId: string } | { kind: 'GLOBAL' };

/** Which revision a written document path belongs to, if any. */
export function classifyFoundationPath(path: string): WriteScope | null {
  const s = String(path || '').split('/').filter(Boolean);
  if (s.length === 4 && s[0] === 'projects' && FOUNDATION_PROJECT_COLLECTIONS.has(s[2])) return { kind: 'PROJECT', projectId: s[1] };
  if (s.length === 2 && FOUNDATION_GLOBAL_COLLECTIONS.has(s[0])) return { kind: 'GLOBAL' };
  return null;
}
export const revisionPathFor = (scope: WriteScope) => scope.kind === 'GLOBAL' ? GLOBAL_REVISION_PATH : projectRevisionPath(scope.projectId);

/** Unique revision documents that a set of written paths must bump. */
export function revisionTargets(paths: string[]): string[] {
  const out = new Set<string>();
  for (const p of paths) { const scope = classifyFoundationPath(p); if (scope) out.add(revisionPathFor(scope)); }
  return [...out];
}

type Described =
  | { kind: 'doc'; path: string }
  | { kind: 'query'; collectionPath: string; equals: [string, unknown][] }
  | { kind: 'other' };

/** Reads both the Admin SDK reference shape and the test command database shape. */
export function describeRef(ref: any): Described {
  try {
    if (!ref || typeof ref !== 'object') return { kind: 'other' };
    const options = ref._queryOptions;
    if (options) {
      if (options.allDescendants || options.limit !== undefined || options.offset !== undefined || options.fieldOrders?.length || options.startAt || options.endAt || options.projection || options.kindless) return { kind: 'other' };
      const parent = options.parentPath?.relativeName ?? '';
      const equals: [string, unknown][] = [];
      for (const f of options.filters || []) {
        const field = f?.field?.formattedName;
        if (f?.op !== 'EQUAL' || typeof field !== 'string' || field.includes('.') || field.includes('`')) return { kind: 'other' };
        const v = f.value;
        if (v !== null && typeof v === 'object') return { kind: 'other' };
        equals.push([field, v]);
      }
      return { kind: 'query', collectionPath: parent ? `${parent}/${options.collectionId}` : options.collectionId, equals };
    }
    if (typeof ref.path !== 'string') return { kind: 'other' };
    const segments = ref.path.split('/').filter(Boolean);
    if (Array.isArray(ref.filters)) {
      // Test command database: collection paths have odd segment counts.
      if (segments.length % 2 === 0) return ref.filters.length ? { kind: 'other' } : { kind: 'doc', path: ref.path };
      if ((ref.max !== undefined && ref.max !== Infinity) || ref.ordered || ref.after) return { kind: 'other' };
      return { kind: 'query', collectionPath: ref.path, equals: ref.filters.map(([f, v]: [string, unknown]) => [f, v]) };
    }
    if (segments.length % 2 === 0 && typeof ref.id === 'string' && ref.constructor?.name === 'DocumentReference') return { kind: 'doc', path: ref.path };
    return { kind: 'other' };
  } catch { return { kind: 'other' }; }
}

/** Plain objects and arrays are copied; class instances (Timestamp, GeoPoint) are kept. */
function copy<T>(value: T): T {
  if (Array.isArray(value)) return value.map(copy) as any;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: any = {};
    for (const [k, v] of Object.entries(value as any)) out[k] = copy(v);
    return out;
  }
  return value;
}
const docSnap = (path: string, data: any) => ({ id: path.split('/').at(-1)!, exists: data !== undefined && data !== null, data: () => (data === undefined || data === null ? undefined : copy(data)) });
const querySnap = (docs: any[]) => ({ docs, empty: docs.length === 0, size: docs.length, forEach: (fn: (d: any) => void) => docs.forEach(fn) });

interface Scope {
  revision: number | null;
  generation: number;
  docs: Map<string, any>; // path -> data (null = known missing)
  complete: Set<string>; // fully loaded collection paths
  dirty: Set<string>; // paths written since loaded
}
const newScope = (): Scope => ({ revision: null, generation: 0, docs: new Map(), complete: new Set(), dirty: new Set() });

export interface MirrorStats { hits: number; liveReads: number; resets: number }

export class FoundationReadMirror {
  private scopes = new Map<string, Scope>();
  readonly stats: MirrorStats = { hits: 0, liveReads: 0, resets: 0 };
  constructor(private database: any) {}

  private scope(key: string) { let s = this.scopes.get(key); if (!s) { s = newScope(); this.scopes.set(key, s); } return s; }

  /** Called after a commit that bumped `targets` and wrote `paths` succeeded. */
  noteCommitted(paths: string[], targets: string[]) {
    for (const target of targets) {
      const s = this.scopes.get(target);
      if (!s) continue;
      if (s.revision !== null) s.revision += 1;
      s.generation += 1;
    }
    for (const path of paths) {
      const scope = classifyFoundationPath(path);
      if (!scope) continue;
      const s = this.scopes.get(revisionPathFor(scope));
      if (s) { s.dirty.add(path); s.generation += 1; }
    }
  }

  /** Document or collection reference from a slash path (Admin SDK and test database). */
  private ref(path: string) {
    return path.split('/').filter(Boolean).reduce((r: any, seg: string, i: number) => i === 0 ? this.database.collection(seg) : i % 2 ? r.doc(seg) : r.collection(seg), null);
  }

  /** Forget everything (manual refresh). */
  reset() { this.scopes.clear(); }

  /**
   * Validates the mirror against the revisions in this transaction and returns a
   * transaction facade whose get() serves mirrored documents. All other reads go to
   * the real transaction.
   */
  async attach(tx: any, projectId: string): Promise<any> {
    const keys = [projectRevisionPath(projectId), GLOBAL_REVISION_PATH];
    const revisions = await Promise.all(keys.map(async key => {
      const snap = await tx.get(this.ref(key));
      const value = snap.exists ? Number(snap.data()?.revision ?? 0) : 0;
      return Number.isFinite(value) ? value : -1;
    }));
    keys.forEach((key, i) => {
      const s = this.scope(key);
      if (s.revision !== revisions[i]) {
        if (s.revision !== null) this.stats.resets += 1;
        this.scopes.set(key, Object.assign(newScope(), { revision: revisions[i], generation: s.generation + 1 }));
      }
    });
    const project = this.scope(keys[0]), global = this.scope(keys[1]);
    const scopeOf = (path: string) => { const c = classifyFoundationPath(path); return !c ? null : c.kind === 'GLOBAL' ? global : c.projectId === projectId ? project : null; };
    const generations = () => [project.generation, global.generation].join(':');
    const startGenerations = generations();
    const stillValid = () => generations() === startGenerations && this.scopes.get(keys[0]) === project && this.scopes.get(keys[1]) === global;
    const live = async (ref: any) => { this.stats.liveReads += 1; return tx.get(ref); };
    const refreshDoc = async (s: Scope, path: string, ref: any) => {
      const snap = await live(ref);
      if (stillValid()) { s.docs.set(path, snap.exists ? snap.data() : null); s.dirty.delete(path); }
      return snap;
    };
    const docRef = (path: string) => this.ref(path);
    const self = this;
    const loads = new Map<string, Promise<boolean>>(), refreshes = new Map<string, Promise<any>>();
    const inCollection = (path: string, collection: string) => path.startsWith(collection + '/') && !path.slice(collection.length + 1).includes('/');
    const get = async (ref: any) => {
      const d = describeRef(ref);
      if (d.kind === 'doc') {
        const s = scopeOf(d.path);
        if (!s) return live(ref);
        if (!s.dirty.has(d.path)) {
          if (s.docs.has(d.path)) { self.stats.hits += 1; return docSnap(d.path, s.docs.get(d.path)); }
          const collection = d.path.split('/').slice(0, -1).join('/');
          if (s.complete.has(collection)) { self.stats.hits += 1; return docSnap(d.path, null); }
        }
        return refreshDoc(s, d.path, ref);
      }
      if (d.kind === 'query') {
        const s = scopeOf(`${d.collectionPath}/x`);
        if (!s || s === global) return live(ref);
        if (!s.complete.has(d.collectionPath)) {
          // Concurrent queries on one collection share a single full load.
          let loading = loads.get(d.collectionPath);
          if (!loading) {
            loading = live(docRef(d.collectionPath)).then((whole: any) => {
              if (!stillValid()) return false;
              for (const path of [...s.docs.keys()]) if (inCollection(path, d.collectionPath)) s.docs.delete(path);
              for (const doc of whole.docs) s.docs.set(`${d.collectionPath}/${doc.id}`, doc.data());
              for (const path of [...s.dirty]) if (inCollection(path, d.collectionPath)) s.dirty.delete(path);
              s.complete.add(d.collectionPath);
              return true;
            });
            loads.set(d.collectionPath, loading);
          }
          if (!(await loading)) return live(ref);
        }
        const stale = [...s.dirty].filter(path => inCollection(path, d.collectionPath));
        if (stale.length) {
          let refreshing = refreshes.get(d.collectionPath);
          if (!refreshing) { refreshing = Promise.all(stale.map(path => refreshDoc(s, path, docRef(path)))).finally(() => refreshes.delete(d.collectionPath)); refreshes.set(d.collectionPath, refreshing); }
          await refreshing;
        }
        if (!stillValid()) return live(ref);
        self.stats.hits += 1;
        const docs: any[] = [];
        for (const [path, data] of s.docs) {
          if (data === null || !path.startsWith(d.collectionPath + '/') || path.slice(d.collectionPath.length + 1).includes('/')) continue;
          if (!inCollection(path, d.collectionPath)) continue;
          if (d.equals.every(([field, value]) => data?.[field] === value)) docs.push(docSnap(path, data));
        }
        docs.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
        return querySnap(docs);
      }
      return live(ref);
    };
    // Plain facade (not a Proxy) so per-transaction memoizers can attach their own state.
    const facade: any = { get, __foundationMirror: true };
    for (const method of ['set', 'update', 'delete', 'create', 'getAll']) if (typeof tx[method] === 'function') facade[method] = tx[method].bind(tx);
    return facade;
  }
}

const mirrors = new WeakMap<object, FoundationReadMirror>();
/** Only databases whose writes bump revisions may be mirrored. */
export function foundationMirrorFor(database: any): FoundationReadMirror | null {
  if (!database || typeof database !== 'object' || !database.__foundationRevisionTracked) return null;
  let mirror = mirrors.get(database);
  if (!mirror) { mirror = new FoundationReadMirror(database); mirrors.set(database, mirror); }
  return mirror;
}
/** Mirror-backed transaction facade, or the transaction itself when the database is not tracked. */
export async function mirroredTransaction(database: any, tx: any, projectId: string) {
  const mirror = foundationMirrorFor(database);
  return mirror ? mirror.attach(tx, projectId) : tx;
}

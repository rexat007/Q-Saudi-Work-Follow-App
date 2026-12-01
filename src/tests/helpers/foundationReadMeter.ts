import { commandDatabase, accountProfile } from './commandDatabase';
import { revisionTargets, foundationMirrorFor } from '../../services/foundationReadMirror.server';
import { TemporalRelationshipAuthority } from '../../services/temporalRelationshipAuthority.server';
import { ProjectPricingServerService } from '../../services/projectPricing.server';

/**
 * Billing-accurate read meter for the command database (a document read costs 1, a
 * query costs max(1, returned documents)), optionally with the same revision tracking
 * the production write hook adds to every foundation commit.
 */
export function meterDatabase(x: ReturnType<typeof commandDatabase>, tracked: boolean) {
  const meter = { reads: 0, writes: 0 };
  const run = x.db.runTransaction;
  const db: any = x.db;
  db.runTransaction = (callback: Function) => {
    const paths: string[] = [];
    let targets: string[] = [];
    return run((tx: any) => Promise.resolve(callback({
      get: async (ref: any) => { const s = await tx.get(ref); meter.reads += s.docs ? Math.max(1, s.docs.length) : 1; return s; },
      set: (ref: any, ...a: any[]) => { paths.push(ref.path); meter.writes++; return tx.set(ref, ...a); },
      update: (ref: any, ...a: any[]) => { paths.push(ref.path); meter.writes++; return tx.update(ref, ...a); },
      delete: (ref: any) => { paths.push(ref.path); meter.writes++; return tx.delete(ref); },
    })).then(result => {
      if (tracked) {
        targets = revisionTargets(paths);
        for (const target of targets) {
          const segments = target.split('/');
          const ref = segments.reduce((r: any, seg: string, i: number) => i === 0 ? x.db.collection(seg) : i % 2 ? r.doc(seg) : r.collection(seg), null);
          tx.set(ref, { revision: Number(x.store[target]?.revision || 0) + 1 }, { merge: true });
        }
      }
      return result;
    })).then((result: any) => { if (tracked) foundationMirrorFor(db)?.noteCommitted(paths, targets); return result; });
  };
  if (tracked) db.__foundationRevisionTracked = true;
  return meter;
}

export const readerActor: any = { userId: 'actor', role: 'SUPER_ADMIN' };

/** A Project with `trucks` drivers/trucks (all assigned and allocated), carriers, materials, pricing and history. */
export async function seedFoundation(options: { trucks: number; carriers?: number; materials?: number; trips?: number }) {
  const { trucks: N, carriers: C = 3, materials: M = 3, trips: T = 0 } = options;
  const x = commandDatabase({ 'users/actor': accountProfile('SUPER_ADMIN'), 'projects/P1': { projectId: 'P1', projectNumber: 1, nameAr: 'مشروع', nameEn: 'Project', clientName: 'Client', status: 'ACTIVE', location: { lat: 24, lng: 46, geoFenceRadiusMeters: 100, addressAr: 'Site' }, settings: { vatRatePercent: 15, zatcaTaxNumber: '300000000000003', currency: 'SAR' } } });
  for (let c = 0; c < C; c++) { x.store[`carriers/C${c}`] = { carrierId: `C${c}`, commercialRegistrationNo: `10101234${String(c).padStart(2, '0')}`, nameAr: 'Carrier' + c, status: 'ACTIVE' }; x.store[`projects/P1/carrier_memberships/C${c}`] = { projectId: 'P1', carrierId: `C${c}`, status: 'ACTIVE' }; }
  for (let m = 0; m < M; m++) { x.store[`materials/M${m}`] = { materialId: `M${m}`, code: 'MAT' + m, nameAr: 'Mat' + m, status: 'ACTIVE' }; x.store[`projects/P1/material_memberships/M${m}`] = { projectId: 'P1', materialId: `M${m}`, status: 'ACTIVE' }; }
  for (let i = 0; i < N; i++) {
    x.store[`drivers/D${i}`] = { driverId: `D${i}`, nationalId: String(1000000000 + i), fullNameAr: 'Driver' + i, status: 'ACTIVE' };
    x.store[`trucks/T${i}`] = { truckId: `T${i}`, normalizedPlate: 'ABC ' + (1000 + i), plate: 'ABC ' + (1000 + i), status: 'ACTIVE' };
    for (const [k, id] of [['driver', `D${i}`], ['truck', `T${i}`]]) {
      x.store[`projects/P1/${k}_memberships/${id}`] = { projectId: 'P1', [k + 'Id']: id, status: 'ACTIVE' };
      x.store[`projects/P1/${k}_carrier_affiliations/${id}`] = { projectId: 'P1', [k + 'Id']: id, carrierId: `C${i % C}`, status: 'ACTIVE' };
    }
  }
  const temporal = new TemporalRelationshipAuthority(x.db);
  for (let i = 0; i < N; i++) {
    await temporal.execute('ASSIGNMENT', 'P1', { command: 'ASSIGN', driverId: `D${i}`, truckId: `T${i}` }, readerActor);
    await temporal.execute('ALLOCATION', 'P1', { command: 'ALLOCATE', truckId: `T${i}`, materialId: `M${i % M}` }, readerActor);
  }
  const pricing = new ProjectPricingServerService(x.db);
  for (let c = 0; c < C; c++) for (let m = 0; m < M; m++) await pricing.createPricingRule('P1', { pricingRuleId: `R${c}${m}`, carrierId: `C${c}`, materialId: `M${m}`, pricingModel: 'PER_TON', baseRateSAR: 10, effectiveFrom: '2020-01-01' }, readerActor);
  for (let t = 0; t < T; t++) x.store[`projects/P1/trips/TRP${t}`] = { tripId: `TRP${t}`, projectId: 'P1', status: 'COMPLETED', pricingRuleId: t % 2 ? 'R00' : null, pricingSnapshot: { pricingRuleId: t % 2 ? 'R00' : 'R11' } };
  return x;
}

/** Two independent databases holding the same seeded Project (identical generated ids). */
export async function seedTwins(options: Parameters<typeof seedFoundation>[0]) {
  // Firestore returns query results in document-id order; the test database returns
  // insertion order, so both twins are built with id-ordered storage.
  const x = await seedFoundation(options);
  const ordered = Object.fromEntries(Object.entries(x.store).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  return [commandDatabase(structuredClone(ordered)), commandDatabase(structuredClone(ordered))] as const;
}

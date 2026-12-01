import { describe, it, expect } from 'vitest';
import { Firestore, WriteBatch } from '@google-cloud/firestore';
import { installFoundationRevisionHook } from '../firebase/foundationRevisionHook';
import { foundationMirrorFor } from '../services/foundationReadMirror.server';

function offlineDatabase() {
  const db: any = new Firestore({ projectId: 'offline-test' });
  const requests: any[] = [];
  db.initializeIfNeeded = async () => {};
  db.request = async (method: string, request: any) => { if (method === 'beginTransaction') return { transaction: Buffer.from('tx') }; if (method === 'rollback') return {}; requests.push(request); return { writeResults: request.writes.map(() => ({})), commitTime: { seconds: 1, nanos: 0 } }; };
  return { db, requests };
}
const written = (request: any) => request.writes.map((w: any) => (w.update?.name || w.delete || '').split('/documents/')[1]);

describe('foundation revision write hook (Admin SDK commit path)', () => {
  installFoundationRevisionHook({}, WriteBatch);
  it('adds one revision increment per touched scope to the same commit', async () => {
    const { db, requests } = offlineDatabase();
    const batch = db.batch();
    batch.set(db.doc('projects/P1/driver_memberships/D1'), { status: 'ACTIVE' });
    batch.update(db.doc('projects/P1/truck_active_assignments/T1'), { assignmentId: 'A' });
    batch.set(db.doc('drivers/D1'), { fullNameAr: 'x' });
    await batch.commit();
    expect(written(requests[0]).sort()).toEqual(['drivers/D1', 'projects/P1/driver_memberships/D1', 'projects/P1/read_model_meta/foundation', 'projects/P1/truck_active_assignments/T1', 'read_model_meta/foundation_global'].sort());
    const bump = requests[0].writes.find((w: any) => w.update?.name.endsWith('read_model_meta/foundation'));
    expect(Number(bump.updateTransforms[0].increment.integerValue)).toBe(1);
  });
  it('leaves unrelated writes (trips, users, audit) untouched', async () => {
    const { db, requests } = offlineDatabase();
    await db.doc('projects/P1/trips/T1').set({ status: 'COMPLETED' });
    await db.doc('users/U1').set({ role: 'DRIVER' });
    expect(requests.map(written)).toEqual([['projects/P1/trips/T1'], ['users/U1']]);
  });
  it('direct document writes are covered and the mirror of a tracked database is invalidated', async () => {
    const { db, requests } = offlineDatabase();
    db.__foundationRevisionTracked = true;
    const mirror = foundationMirrorFor(db)!;
    const noted: any[] = [];
    mirror.noteCommitted = (paths: string[], targets: string[]) => { noted.push({ paths, targets }); };
    await db.doc('projects/P2/pricing_rules/R1').set({ status: 'ACTIVE' });
    expect(written(requests[0])).toContain('projects/P2/read_model_meta/foundation');
    expect(noted).toEqual([{ paths: ['projects/P2/pricing_rules/R1'], targets: ['projects/P2/read_model_meta/foundation'] }]);
  });
  it('transaction commits are covered', async () => {
    const { db, requests } = offlineDatabase();
    await db.runTransaction(async (tx: any) => { tx.set(db.doc('projects/P3/truck_material_allocations/A1'), { status: 'ACTIVE' }); });
    expect(written(requests.at(-1)).sort()).toEqual(['projects/P3/read_model_meta/foundation', 'projects/P3/truck_material_allocations/A1']);
  });
});

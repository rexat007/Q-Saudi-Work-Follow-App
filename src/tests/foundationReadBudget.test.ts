import { describe, it, expect } from 'vitest';
import { ProjectFleetQueryService } from '../services/projectFleetQuery.server';
import { SetupFleetQuery } from '../services/setupFleetQuery.server';
import { TemporalRelationshipAuthority } from '../services/temporalRelationshipAuthority.server';
import { ProjectParticipationAuthority } from '../services/projectParticipationAuthority.server';
import { foundationMirrorFor, classifyFoundationPath, describeRef } from '../services/foundationReadMirror.server';
import { meterDatabase, seedFoundation, seedTwins, readerActor as actor } from './helpers/foundationReadMeter';

const volatile = new Set(['generatedAt', 'evaluatedAt', 'checkedAt', 'computedAt', 'asOf']);
const stable = (value: any): any => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([k]) => !volatile.has(k)).map(([k, v]) => [k, stable(v)])) : value;
const report = (line: string) => process.stderr.write(`[read-budget] ${line}\n`);

async function measure(meter: { reads: number }, fn: () => Promise<any>) { const before = meter.reads; const value = await fn(); return { reads: meter.reads - before, value }; }

describe('Foundation read budget at launch scale (200 drivers/trucks, 3 carriers, 3 materials, 9 tariffs, 6,000 trips)', () => {
  it('serves every foundation screen from the server mirror with identical results', async () => {
    const [plain, mirrored] = await seedTwins({ trucks: 200, trips: 6000 });
    const plainMeter = meterDatabase(plain, false), meter = meterDatabase(mirrored, true);
    const live = new ProjectFleetQueryService(plain.db), cached = new ProjectFleetQueryService(mirrored.db);

    const baseline = await measure(plainMeter, () => live.foundation('P1', actor));
    const cold = await measure(meter, () => cached.foundation('P1', actor));
    const warm = await measure(meter, () => cached.foundation('P1', actor));
    report(`wizard open: without mirror ${baseline.reads}, first open ${cold.reads}, next opens ${warm.reads}`);
    expect(stable(cold.value)).toEqual(stable(baseline.value));
    expect(stable(warm.value)).toEqual(stable(baseline.value));
    expect(baseline.reads).toBeLessThan(10000); // all trips are no longer read for tariff usage
    expect(cold.reads).toBeLessThan(3500);
    expect(warm.reads).toBeLessThanOrEqual(25);

    for (const [name, call] of [['loading screen (relationship-context)', (s: ProjectFleetQueryService) => s.context('P1', actor)], ['operations/dashboard (fleet-read-model)', (s: ProjectFleetQueryService) => s.fleet('P1', actor)]] as const) {
      const a = await measure(plainMeter, () => call(live)), b = await measure(meter, () => call(cached));
      report(`${name}: without mirror ${a.reads}, with mirror ${b.reads}`);
      expect(stable(b.value)).toEqual(stable(a.value));
      expect(b.reads).toBeLessThanOrEqual(10);
    }
    const setupA = await measure(plainMeter, () => new SetupFleetQuery(plain.db).read('P1', actor));
    const setupB = await measure(meter, () => new SetupFleetQuery(mirrored.db).read('P1', actor));
    report(`fleet setup (setup-context): without mirror ${setupA.reads}, with mirror ${setupB.reads}`);
    expect(stable(setupB.value)).toEqual(stable(setupA.value));
    expect(setupB.reads).toBeLessThanOrEqual(10);

    // Edits re-read only what they wrote, and the next view equals a fresh full read.
    const edits: [string, (db: any) => Promise<any>][] = [
      ['unassign a driver', async db => { const t = new TemporalRelationshipAuthority(db); const a = db === plain.db ? plain : mirrored; const id = Object.entries(a.store).find(([p, v]: any) => p.includes('/driver_truck_assignments/') && v.status === 'ACTIVE' && v.driverId === 'D7')![0].split('/').at(-1); await t.execute('ASSIGNMENT', 'P1', { command: 'CLOSE', assignmentId: id }, actor); }],
      ['suspend a driver', async db => new ProjectParticipationAuthority(db).membership('P1', { kind: 'DRIVER', entityId: 'D9', command: 'SUSPEND', reason: 'maintenance' } as any, actor)],
    ];
    for (const [name, edit] of edits) {
      await edit(plain.db); await edit(mirrored.db);
      const fresh = await measure(plainMeter, () => live.foundation('P1', actor));
      const after = await measure(meter, () => cached.foundation('P1', actor));
      report(`wizard open after "${name}": without mirror ${fresh.reads}, with mirror ${after.reads}`);
      expect(stable(after.value)).toEqual(stable(fresh.value));
      expect(after.reads).toBeLessThanOrEqual(60);
    }
    expect(foundationMirrorFor(mirrored.db)!.stats.resets).toBe(0);
  }, 300000);

  it('a write the mirror did not see (revision moved) discards the mirror instead of serving stale data', async () => {
    const x = await seedFoundation({ trucks: 3 });
    meterDatabase(x, true);
    const service = new ProjectFleetQueryService(x.db);
    await service.foundation('P1', actor);
    x.store['drivers/D1'] = { ...x.store['drivers/D1'], fullNameAr: 'Renamed outside' };
    x.store['read_model_meta/foundation_global'] = { revision: Number(x.store['read_model_meta/foundation_global']?.revision || 0) + 1 };
    const next: any = await service.foundation('P1', actor);
    expect(JSON.stringify(next)).toContain('Renamed outside');
    expect(foundationMirrorFor(x.db)!.stats.resets).toBe(1);
  });

  it('classifies only foundation documents and only plain equality queries', () => {
    expect(classifyFoundationPath('projects/P1/driver_memberships/D1')).toEqual({ kind: 'PROJECT', projectId: 'P1' });
    expect(classifyFoundationPath('drivers/D1')).toEqual({ kind: 'GLOBAL' });
    expect(classifyFoundationPath('projects/P1/trips/T1')).toBeNull();
    expect(classifyFoundationPath('projects/P1')).toBeNull();
    expect(classifyFoundationPath('users/U1')).toBeNull();
    expect(describeRef({ path: 'projects/P1/x', filters: [], max: 1 })).toEqual({ kind: 'other' });
  });
});

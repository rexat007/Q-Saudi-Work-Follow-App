import { describe, it, expect } from 'vitest';
import { TripCommandsServerService } from '../services/tripCommands.server';
import { ProjectFleetQueryService } from '../services/projectFleetQuery.server';
import { meterDatabase, seedTwins } from './helpers/foundationReadMeter';
import { accountProfile } from './helpers/commandDatabase';
import { buildPrincipal } from '../utils/principal';

const report = (line: string) => process.stderr.write(`[trip-budget] ${line}\n`);
const actor = buildPrincipal(accountProfile('SUPER_ADMIN'), 'actor', {});
const payload = (i: number) => ({ carrierId: `C${i % 3}`, driverId: `D${i}`, truckId: `T${i}`, materialId: `M${i % 3}`, pricingRuleId: `R${i % 3}${i % 3}`, originTareKg: 10000, originGrossKg: 30000 });
const essence = (t: any) => ({ status: t.status, weights: t.weights, carrierId: t.carrierId, driverId: t.driverId, truckId: t.truckId, materialId: t.materialId, rate: t.pricingSnapshot?.agreedRate, rule: t.pricingSnapshot?.pricingRuleId, driver: t.driverSnapshot?.driverId, plate: t.truckSnapshot?.plate });

describe('Trip command read budget (200 drivers/trucks)', () => {
  it('loading validates the foundation from the server mirror with the same result', async () => {
    const [plain, mirrored] = await seedTwins({ trucks: 200 });
    const plainMeter = meterDatabase(plain, false), meter = meterDatabase(mirrored, true);
    const live = new TripCommandsServerService(plain.db), cached = new TripCommandsServerService(mirrored.db);
    // The loading screen opens relationship-context first, which fills the mirror.
    await new ProjectFleetQueryService(mirrored.db).context('P1', actor);
    const runs: number[] = [], baseline: number[] = [];
    for (let i = 0; i < 4; i++) {
      const a0 = plainMeter.reads, b0 = meter.reads;
      const a = await live.execute('P1', { command: 'RECORD_LOADING', payload: payload(i), operationId: `load-${i}` }, actor);
      const b = await cached.execute('P1', { command: 'RECORD_LOADING', payload: payload(i), operationId: `load-${i}` }, actor);
      baseline.push(plainMeter.reads - a0); runs.push(meter.reads - b0);
      expect(essence(b.trip)).toEqual(essence(a.trip));
      expect(b.trip.status).toBe('IN_TRANSIT');
    }
    const arrival = await cached.execute('P1', { command: 'RECORD_ARRIVAL', tripId: (await cached.execute('P1', { command: 'RECORD_LOADING', payload: payload(9), operationId: 'load-9' }, actor)).trip.tripId, operationId: 'arrive-9' }, actor);
    expect(arrival.trip.status).not.toBe('IN_TRANSIT');
    report(`RECORD_LOADING reads: without mirror ${baseline.join(', ')}; with mirror ${runs.join(', ')} (after the loading screen opened once)`);
    expect(runs[0]).toBeLessThanOrEqual(25);
    expect(Math.max(...runs.slice(1))).toBeLessThanOrEqual(10);
    expect(Math.min(...baseline)).toBeGreaterThan(30);
  });
});

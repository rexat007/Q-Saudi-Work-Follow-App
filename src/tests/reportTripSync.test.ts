import { describe, it, expect } from 'vitest';
import { syncReportTrips, FULL_RESYNC_MS, REPORT_SYNC_OVERLAP_MS, type ReportTripSnapshot } from '../repositories/reportTripSync';

/** Server stand-in: trips with server-stamped ISO updatedAt; reads are billed per returned document (min 1 per query). */
function server(count: number) {
  const trips = new Map<string, any>();
  let clock = Date.parse('2026-11-01T00:00:00.000Z');
  const stamp = (step = 1000) => new Date(clock += step).toISOString();
  for (let i = 0; i < count; i++) trips.set(`TRP${String(i).padStart(5, '0')}`, { tripId: `TRP${i}`, status: 'COMPLETED', updatedAt: stamp(60000) });
  const meter = { reads: 0 };
  const bill = (docs: any[]) => { meter.reads += Math.max(1, docs.length); return docs; };
  return {
    meter, trips,
    write(id: string, patch: any) { trips.set(id, { ...(trips.get(id) || { tripId: id }), ...patch, updatedAt: stamp(60000) }); },
    advance(ms: number) { clock += ms; },
    now: () => clock,
    fetchAll: async () => bill([...trips].map(([id, data]) => ({ id, data: structuredClone(data) }))),
    fetchChangedSince: async (since: string) => bill([...trips].filter(([, d]) => typeof d.updatedAt === 'string' && d.updatedAt >= since).map(([id, data]) => ({ id, data: structuredClone(data) }))),
  };
}
function device() {
  const saved = new Map<string, ReportTripSnapshot>();
  return { saved, load: async (k: string) => structuredClone(saved.get(k) || null), save: async (k: string, s: ReportTripSnapshot) => { saved.set(k, structuredClone(s)); } };
}

describe('report trips read only what changed (6,000-trip project)', () => {
  it('first open reads every trip once, later opens read only changed trips and return the same set as a full read', async () => {
    const s = server(6000), d = device();
    const ports = { ...d, fetchAll: s.fetchAll, fetchChangedSince: s.fetchChangedSince, now: s.now };
    const first = await syncReportTrips('U|P1', ports);
    expect(first.mode).toBe('FULL'); expect(s.meter.reads).toBe(6000);

    s.advance(REPORT_SYNC_OVERLAP_MS * 4); // a few hours later
    for (let i = 0; i < 60; i++) s.write(`TRP${String(i * 7).padStart(5, '0')}`, { status: 'COMPLETED', note: 'edited' });
    for (let i = 0; i < 40; i++) s.write(`NEW${i}`, { status: 'IN_TRANSIT' });
    s.meter.reads = 0;
    const next = await syncReportTrips('U|P1', ports);
    expect(next.mode).toBe('DELTA');
    expect(s.meter.reads).toBeLessThanOrEqual(103); // changed trips + the few inside the overlap window
    process.stderr.write(`[report-sync] first open ${6000} reads, open after 100 changed trips ${s.meter.reads} reads\n`);
    const full = (await s.fetchAll()).sort((a, b) => a.id < b.id ? -1 : 1);
    expect(next.docs).toEqual(full);

    s.advance(REPORT_SYNC_OVERLAP_MS * 4); s.meter.reads = 0;
    const idle = await syncReportTrips('U|P1', ports);
    expect(s.meter.reads).toBeLessThanOrEqual(3); // nothing changed: the overlap window only
    expect(idle.docs.length).toBe(6040);
  });

  it('a write stamped slightly before the newest seen time is still picked up (overlap)', async () => {
    const s = server(10), d = device();
    const ports = { ...d, fetchAll: s.fetchAll, fetchChangedSince: s.fetchChangedSince, now: s.now };
    await syncReportTrips('U|P1', ports);
    const newest = d.saved.get('U|P1')!.newestUpdatedAt!;
    s.trips.set('LATE', { tripId: 'LATE', status: 'COMPLETED', updatedAt: new Date(Date.parse(newest) - 60000).toISOString() });
    const next = await syncReportTrips('U|P1', ports);
    expect(next.docs.some(x => x.id === 'LATE')).toBe(true);
  });

  it('falls back to a full read when the device copy is missing, stale or unreadable', async () => {
    const s = server(50), d = device();
    const ports = { ...d, fetchAll: s.fetchAll, fetchChangedSince: s.fetchChangedSince, now: s.now };
    await syncReportTrips('U|P1', ports);
    s.advance(FULL_RESYNC_MS + 1);
    expect((await syncReportTrips('U|P1', ports)).mode).toBe('FULL');
    expect((await syncReportTrips('U|P2', ports)).mode).toBe('FULL');
    const broken = { ...ports, load: async () => { throw new Error('blocked'); } };
    expect((await syncReportTrips('U|P1', broken)).mode).toBe('FULL');
  });
});

import { describe, it, expect, vi, afterEach } from 'vitest';
import { ActiveTripFeed, FEED_IDLE_MS } from '../services/activeTripFeed.server';
import { subscribeActiveTripFeed, FEED_MAX_FAILURES } from '../services/activeTripFeedClient';
import { ACTIVE_TRIP_STATUSES } from '../types/activeTrips';

/** Fake Admin database with one controllable trips listener per project; counts billed reads. */
function fakeDatabase(initial: Record<string, any>) {
  const meter = { reads: 0, listeners: 0, open: 0 };
  const listeners: { next: Function; error: Function; closed: boolean }[] = [];
  const db = {
    collection: (c: string) => ({ doc: (p: string) => ({ collection: (t: string) => ({ where: (field: string, op: string, values: string[]) => ({ onSnapshot: (next: Function, error: Function) => {
      expect([c, p, t, field, op]).toEqual(['projects', 'P1', 'trips', 'status', 'in']);
      expect(values).toEqual([...ACTIVE_TRIP_STATUSES]);
      const l = { next, error, closed: false }; listeners.push(l); meter.listeners++; meter.open++;
      const docs = Object.entries(initial); meter.reads += Math.max(1, docs.length);
      queueMicrotask(() => next({ docChanges: () => docs.map(([id, data]) => ({ type: 'added', doc: { id, data: () => data } })) }));
      return () => { if (!l.closed) { l.closed = true; meter.open--; } };
    } }) }) }) }),
  };
  const push = (changes: [string, string, any?][]) => { for (const l of listeners) if (!l.closed) { meter.reads += changes.length; l.next({ docChanges: () => changes.map(([type, id, data]) => ({ type, doc: { id, data: () => data } })) }); } };
  const fail = (error: any) => { for (const l of listeners) if (!l.closed) { l.closed = true; meter.open--; l.error(error); } };
  return { db, meter, push, fail };
}
const trips = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`T${String(i).padStart(3, '0')}`, { tripId: `T${i}`, status: 'IN_TRANSIT' }]));

describe('Active trip feed (server)', () => {
  it('serves every device from one listener: reads do not grow with devices', async () => {
    const f = fakeDatabase(trips(40)), feed = new ActiveTripFeed(f.db);
    const first = await Promise.all(Array.from({ length: 22 }, () => feed.read('P1')));
    expect(f.meter.listeners).toBe(1);
    expect(first.every(r => r.trips!.length === 40)).toBe(true);
    // 22 devices asking every 15 s for an hour with 30 trip changes.
    let token = first[0].token, delivered = 0;
    for (let tick = 0; tick < 240; tick++) {
      if (tick % 8 === 0) f.push([['modified', 'T001', { tripId: 'T1', status: 'AT_DESTINATION', tick }]]);
      for (let d = 0; d < 22; d++) { const r = await feed.read('P1', token); if (!r.unchanged) delivered++; if (d === 21) token = r.token; }
    }
    expect(f.meter.reads).toBe(40 + 30);
    expect(delivered).toBeGreaterThan(0);
    process.stderr.write(`[trip-feed] 22 devices, 1 hour, 30 changes: ${f.meter.reads} reads (one listener per device would be ${22 * 40 + 22 * 30})\n`);
  });

  it('applies added, modified and removed changes and answers unchanged for the same token', async () => {
    const f = fakeDatabase({ A: { status: 'LOADING' }, B: { status: 'IN_TRANSIT' } }), feed = new ActiveTripFeed(f.db);
    const one = await feed.read('P1');
    expect((await feed.read('P1', one.token)).unchanged).toBe(true);
    f.push([['modified', 'A', { status: 'IN_TRANSIT' }], ['removed', 'B'], ['added', 'C', { status: 'DISPATCHED', at: { seconds: 5, nanoseconds: 6, toDate: () => new Date(5000) } }]]);
    const two = await feed.read('P1', one.token);
    expect(two.unchanged).toBeUndefined();
    expect(two.trips).toEqual([{ id: 'A', data: { status: 'IN_TRANSIT' } }, { id: 'C', data: { status: 'DISPATCHED', at: { __fsTimestamp: [5, 6] } } }]);
  });

  it('closes idle listeners and restarts after a listener error', async () => {
    let now = 0; const f = fakeDatabase(trips(3)), feed = new ActiveTripFeed(f.db, () => now);
    await feed.read('P1');
    now += FEED_IDLE_MS + 1;
    await feed.read('P1');
    expect(f.meter.listeners).toBe(2); expect(f.meter.open).toBe(1);
    f.fail(new Error('UNAVAILABLE'));
    const again = await feed.read('P1');
    expect(f.meter.listeners).toBe(3); expect(again.trips).toHaveLength(3);
    await expect(feed.read('ALL')).rejects.toMatchObject({ code: 'INVALID_PROJECT' });
  });
});

describe('Active trip feed (device)', () => {
  afterEach(() => { vi.useRealTimers(); });
  const response = (body: any, ok = true) => Promise.resolve({ ok, json: () => Promise.resolve(body) } as any);
  const base = (fetcher: any, onRows: any, fallback: any) => ({ projectId: 'P1', principal: 'u1', currentPrincipal: () => 'u1', getToken: async () => 'tok', onRows, fallback, fetcher, pollMs: 1000 });

  it('delivers rows, skips unchanged replies and polls again', async () => {
    vi.useFakeTimers();
    const replies = [{ success: true, data: { projectId: 'P1', token: 'x:1', trips: [{ id: 'A', data: {} }] } }, { success: true, data: { projectId: 'P1', token: 'x:1', unchanged: true } }, { success: true, data: { projectId: 'P1', token: 'x:2', trips: [] } }];
    const urls: string[] = [];
    const fetcher = vi.fn((url: string) => { urls.push(url); return response(replies.shift()); });
    const onRows = vi.fn(), fallback = vi.fn(() => () => {});
    const stop = subscribeActiveTripFeed(base(fetcher, onRows, fallback));
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(onRows.mock.calls.map(c => c[0].length)).toEqual([1, 0]);
    expect(urls).toEqual(['/api/projects/P1/trips/active', '/api/projects/P1/trips/active?since=x%3A1', '/api/projects/P1/trips/active?since=x%3A1']);
    expect(fallback).not.toHaveBeenCalled();
    stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('falls back to the Firestore listener when the feed is unavailable', async () => {
    vi.useFakeTimers();
    const unsubscribe = vi.fn(), fallback = vi.fn(() => unsubscribe);
    const stop = subscribeActiveTripFeed(base(vi.fn(() => response({ success: false, code: 'ACTIVE_TRIP_FEED_UNAVAILABLE' }, false)), vi.fn(), fallback));
    await vi.advanceTimersByTimeAsync(0);
    expect(fallback).toHaveBeenCalledTimes(1);
    stop(); expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it(`keeps the last list through ${FEED_MAX_FAILURES - 1} failures, then falls back`, async () => {
    vi.useFakeTimers();
    let ok = true;
    const fetcher = vi.fn(() => ok ? response({ success: true, data: { projectId: 'P1', token: 'x:1', trips: [] } }) : Promise.reject(new Error('offline')));
    const fallback = vi.fn(() => () => {});
    subscribeActiveTripFeed(base(fetcher, vi.fn(), fallback));
    await vi.advanceTimersByTimeAsync(0);
    ok = false;
    for (let i = 0; i < FEED_MAX_FAILURES - 1; i++) await vi.advanceTimersByTimeAsync(1000);
    expect(fallback).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(fallback).toHaveBeenCalledTimes(1);
  });

  it('ignores replies for another account', async () => {
    let who = 'u1'; const onRows = vi.fn();
    const fetcher = vi.fn(() => { who = 'u2'; return response({ success: true, data: { projectId: 'P1', token: 'x:1', trips: [{ id: 'A', data: {} }] } }); });
    subscribeActiveTripFeed({ ...base(fetcher, onRows, vi.fn(() => () => {})), currentPrincipal: () => who });
    await new Promise(r => setTimeout(r, 0));
    expect(onRows).not.toHaveBeenCalled();
  });
});

/**
 * Active trips from the server feed (see activeTripFeed.server.ts) instead of one
 * Firestore listener per device. The list is asked for every FEED_POLL_MS while the
 * screen is visible, at once when the screen comes back, when the device is online
 * again and after this device sends a trip command. An unchanged list costs only a
 * short reply. If the server cannot serve the feed (offline, old server, error), the
 * subscription switches to the previous Firestore listener, which also has the
 * device's offline cache.
 */
export const FEED_POLL_MS = 15_000;
export const FEED_MAX_FAILURES = 3;
export const TRIPS_CHANGED_EVENT = 'qsa:trips-changed';

export function notifyTripsChanged(projectId: string) {
  try { if (typeof window !== 'undefined' && typeof CustomEvent === 'function') window.dispatchEvent(new CustomEvent(TRIPS_CHANGED_EVENT, { detail: { projectId } })); } catch { /* optional */ }
}

export interface ActiveTripFeedOptions {
  projectId: string;
  principal: string;
  currentPrincipal: () => string | undefined;
  getToken: () => Promise<string | undefined>;
  onRows: (rows: { id: string; data: any }[]) => void;
  /** Starts the Firestore listener; returns its unsubscribe. */
  fallback: () => () => void;
  fetcher?: typeof fetch;
  pollMs?: number;
}

export function subscribeActiveTripFeed(options: ActiveTripFeedOptions): () => void {
  const { projectId, principal } = options;
  const fetcher = options.fetcher || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
  const pollMs = options.pollMs ?? FEED_POLL_MS;
  let stopped = false, token: string | null = null, failures = 0, hasData = false, inFlight = false, again = false;
  let timer: ReturnType<typeof setTimeout> | null = null, fallbackUnsubscribe: (() => void) | null = null;
  const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
  const schedule = () => { if (timer) clearTimeout(timer); if (!stopped && !fallbackUnsubscribe) timer = setTimeout(poll, pollMs); };
  const useFallback = () => { if (stopped || fallbackUnsubscribe) return; if (timer) clearTimeout(timer); detach(); fallbackUnsubscribe = options.fallback(); };

  async function poll() {
    if (stopped || fallbackUnsubscribe) return;
    if (inFlight) { again = true; return; }
    if (hidden() && hasData) { schedule(); return; }
    if (!fetcher) { useFallback(); return; }
    inFlight = true;
    try {
      const idToken = await options.getToken();
      if (!idToken || options.currentPrincipal() !== principal) throw new Error('UNAUTHENTICATED');
      const query = token ? `?since=${encodeURIComponent(token)}` : '';
      const response = await fetcher(`/api/projects/${encodeURIComponent(projectId)}/trips/active${query}`, { headers: { Authorization: `Bearer ${idToken}` }, cache: 'no-store', signal: typeof AbortSignal !== 'undefined' && (AbortSignal as any).timeout ? (AbortSignal as any).timeout(20000) : undefined });
      const body = await response.json().catch(() => null);
      if (stopped || options.currentPrincipal() !== principal) return;
      const data = body?.data;
      if (!response.ok || body?.success !== true || !data || data.projectId !== projectId || typeof data.token !== 'string') throw new Error(body?.code || 'ACTIVE_TRIP_FEED_UNAVAILABLE');
      failures = 0;
      if (!data.unchanged) {
        if (!Array.isArray(data.trips)) throw new Error('ACTIVE_TRIP_FEED_INVALID');
        token = data.token; hasData = true;
        options.onRows(data.trips);
      }
    } catch {
      if (stopped) return;
      failures += 1;
      if (!hasData || failures >= FEED_MAX_FAILURES) { inFlight = false; useFallback(); return; }
    } finally { inFlight = false; }
    if (again) { again = false; void poll(); return; }
    schedule();
  }

  const now = () => { void poll(); };
  const onVisibility = () => { if (!hidden()) now(); };
  const onChanged = (event: any) => { if (!event?.detail?.projectId || event.detail.projectId === projectId) now(); };
  const attach = () => {
    if (typeof window === 'undefined') return;
    window.addEventListener('online', now); window.addEventListener(TRIPS_CHANGED_EVENT, onChanged);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
  };
  function detach() {
    if (typeof window === 'undefined') return;
    window.removeEventListener('online', now); window.removeEventListener(TRIPS_CHANGED_EVENT, onChanged);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
  }
  attach();
  void poll();
  return () => { stopped = true; if (timer) clearTimeout(timer); detach(); fallbackUnsubscribe?.(); fallbackUnsubscribe = null; };
}

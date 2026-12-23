import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type CityEvent } from '../../../../shared/model.ts';

/**
 * Jams, closed roads and roadworks on the motorways and main roads, from fileNu.be: its live answer, cut to this
 * city's bounds. fileNu.be reads the Flemish Traffic Centre's open data each minute and says for each event which
 * road, near what, and how long the jam is. A jam is traffic, a closed road a closure, works are construction; the
 * titles are Dutch, as the roads' own names are. The answer does not say since when, so an event counts from the
 * first time it was seen here.
 */
const URL_ = 'https://filenu.be/api/live', HOLD = 12 * 60e3;
const JAM: Record<string, string> = { stationaryTraffic: 'Stilstaand verkeer', slowTraffic: 'Traag verkeer', queuingTraffic: 'File' };
const km = (n: number) => n.toFixed(1).replace('.', ',').replace(/,0$/, '');

/** fileNu's events inside the bounds, the gravest first. `seen` says when each was first seen (by its id there). */
export function fileNu(events: any[], now: number, seen: Record<string, number> = {}): CityEvent[] {
  const out: CityEvent[] = [];
  for (const e of events ?? []) {
    const [lon, lat] = e?.pos ?? [], road = String(e?.road ?? '').trim(), near = String(e?.near ?? '').trim();
    if (!e?.id || typeof lat !== 'number' || typeof lon !== 'number' || !inBounds(lat, lon) || !road) continue;
    const at = near ? ` bij ${near}` : '', len = Number(e.km) || 0, lanes = Number(e.lanes) || 0, what: string[] = Array.isArray(e.what) ? e.what.map(String) : [];
    const made: [CityEvent['kind'], string, CityEvent['severity']] | null =
      e.cat === 'file' ? ['traffic', `${what.map((w) => JAM[w]).find(Boolean) ?? 'File'} op de ${road}${at}${len >= 0.1 ? `, ${km(len)} km` : ''}`, len >= 5 ? 2 : 1]
      : e.cat === 'afsluiting' ? ['road-closure', `${road} afgesloten${at}`, 1]
      : e.cat === 'werken' ? ['construction', `Wegenwerken op de ${road}${at}${lanes ? `, ${lanes} ${lanes > 1 ? 'rijstroken' : 'rijstrook'} dicht` : ''}`, 0]
      : null;
    if (!made) continue;
    out.push({
      id: `filenu:${e.id}`, kind: made[0], source: 'filenu', title: made[1], lat, lon, place: near || undefined, t: seen[e.id] ?? now, severity: made[2], basis: 'observed',
      url: `https://filenu.be/${/^[a-z]\d{1,3}$/i.test(road) ? road.toLowerCase() : ''}`, expires: now + HOLD, props: { road, km: len || undefined, lanes: lanes || undefined },
    });
  }
  return out.sort((a, b) => b.severity - a.severity || b.t - a.t);
}

export default defineAdapter({
  id: 'filenu',
  intervalMs: 3 * 60e3,
  async poll(ctx) {
    const j = await ctx.json<{ events?: any[] }>(URL_, { timeoutMs: 30e3 });
    if (!Array.isArray(j.events)) throw new Error('no events in the answer');
    const now = Date.now(), was = ctx.cacheGet<Record<string, number>>('seen') ?? {}, seen: Record<string, number> = {};
    for (const e of j.events) if (e?.id) seen[e.id] = was[e.id] ?? now;
    ctx.cacheSet('seen', seen); ctx.setEvents(fileNu(j.events, now, seen));
  },
});

import type { AdapterContext } from '../../../../server/src/core/adapter.ts';
import { busDepartures, busStopsNear } from './_delijn-stops.ts';

/**
 * The next trains to leave an NMBS station, for the list on a station's card (the engine's /api/predictions). From
 * iRail's board of the station: the time with the delay NMBS reports, the platform, and where the train is going.
 * Trains that are cancelled are left out.
 */
const sec = (v: unknown) => (Number(v) || 0) * 1000;
export async function departures(ctx: Pick<AdapterContext, 'json'>, stop: string, limit = 12) {
  if (!/^BE\.NMBS\.\d{6,12}$/.test(stop)) throw new Error('not a station');
  const j = await ctx.json<any>(`https://api.irail.be/v1/liveboard/?id=${stop}&format=json&lang=nl&arrdep=departure`), now = Date.now(), out = [];
  for (const d of j?.departures?.departure ?? []) {
    if (d.canceled === '1') continue; const late = sec(d.delay), t = sec(d.time) + late; if (t < now - 60e3) continue;
    const kind = String(d.vehicleinfo?.type ?? ''), track = d.platform && d.platform !== '?' ? `spoor ${d.platform}` : '';
    out.push({ route: kind, name: kind, color: '#1a5fb4', headsign: `${kind} ${d.station}`.trim(), dir: 0, minutes: Math.max(0, Math.round((t - now) / 60e3)), t, status: [late >= 60e3 ? `+${Math.round(late / 60e3)} min` : '', track].filter(Boolean).join(' · '), basis: 'estimated' as const });
  }
  return out.sort((a, b) => a.t - b.t).slice(0, limit);
}
/**
 * What the engine's /api/predictions route calls: the feed whose connection to borrow, and the question to ask with it.
 * A stop of De Lijn is answered from its timetable, which is already here. `near` gives /api/near the bus stops, which
 * are not on the map.
 */
export const PREDICTIONS = { adapter: 'nmbs-stations', run: async (ctx: AdapterContext, stop: string) => (stop.startsWith('DELIJN.') ? busDepartures(stop) : departures(ctx, stop)), near: busStopsNear };

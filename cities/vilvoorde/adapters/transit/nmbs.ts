import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';
import { join } from 'node:path';
import { tilesDir } from '../../../../server/src/core/load.ts';
import { place, type Place, type Stop } from './_trains.ts';
import { loadRails, route, type Rails } from './_rails.ts';

/**
 * NMBS trains that call at Vilvoorde or at the airport, placed between their stops. NMBS publishes no positions of
 * trains, so these are worked out: iRail (api.irail.be, run by volunteers on NMBS's data) gives each train's calls
 * with the delay it has now, and the train is put between two calls as far along as the time is: along the rails, by
 * the shortest way over the network the bake makes (bake/rails.py), or on the straight line where that is not known.
 * That is an estimate and is marked so. Trains that pass through without calling at either station are not seen.
 * iRail asks for at most three requests a second: this asks for the two stations' boards every two minutes, and for a
 * train's calls when it is first seen and every three minutes while it is on the map, a few at a time.
 */
const API = 'https://api.irail.be/v1', BOARD_MS = 120e3, PER_POLL = 4;
/** A call with how late the train arrives at it and leaves it (ms), as iRail gives them. */
export type Call = Stop & { late: [arr: number, dep: number] };
/** How many minutes late a train is where it is placed: the delay it leaves the stop it stands at with, or the one it arrives with at the stop it is on its way to, or stands at as its last. */
export const delayAt = (stops: Call[], p: Place) => { const s = stops.find((s) => s.name === p.stop); return s ? Math.round(s.late[p.stopped && s !== stops[stops.length - 1] ? 1 : 0] / 60e3) : undefined; };
interface Train { id: string; label: string; number: string; to: string; stops: Call[]; at: number; /** when the board has it at its station */ when: number }
const trains = new Map<string, Train>(); let boardAt = 0;
/** the rails, read once (null: not baked), and the course found between two stations, by their names */
let net: Rails | null | undefined; const legs = new Map<string, [number, number, 0 | 1][] | null>();
export function course(a: Stop, b: Stop) {
  // only between stations near enough to the map to matter
  if (!inBounds(a.lat, a.lon, 0.3) || !inBounds(b.lat, b.lon, 0.3)) return null;
  if (net === undefined) net = loadRails(join(tilesDir(), 'rail/graph.json.gz')); if (!net) return null;
  const k = a.name + '|' + b.name; let p = legs.get(k); if (p === undefined) { p = route(net, [a.lat, a.lon], [b.lat, b.lon]); legs.set(k, p); } return p;
}
const sec = (v: unknown) => (Number(v) || 0) * 1000;
/** Of the trains a board has leaving within the hour: how many, how many five minutes late or more, how many cancelled, and the longest delay. */
export function boardStats(departures: any[], now: number) {
  let n = 0, late = 0, cancelled = 0, worst = 0;
  for (const d of departures) {
    const t = sec(d.time), delay = sec(d.delay) / 60e3; if (t < now || t > now + 3600e3) continue; n++;
    if (d.canceled === '1') cancelled++; else { if (delay >= 5) late++; worst = Math.max(worst, delay); }
  }
  return { departures: n, late, cancelled, worstMin: Math.round(worst) };
}

/**
 * The feed for the trains that call at some stations. Another city in Belgium can use it with its own stations (Brussels
 * did, before it read the NMBS's own feed): `callsMs` is how often a train's calls are asked for again, longer where many trains are followed.
 */
export const nmbsTrains = (STATIONS: string[], CALLS_MS = 180e3) => defineAdapter({
  id: 'nmbs-trains',
  intervalMs: 15e3,
  staleAfterMs: 5 * 60e3,
  async poll(ctx) {
    const now = Date.now();
    if (now - boardAt > BOARD_MS) {
      const leaving: any[] = [];
      for (const st of STATIONS) for (const ad of ['departure', 'arrival']) {
        const j = await ctx.json<any>(`${API}/liveboard/?station=${encodeURIComponent(st)}&format=json&lang=nl&arrdep=${ad}`);
        if (ad === 'departure') leaving.push(...(j?.departures?.departure ?? []));
        for (const d of j?.[ad + 's']?.[ad] ?? []) if (typeof d.vehicle === 'string' && d.canceled !== '1' && !trains.has(d.vehicle)) trains.set(d.vehicle, { id: d.vehicle, label: String(d.vehicleinfo?.type ?? 'Trein'), number: String(d.vehicleinfo?.number ?? ''), to: '', stops: [], at: 0, when: sec(d.time) + sec(d.delay) });
      }
      // how the boards stand, for the city's rules: nothing more is asked of iRail for it
      ctx.env('trains', boardStats(leaving, now), now, 'observed');
      boardAt = now;
    }
    // the trains whose calls are oldest first, and of those never asked the one nearest its station; one not on the map for the next hour waits
    const due = [...trains.values()].filter((t) => now - t.at > (t.stops.length && !onMapSoon(t, now) ? 10 * CALLS_MS : CALLS_MS)).sort((a, b) => a.at - b.at || Math.abs(a.when - now) - Math.abs(b.when - now)).slice(0, PER_POLL);
    for (const t of due) {
      // a train the board names but iRail cannot find (an extra train, a renumbered one) is let go: it must not hold up the others
      const j = await ctx.json<any>(`${API}/vehicle/?id=${encodeURIComponent(t.id)}&format=json&lang=nl`).catch((e) => { ctx.log(`${t.id} left out: ${String((e as Error).message).slice(0, 60)}`); return null; });
      if (!j) { trains.delete(t.id); continue; }
      const list: any[] = j?.stops?.stop ?? [];
      t.stops = list.filter((s) => s.arrivalCanceled !== '1' && s.departureCanceled !== '1').map((s) => ({ name: String(s.station), lat: +s.stationinfo?.locationY, lon: +s.stationinfo?.locationX, arr: sec(s.scheduledArrivalTime) + sec(s.arrivalDelay), dep: sec(s.scheduledDepartureTime) + sec(s.departureDelay), late: [sec(s.arrivalDelay), sec(s.departureDelay)] as [number, number] })).filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon) && s.arr > 0);
      for (let i = 0; i + 1 < t.stops.length; i++) t.stops[i].path = course(t.stops[i], t.stops[i + 1]);
      t.to = t.stops[t.stops.length - 1]?.name ?? ''; t.at = now;
    }
    const out: Entity[] = [];
    for (const t of trains.values()) {
      if (!t.stops.length) continue;
      if (now > t.stops[t.stops.length - 1].arr + 60e3) { trains.delete(t.id); continue; }
      const p = place(t.stops, now); if (!p || !inBounds(p.lat, p.lon)) continue;
      out.push({
        id: `nmbs-trains:${t.id}`, kind: 'commuter', source: 'nmbs-trains', basis: 'estimated', label: t.label, lat: p.lat, lon: p.lon, heading: p.heading, speed: p.speed, t: now, expires: now + 60e3,
        props: { route: t.label, to: t.to, stop: p.stop, status: p.stopped ? 'STOPPED_AT' : 'IN_TRANSIT_TO', train: t.number, agency: 'NMBS', color: '#1a5fb4', delay: delayAt(t.stops, p), underground: p.underground || undefined },
      });
    }
    ctx.setEntities(out);
  },
});
export default nmbsTrains(['Vilvoorde', 'Brussels Airport - Zaventem']);

/** Whether a train is on the map now or will be within the hour, going by its calls. */
function onMapSoon(t: Train, now: number) { for (let m = 0; m <= 60; m += 2) { const p = place(t.stops, now + m * 60e3); if (p && inBounds(p.lat, p.lon)) return true; } return false; }

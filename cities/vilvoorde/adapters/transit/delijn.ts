import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';
import { CITY } from '../../../../shared/city.ts';
import { gtfsRoutes, pb, tripDelays, vehiclePositions, type GtfsRoute } from '../../../../server/src/adapters/transit/_gtfs.ts';
import { hasTimetable, readTimetable, setDelays, setTimetable, type Timetable } from './_delijn-stops.ts';
import { kindOf } from '../../../../server/src/adapters/transit/gtfs-rt.ts';

/**
 * De Lijn's buses and trams, from its GTFS-realtime feed (data.delijn.be, "De Lijn GTFS Realtime - v3"). The feed covers
 * all of Flanders and is cut to the city's bounds here. It wants a key in a header, which the engine's own transit feed
 * (city.json "transit") cannot send, so this is a feed of the city's own.
 *   DELIJN_KEY          a key of the product "De Lijn GTFS Realtime". Without it the feed is dormant.
 *   DELIJN_STATIC_KEY   optional: a key of the product "De Lijn GTFS Static", for line numbers and colours. Without it a
 *                       bus is labelled with the feed's route id.
 * As seen on 8 December 2026: about 900 vehicles in all of Flanders, each with a place, a bearing and a trip, and no
 * route. The trip's name begins with the line ("3220_245_..."), and the timetable names each line twice, once per
 * direction ("32200", "32201"), with the same number and colour: that is how a bus gets its number here.
 * The timetable is 180 MB, so it is fetched beside the poll, never inside it, and its routes are kept for a week.
 */
const RT = 'https://api.delijn.be/gtfs/v3/realtime?position=true', STATIC = 'https://api.delijn.be/gtfs/static/v3/gtfs_transit.zip', WEEK = 7 * 24 * 3600e3;
let fetching = false;
// The bus stops and their departures (./_delijn-stops.ts) are cut from the same timetable, with the delays this feed carries.
// ponytail: Vilvoorde only. Brussels borrows this feed and its bounds hold several times the stops: measure the memory
// and the read before switching it on there.
const STOPS = CITY.id === 'vilvoorde';
const OCC = ['empty', 'many seats available', 'few seats available', 'standing room only', 'crushed standing room only', 'full', 'not accepting passengers'];

export default defineAdapter({
  id: 'delijn-vehicles',
  intervalMs: 20e3,
  staleAfterMs: 150e3,
  requires: ['DELIJN_KEY'],
  optional: ['DELIJN_STATIC_KEY'],
  async poll(ctx) {
    const buf = await ctx.buffer(RT, { timeoutMs: 15e3, headers: { 'Ocp-Apim-Subscription-Key': ctx.secret('DELIJN_KEY')! } }), d = vehiclePositions(buf), now = Date.now();
    if (!d.vehicles.length) { const n = pb(buf).get(2)?.length ?? 0; if (n) throw new Error(`the feed has ${n} entities and no vehicle positions among them`); }
    // buses show at once, with their numbers as soon as the timetable is in; a failed download is tried again in an hour
    const routes = ctx.cacheGet<Record<string, GtfsRoute>>('routes'), sk = ctx.secret('DELIJN_STATIC_KEY');
    if (STOPS) { if (!hasTimetable()) setTimetable(ctx.cacheGet<Timetable>('timetable') ?? null); setDelays(tripDelays(buf)); }
    if ((!routes || (STOPS && !hasTimetable())) && sk && !fetching && !ctx.cacheGet('routes-wait')) {
      fetching = true;
      void ctx.buffer(STATIC, { timeoutMs: 180e3, maxBytes: 400e6, headers: { 'Ocp-Apim-Subscription-Key': sk } })
        .then(async (zip) => { ctx.cacheSet('routes', gtfsRoutes(zip), WEEK); if (!STOPS) return; const t = await readTimetable(zip, inBounds); setTimetable(t); ctx.cacheSet('timetable', t, WEEK); ctx.log(`timetable read: ${t.stops.length} stops, ${t.trips.length} trips`); })
        .catch((e) => { ctx.log('timetable not read: ' + (e as Error).message); ctx.cacheSet('routes-wait', 1, 3600e3); }).finally(() => { fetching = false; });
    }
    const out: Entity[] = [], late = tripDelays(buf);
    for (const v of d.vehicles) {
      if (!v.id || !inBounds(v.lat, v.lon, 0.02)) continue;
      const t = v.t ?? d.t ?? now; if (now - t > 10 * 60e3) continue;
      const line = v.route ?? v.trip?.split('_')[0] ?? '', r = routes?.[line] ?? routes?.[line + '0'] ?? routes?.[line + '1'], kind = kindOf(r?.type), short = r?.short ?? '';
      out.push({
        id: `delijn-vehicles:${v.id}`, kind, source: 'delijn-vehicles', basis: 'observed', label: short || 'De Lijn',
        lat: v.lat, lon: v.lon, heading: v.bearing, speed: v.speed, t, expires: now + 120e3,
        props: { route: short || undefined, agency: 'De Lijn', vehicle: v.label ?? v.id, color: r?.color, delay: v.trip && late.has(v.trip) ? Math.round(late.get(v.trip)! / 60) : undefined, occupancy: v.occupancy == null ? undefined : OCC[v.occupancy] },
      });
    }
    ctx.setEntities(out);
  },
});

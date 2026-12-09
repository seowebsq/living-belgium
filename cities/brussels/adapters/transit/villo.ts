import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';
import { title } from './_mivb.ts';

const BASE = 'https://api.cyclocity.fr/contracts/bruxelles/gbfs/v2';
let info: any[] | undefined, infoAt = 0;

/** "002 - LEOPOLD II" as a sign would have it: no number in front, title case, and a king's number (II to XX) back in capitals. */
export const villoName = (s: unknown) => title(String(s).replace(/^\d+\s*-\s*/, '')).replace(/\b(I{2,3}|IV|VI{0,3}|IX|XI{0,3}|XI?V|XVI{0,3}|XIX|XX)\b/gi, (m) => m.toUpperCase());

/** Villo's stations with what stands in them now. `feed` is the feed's own time, used where a station gives none. */
export function docks(info: any[], status: any[], feed: number): Entity[] {
  const by = new Map<string, any>(status.map((x) => [x.station_id, x])), out: Entity[] = [];
  for (const s of info) {
    const x = by.get(s.station_id); if (!x || !x.is_installed || !inBounds(s.lat, s.lon)) continue;
    const ebikes = (x.vehicle_types_available ?? []).find((v: any) => v.vehicle_type_id === 'electrical')?.count ?? 0;
    out.push({
      id: 'villo:' + s.station_id, kind: 'bikeshare', source: 'villo', label: villoName(s.name), lat: s.lat, lon: s.lon,
      t: x.last_reported > 1e9 ? x.last_reported * 1000 : feed, basis: 'observed', expires: Date.now() + 15 * 60e3,
      props: { bikes: x.num_bikes_available, ebikes, docks: x.num_docks_available, capacity: s.capacity, status: !x.is_renting && !x.is_returning ? 'Buiten dienst' : !x.is_renting ? 'Alleen terugbrengen' : !x.is_returning ? 'Alleen ophalen' : undefined, url: 'https://www.villo.be/' },
    });
  }
  return out;
}

/** Villo, Brussels's shared bicycles (JCDecaux, GBFS, no key). The status says it changes within seconds; a minute is polite. */
export default defineAdapter({
  id: 'villo',
  intervalMs: 60e3,
  async poll(ctx) {
    if (!info || Date.now() - infoAt > 6 * 3600e3) { info = (await ctx.json<any>(`${BASE}/station_information.json`)).data.stations; infoAt = Date.now(); }
    const s = await ctx.json<any>(`${BASE}/station_status.json`), out = docks(info!, s.data.stations, s.last_updated * 1000);
    if (!out.length) throw new Error('no Villo stations in feed');
    ctx.setEntities(out);
  },
});

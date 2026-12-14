import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';

/**
 * The shared scooters and bicycles standing free in the streets: Dott and Bolt, from the GBFS feeds both publish
 * without a key. Some eight thousand vehicles are too many to draw and say little one by one, so the map gets how
 * many stand in each block of 300 m, at the middle of where they stand. A vehicle's number is not kept, nor any
 * vehicle that is reserved or switched off. Dott asks for five minutes between readings.
 *
 * Dormant until SHARED_VEHICLES_PERMISSION is set: neither feed names a licence, Dott's published API terms forbid
 * passing its data on or any commercial benefit from it, and Bolt gives access on request (read 11 December 2026).
 * Set it only once both companies have agreed to this use.
 */
const FEEDS = [
  { name: 'Dott', base: 'https://gbfs.api.ridedott.com/public/v2/brussels', ext: '.json' },
  { name: 'Bolt', base: 'https://mds.bolt.eu/gbfs/2/336', ext: '' },
];
const CELL = 300, DLAT = CELL / 111320, DLON = CELL / (111320 * Math.cos((50.85 * Math.PI) / 180));
let kinds: Record<string, string> = {}, kindsAt = 0;

/** How many scooters and bicycles stand in each block: `bikes` as the feeds give them, `scooter` says which types are scooters. */
export function blocks(bikes: any[], scooter: (type: string) => boolean, now: number): Entity[] {
  const by = new Map<string, { lat: number; lon: number; scooters: number; bikes: number }>();
  for (const b of bikes ?? []) {
    const lat = +b.lat, lon = +b.lon; if (b.is_disabled || b.is_reserved || !Number.isFinite(lat) || !Number.isFinite(lon) || !inBounds(lat, lon)) continue;
    const key = `${Math.floor(lat / DLAT)}_${Math.floor(lon / DLON)}`, c = by.get(key) ?? { lat: 0, lon: 0, scooters: 0, bikes: 0 }; by.set(key, c);
    c.lat += lat; c.lon += lon; if (scooter(String(b.vehicle_type_id ?? ''))) c.scooters++; else c.bikes++;
  }
  return [...by].map(([key, c]): Entity => {
    const n = c.scooters + c.bikes;
    return { id: 'shared-vehicles:' + key, kind: 'bikeshare', source: 'shared-vehicles', basis: 'observed', label: `${n} ${n === 1 ? 'deelvoertuig' : 'deelvoertuigen'}`, lat: c.lat / n, lon: c.lon / n, t: now, expires: now + 20 * 60e3,
      props: { bikes: c.bikes, scooters: c.scooters || undefined, titles: { fr: `${n} ${n === 1 ? 'véhicule partagé' : 'véhicules partagés'}`, en: `${n} shared ${n === 1 ? 'vehicle' : 'vehicles'}` } } };
  });
}

export default defineAdapter({
  id: 'shared-vehicles',
  requires: ['SHARED_VEHICLES_PERMISSION'],
  intervalMs: 5 * 60e3,
  staleAfterMs: 30 * 60e3,
  async poll(ctx) {
    const now = Date.now(), all: any[] = []; let failed = '';
    if (now - kindsAt > 24 * 3600e3) {
      const next: Record<string, string> = {};
      for (const f of FEEDS) try { for (const t of (await ctx.json<any>(`${f.base}/vehicle_types${f.ext}`)).data?.vehicle_types ?? []) next[t.vehicle_type_id] = t.form_factor; } catch { /* its types: a vehicle of an unknown type counts as a scooter, as nearly all are */ }
      if (Object.keys(next).length) { kinds = next; kindsAt = now; }
    }
    // one company's feed failing leaves the other's on the map
    for (const f of FEEDS) try { all.push(...((await ctx.json<any>(`${f.base}/free_bike_status${f.ext}`, { timeoutMs: 30e3 })).data?.bikes ?? [])); } catch (e) { failed += ` ${f.name}: ${(e as Error).message}`; }
    const out = blocks(all, (t) => kinds[t] !== 'bicycle', now);
    if (!out.length) throw new Error('no shared vehicle inside the bounds.' + failed);
    ctx.setEntities(out);
    const sum = (k: 'bikes' | 'scooters') => out.reduce((s, e) => s + (Number((e.props as any)[k]) || 0), 0);
    ctx.env('shared', { scooters: sum('scooters'), bikes: sum('bikes') });
  },
});

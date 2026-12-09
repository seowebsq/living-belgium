import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type CityEvent } from '../../../../shared/model.ts';

const URL_ = 'https://data.mobility.brussels/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&srsName=EPSG:4326&typeNames=bm_traffic:events', MAX = 300;

/** What is on now: a street shut in one or both directions is a closure and comes first; closed lanes are not. Titles are the service's own Dutch. */
export function works(features: any[], now: number): CityEvent[] {
  const out: CityEvent[] = [];
  for (const f of features) {
    const p = f.properties ?? {}, [lon, lat] = f.geometry?.coordinates ?? [], start = Date.parse(p.start_time), end = Date.parse(p.end_time);
    if (!p.is_active || p.fid == null || typeof lat !== 'number' || !inBounds(lat, lon) || !Number.isFinite(start) || !Number.isFinite(end) || end < now) continue;
    const l = String(p.consequences_nl ?? '').split('|').map((s) => s.trim()).filter(Boolean), closed = /rijrichtingen afgesloten|afgesloten rijrichting/i.test(p.consequences_nl ?? '') || p.importance === '3';
    const fr = String(p.location_fr ?? '').trim(), nl = String(p.location_nl ?? '').trim();
    out.push({
      id: `brussels-works:${p.fid}`, kind: closed ? 'road-closure' : 'construction', source: 'brussels-works', title: l.length ? l.slice(0, 2).join(', ') + (l.length > 2 ? ', …' : '') : 'Wegenwerken',
      lat, lon, place: !nl || fr === nl ? fr : !fr ? nl : `${fr} - ${nl}`, t: Date.parse(p.last_update) || start, start, end, severity: closed ? 1 : 0, basis: 'scheduled', expires: now + 2 * 3600e3, props: {},
    });
  }
  return out.sort((a, b) => b.severity - a.severity || (a.start ?? 0) - (b.start ?? 0)).slice(0, MAX);
}

/** Roadworks on Brussels's streets, from Brussels Mobility's open map service (no key). */
export default defineAdapter({
  id: 'brussels-works',
  intervalMs: 15 * 60e3,
  async poll(ctx) {
    const j = await ctx.json<{ features?: any[] }>(URL_, { timeoutMs: 40e3 });
    if (!j.features) throw new Error('no features in the answer');
    ctx.setEvents(works(j.features, Date.now()));
  },
});

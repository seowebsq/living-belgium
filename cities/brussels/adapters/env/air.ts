import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { CITY } from '../../../../shared/city.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';
import { readings } from '../../../../server/src/adapters/env/_readings.ts';

const near = encodeURIComponent(JSON.stringify({ center: { type: 'Point', coordinates: [CITY.center.lon, CITY.center.lat] }, radius: 15 }));
const URL_ = `https://geo.irceline.be/sos/api/v1/timeseries?expanded=true&near=${near}`, FRESH = 3 * 3600e3;
/** irCEL's phenomenon ids, in the order shown. */
const WANT: [id: string, name: string][] = [['8', 'Stikstofdioxide'], ['5', 'Fijnstof PM10'], ['6001', 'Fijnstof PM2.5'], ['7', 'Ozon']];

/** One sensor for each station in bounds that has a wanted reading from the last three hours; of two series, the newer. */
export function stations(series: any[], now: number): Entity[] {
  const by = new Map<number, { label: string; lat: number; lon: number; v: Map<string, { t: number; value: number; unit: string }> }>();
  for (const s of series) {
    const ph = String(s.parameters?.phenomenon?.id), last = s.lastValue, p = s.station?.properties, [lon, lat] = s.station?.geometry?.coordinates ?? [];
    if (!WANT.some(([id]) => id === ph) || !p || typeof last?.value !== 'number' || now - last.timestamp > FRESH || typeof lat !== 'number' || !inBounds(lat, lon)) continue;
    const st = by.get(p.id) ?? { label: String(p.label).replace(/^\S+\s+-\s+/, ''), lat, lon, v: new Map() }; by.set(p.id, st);
    if ((st.v.get(ph)?.t ?? 0) < last.timestamp) st.v.set(ph, { t: last.timestamp, value: last.value, unit: s.uom });
  }
  return [...by].map(([id, st]): Entity => ({
    id: 'irceline:' + id, kind: 'sensor', source: 'irceline', label: 'Luchtmeetpunt ' + st.label, lat: st.lat, lon: st.lon,
    t: Math.max(...[...st.v.values()].map((x) => x.t)), basis: 'observed', expires: now + FRESH,
    props: { readings: readings(WANT.filter(([ph]) => st.v.has(ph)).map(([ph, name]) => [name, st.v.get(ph)!.value, st.v.get(ph)!.unit])), url: 'https://www.irceline.be/' },
  }));
}

/** The air at the official measuring stations (irCEL-CELINE's open timeseries service, no key). Values are hourly. */
export default defineAdapter({
  id: 'irceline',
  intervalMs: 30 * 60e3,
  staleAfterMs: 3 * 3600e3,
  async poll(ctx) {
    const out = stations(await ctx.json<any[]>(URL_, { timeoutMs: 40e3 }), Date.now());
    if (!out.length) throw new Error('no fresh air readings in bounds');
    ctx.setEntities(out);
  },
});

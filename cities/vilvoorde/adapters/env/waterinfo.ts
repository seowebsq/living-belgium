import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { CITY } from '../../../../shared/city.ts';
import type { Entity } from '../../../../shared/model.ts';

/**
 * Water levels of the Zenne and the brooks around Vilvoorde, from waterinfo.be (the Flemish Environment Agency's gauges,
 * through its KiWIS service). The gauges inside the map's bounds that report a level are looked up once a day; their
 * last three hours are read every quarter of an hour, which is how often they report. A level is in metres above the
 * Belgian datum (TAW), as measured. The canal is not among them: it is another agency's, and kept at one level by locks.
 */
const K = 'https://download.waterinfo.be/tsmdownload/KiWIS/KiWIS?service=kisters&type=queryServices&format=json&datasource=1', DAY = 24 * 3600e3;
const b = CITY.bounds, BOX = `${b.west},${b.south},${b.east},${b.north}`;
interface Gauge { ts: string; no: string; name: string; lat: number; lon: number }
/** KiWIS answers a list as rows under a row of column names. */
const rows = (t: unknown): Record<string, string>[] => { if (!Array.isArray(t) || !Array.isArray(t[0])) return []; const [head, ...rest] = t as string[][]; return rest.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i]]))); };
/** "Haren/Zenne/Buda" reads better as "Zenne, Buda (Haren)". */
export const gaugeName = (s: string) => { const [town, water, ...where] = s.split('/').map((x) => x.trim()); return water ? `${water}${where.length ? ', ' + where.join(' ') : ''} (${town})` : s; };

export default defineAdapter({
  id: 'waterinfo-levels',
  intervalMs: 15 * 60e3,
  staleAfterMs: 2 * 3600e3,
  async poll(ctx) {
    let gauges = ctx.cacheGet<Gauge[]>('gauges');
    if (!gauges) {
      const st = rows(await ctx.json(`${K}&request=getStationList&bbox=${BOX}&returnfields=station_no`)).map((r) => r.station_no).filter((s) => /^[\w-]{1,20}$/.test(s));
      if (!st.length) throw new Error('no stations in the bounds');
      gauges = rows(await ctx.json(`${K}&request=getTimeseriesList&station_no=${st.join(',')}&stationparameter_name=H&ts_name=Pv.15&returnfields=ts_id,station_no,station_name,station_latitude,station_longitude`))
        .map((r) => ({ ts: r.ts_id, no: r.station_no, name: r.station_name, lat: +r.station_latitude, lon: +r.station_longitude })).filter((g) => /^\d+$/.test(g.ts) && Number.isFinite(g.lat) && Number.isFinite(g.lon));
      ctx.cacheSet('gauges', gauges, DAY);
    }
    if (!gauges.length) { ctx.setEntities([]); return; }
    const series = await ctx.json<{ ts_id: string; data: [string, number | null][] }[]>(`${K}&request=getTimeseriesValues&ts_id=${gauges.map((g) => g.ts).join(',')}&period=PT3H&returnfields=Timestamp,Value`), now = Date.now(), out: Entity[] = [];
    for (const g of gauges) {
      const d = (series.find((s) => String(s.ts_id) === g.ts)?.data ?? []).filter((r) => typeof r[1] === 'number') as [string, number][]; if (!d.length) continue;
      const [when, level] = d[d.length - 1], t = Date.parse(when); if (!Number.isFinite(t) || now - t > 6 * 3600e3) continue;
      // against the reading of about an hour before, when there is one
      const before = d.find((r) => t - Date.parse(r[0]) <= 65 * 60e3 && t - Date.parse(r[0]) >= 45 * 60e3), cm = before ? Math.round((level - before[1]) * 100) : null;
      out.push({
        id: `waterinfo-levels:${g.no}`, kind: 'gauge', source: 'waterinfo-levels', basis: 'observed', label: gaugeName(g.name), lat: g.lat, lon: g.lon, t, expires: now + 2 * 3600e3,
        props: { readings: [{ name: 'Waterpeil', value: level.toFixed(2), unit: 'm TAW' }, ...(cm == null ? [] : [{ name: 'Laatste uur', value: cm > 0 ? `+${cm}` : String(cm), unit: 'cm' }])], status: cm == null ? undefined : cm >= 2 ? 'stijgend' : cm <= -2 ? 'dalend' : 'stabiel' },
      });
    }
    ctx.setEntities(out);
  },
});

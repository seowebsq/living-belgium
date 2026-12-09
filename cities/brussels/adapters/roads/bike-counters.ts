import { defineAdapter, localTime } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';

const BASE = 'https://data.mobility.brussels/bike/api/counts/?request=', FRESH = 3600e3;
let devices: any[] | undefined, devicesAt = 0;
/** "Veeweidekaai 11 - 1070 Anderlecht" to the street alone. */
const street = (s: unknown) => String(s ?? '').split(' - ')[0].replace(/\s+\d+\w?$/, '').trim();

/** The counters that are on and counted within the hour. A counter gives whole numbers, so they are not rounded. */
export function counters(devices: any[], live: Record<string, any>, now: number): Entity[] {
  const out: Entity[] = [];
  for (const d of devices) {
    const p = d.properties ?? {}, [lon, lat] = d.geometry?.coordinates ?? [], c = live[p.device_name], t = c && localTime(String(c.cnt_time).replace(/\//g, '-').replace(' ', 'T'));
    if (!p.active || !c || !t || now - t > FRESH || typeof lat !== 'number' || !inBounds(lat, lon)) continue;
    const fr = street(p.road_fr), nl = street(p.road_nl);
    out.push({
      id: 'bike-counters:' + p.device_name, kind: 'sensor', source: 'bike-counters', label: 'Fietsteller ' + (!nl || fr === nl ? fr : !fr ? nl : `${fr} - ${nl}`), lat, lon, t, basis: 'observed', expires: now + FRESH,
      props: { readings: [{ name: 'Fietsers dit uur', value: c.hour_cnt, unit: '' }, { name: 'Fietsers vandaag', value: c.day_cnt, unit: '' }] },
    });
  }
  return out;
}

/** Brussels Mobility's bicycle counters in the road (no key). */
export default defineAdapter({
  id: 'bike-counters',
  intervalMs: 5 * 60e3,
  async poll(ctx) {
    if (!devices || Date.now() - devicesAt > 6 * 3600e3) { devices = (await ctx.json<any>(BASE + 'devices')).features; devicesAt = Date.now(); }
    const out = counters(devices!, (await ctx.json<any>(BASE + 'live')).data ?? {}, Date.now());
    if (!out.length) throw new Error('no bike counter counted within the hour');
    ctx.setEntities(out);
  },
});

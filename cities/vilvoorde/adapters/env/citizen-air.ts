import { defineAdapter, distM } from '../../../../server/src/core/adapter.ts';
import { CITY } from '../../../../shared/city.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';
import { readings } from '../../../../server/src/adapters/env/_readings.ts';

/**
 * Fine dust as people measure it at home: the sensors of Sensor.Community (data.sensor.community, no key), many times
 * as many as the official stations. One request gives the readings of the last five minutes round a point; the point
 * and the reach are the city's own, so another city uses this feed as it is (Brussels does).
 *
 * These stand on people's houses. The network rounds most places itself; here every place is rounded to a thousandth
 * of a degree (some 100 m), whatever the network gave. Nothing else of a sensor is kept but its readings.
 * They are cheap sensors: in fog and damp air they read too high. So they are named for what they are, are kept apart
 * from the official stations (source irceline), and no rule reads them.
 */
const b = CITY.bounds, KM = Math.ceil(distM(b.south, b.west, b.north, b.east) / 2000) + 1;
const URL_ = `https://data.sensor.community/airrohr/v1/filter/area=${CITY.center.lat},${CITY.center.lon},${KM}`, FRESH = 20 * 60e3, MAX = 300;
/** What is kept of a reading, and how it is named: the names of the official stations, so they read alike. */
const NAME: Record<string, string> = { P1: 'Fijnstof PM10', P2: 'Fijnstof PM2.5' };
const round = (v: number) => Math.round(v * 1000) / 1000;

/** One sensor for each outdoor place with a fine-dust reading, its newest. A sensor at its ceiling (999.9) is broken, not dirty air. */
export function citizenSensors(list: any[], now: number): Entity[] {
  const by = new Map<string, { lat: number; lon: number; t: number; v: Map<string, number> }>();
  for (const s of [...list].sort((x, y) => (String(x.timestamp) < String(y.timestamp) ? -1 : 1))) {
    const lat = Number(s.location?.latitude), lon = Number(s.location?.longitude), t = Date.parse(String(s.timestamp).replace(' ', 'T') + 'Z'), id = s.location?.id;
    if (id == null || s.location.indoor || !Number.isFinite(t) || now - t > FRESH || !Number.isFinite(lat) || !inBounds(lat, lon)) continue;
    const e = by.get(String(id)) ?? { lat: round(lat), lon: round(lon), t, v: new Map() };
    for (const d of s.sensordatavalues ?? []) { const v = Number(d.value); if (NAME[d.value_type] && Number.isFinite(v) && v >= 0 && v < 999) { e.v.set(d.value_type, v); e.t = Math.max(e.t, t); } }
    if (e.v.size) by.set(String(id), e);
  }
  return [...by].slice(0, MAX).map(([id, e]): Entity => ({
    id: 'sensor-community:' + id, kind: 'sensor', source: 'sensor-community', label: 'Fijnstofmeter van een burger', lat: e.lat, lon: e.lon, t: e.t, basis: 'observed', expires: now + FRESH,
    props: { readings: readings(Object.keys(NAME).filter((k) => e.v.has(k)).map((k) => [NAME[k], e.v.get(k), 'µg/m³'])), status: 'Burgermeting, plaats afgerond', url: 'https://sensor.community/' },
  }));
}

export default defineAdapter({
  id: 'sensor-community',
  intervalMs: 5 * 60e3,
  async poll(ctx) {
    const d = await ctx.json<any[]>(URL_, { timeoutMs: 30e3 }); if (!Array.isArray(d)) throw new Error('no list in the answer');
    // an empty list is a truthful answer where nobody has such a sensor
    ctx.setEntities(citizenSensors(d, Date.now()));
  },
});

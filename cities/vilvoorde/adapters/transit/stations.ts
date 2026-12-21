import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';

/**
 * The NMBS stations on the map, from iRail's list of stations. A station's card lists its next departures
 * (./_predictions.ts). The list hardly changes, so it is read twice a day. Bus stops are not here: there are
 * hundreds. They are in ./_delijn-stops.ts, off the map, for the screen and the list page.
 */
export default defineAdapter({
  id: 'nmbs-stations',
  intervalMs: 12 * 3600e3,
  staleAfterMs: 3 * 24 * 3600e3,
  async poll(ctx) {
    const j = await ctx.json<{ station?: any[] }>('https://api.irail.be/v1/stations/?format=json&lang=nl'), now = Date.now(), out: Entity[] = [];
    for (const s of j.station ?? []) {
      const lat = +s.locationY, lon = +s.locationX; if (!/^BE\.NMBS\.\d{6,12}$/.test(s.id ?? '') || !Number.isFinite(lat) || !Number.isFinite(lon) || !inBounds(lat, lon)) continue;
      out.push({ id: `nmbs-stations:${s.id}`, kind: 'station', source: 'nmbs-stations', basis: 'observed', label: String(s.name ?? s.standardname), lat, lon, t: now, expires: now + 2 * 24 * 3600e3, props: { stopId: s.id, names: ['NMBS'], colors: ['#1a5fb4'] } });
    }
    if (!out.length) throw new Error('no station inside the bounds in the list');
    ctx.setEntities(out);
  },
});

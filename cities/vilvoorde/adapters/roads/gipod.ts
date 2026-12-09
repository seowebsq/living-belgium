import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { CITY } from '../../../../shared/city.ts';
import type { CityEvent } from '../../../../shared/model.ts';

/**
 * Roadworks and other hindrance on the public road, from GIPOD, the Flemish register where towns, utilities and
 * contractors announce them (Digitaal Vlaanderen's open feature service, no key). What is taken is where it is, from
 * when until when, what it means for traffic ("Versmalde rijstroken", in GIPOD's own Dutch) and who announced it.
 * The free description is left out: it is written by hand and can name people. Shown: what is going on now or starts
 * within three days, the severe ones first, MAX of them at most.
 */
const b = CITY.bounds, URL_ = `https://geo.api.vlaanderen.be/GIPOD/ogc/features/v1/collections/HINDER_PUNT/items?f=json&limit=1000&bbox=${b.west},${b.south},${b.east},${b.north}`, SOON = 3 * 24 * 3600e3, MAX = 300;
/** "Versmalde rijstroken;Parkeerverbod" to a title of at most two of them. */
export const hindranceTitle = (c: unknown) => { const l = String(c ?? '').split(';').map((s) => s.trim()).filter(Boolean); return l.length ? l.slice(0, 2).join(', ') + (l.length > 2 ? ', …' : '') : 'Hinder op de weg'; };

export default defineAdapter({
  id: 'gipod-hindrances',
  intervalMs: 15 * 60e3,
  staleAfterMs: 2 * 3600e3,
  async poll(ctx) {
    const j = await ctx.json<{ features?: any[] }>(URL_, { timeoutMs: 40e3 }), now = Date.now(), out: CityEvent[] = [];
    for (const f of j.features ?? []) {
      const p = f.properties ?? {}, [lon, lat] = f.geometry?.coordinates ?? [], start = Date.parse(p.HindranceStart), end = Date.parse(p.HindranceEnd);
      if (typeof lat !== 'number' || typeof lon !== 'number' || !Number.isFinite(start) || !Number.isFinite(end) || end < now || start > now + SOON || !p.ZoneId) continue;
      const severe = p.SevereHindrance === true;
      out.push({
        id: `gipod-hindrances:${p.ZoneId}`, kind: severe ? 'road-closure' : 'construction', source: 'gipod-hindrances', title: hindranceTitle(p.Consequences), lat, lon,
        t: Date.parse(p.HindranceLastModifiedOn) || start, start, end, severity: severe ? 1 : 0, basis: 'scheduled', expires: now + 2 * 3600e3,
        props: { door: typeof p.HindranceOwner === 'string' ? p.HindranceOwner.slice(0, 80) : undefined },
      });
    }
    out.sort((x, y) => y.severity - x.severity || (x.start ?? 0) - (y.start ?? 0));
    ctx.setEvents(out.slice(0, MAX));
  },
});

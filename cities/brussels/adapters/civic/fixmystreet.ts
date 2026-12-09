import { defineAdapter, localTime } from '../../../../server/src/core/adapter.ts';
import { inBounds, type CityEvent } from '../../../../shared/model.ts';
import { wgs84 } from './_building.ts';

const URL_ = 'https://fixmystreet.brussels/api/incidents?page=0&size=100', KEEP = 26 * 3600e3;
/** The kinds of report that are about a public thing, by the first level of the English category, with the renderer's topic. */
const TOPIC: Record<string, string> = { 'Public furniture': 'other', Nature: 'tree', 'Public lighting': 'light', 'Public cleanliness': 'litter', Signage: 'sign', Road: 'pothole' };
const STATUS: Record<string, string> = { CREATED: 'gemeld', PROCESSING: 'in behandeling', CLOSED: 'afgehandeld' };

/** Reports of the last 26 hours about public things: what kind, which street, how far along. Nothing a person wrote. */
export function reports(list: any[], now: number): CityEvent[] {
  const out: CityEvent[] = [];
  for (const r of list) {
    const topic = TOPIC[String(r.category?.nameEn).split(' / ')[0]], t = localTime(String(r.creationDate).slice(0, 19)), c = r.location?.coordinates;
    if (!topic || r.privateLocation || r.visibility !== 'ALL' || !t || now - t > KEEP || typeof c?.x !== 'number' || typeof c?.y !== 'number') continue;
    const [lat, lon] = wgs84(c.x, c.y); if (!inBounds(lat, lon)) continue;
    const [a, b] = String(r.category.nameNl).split(' / '), status = STATUS[r.status] ?? 'gemeld', ad = r.location.address ?? {}, fr = String(ad.streetNameFr ?? ''), nl = String(ad.streetNameNl ?? '');
    out.push({
      id: `fixmystreet:${r.id}`, kind: '311', source: 'fixmystreet', title: b ? `${a}: ${b.toLowerCase()}` : a, detail: `Gemeld via Fix My Street, ${status}`, lat, lon,
      place: !nl || fr === nl ? fr : !fr ? nl : `${fr} - ${nl}`, t, start: t, severity: 0, basis: 'observed', expires: t + KEEP, props: { topic, status },
    });
  }
  return out;
}

/** What people report on Brussels's streets: a broken bollard, a dead lamp, dumped rubbish (fixmystreet.brussels, no key). */
export default defineAdapter({
  id: 'fixmystreet',
  intervalMs: 10 * 60e3,
  async poll(ctx) {
    const j = await ctx.json<any>(URL_, { timeoutMs: 40e3 }), list = j?._embedded?.response;
    if (!Array.isArray(list)) throw new Error('no reports in the answer');
    ctx.setEvents(reports(list, Date.now()));
  },
});

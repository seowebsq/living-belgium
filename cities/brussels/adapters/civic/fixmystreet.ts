import { defineAdapter, localTime } from '../../../../server/src/core/adapter.ts';
import { inBounds, type CityEvent } from '../../../../shared/model.ts';

/**
 * What people report on Brussels's streets, from the layer Brussels Mobility publishes as open data (CC0):
 * bm_maintenance_and_planning:fims. The site fixmystreet.brussels and its own API reserve all rights, so they are not read.
 * The open layer is some days behind and gives a day, not an hour, and the main kind of a report by number, not its
 * detail: so the map shows the newest reports of the last ten days by main kind, on the day they were made.
 */
const URL_ = 'https://data.mobility.brussels/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&srsName=EPSG:4326&typeNames=bm_maintenance_and_planning:fims&sortBy=createddate+D&count=300', KEEP = 10 * 86400e3;
/** The main kinds that are about a public thing, by the layer's number (read beside the service's own names on 11 December 2026), with the renderer's topic. Abandoned vehicles (1200) are left out. */
const KIND: Record<number, [title: string, topic: string]> = { 1001: ['Weg', 'pothole'], 1002: ['Openbare netheid', 'litter'], 1005: ['Signalisatie', 'sign'] };
/** Main kinds seen in the layer whose name was not established: shown as a report on the public space, without guessing which. */
const OTHER = new Set([1004, 1006, 1007]);
const STATUS: Record<string, string> = { CREATED: 'gemeld', PROCESSING: 'in behandeling', CLOSED: 'afgehandeld' };

/** Reports of the last ten days about public things: what kind, which street, how far along. Nothing a person wrote, no house number, no photograph. */
export function reports(features: any[], now: number): CityEvent[] {
  const out: CityEvent[] = [];
  for (const f of features) {
    const p = f?.properties ?? {}, [lon, lat] = f?.geometry?.coordinates ?? [], head = Number(p.head_category), kind = KIND[head] ?? (OTHER.has(head) ? ['Melding over de openbare ruimte', 'other'] as const : null);
    const day = /^\d{4}-\d\d-\d\d$/.test(String(p.createddate)) ? String(p.createddate) : '', t = day ? localTime(`${day}T12:00:00`) : undefined;
    if (!kind || p.fims_id == null || !t || now - t > KEEP || typeof lat !== 'number' || !inBounds(lat, lon)) continue;
    const status = STATUS[p.status] ?? 'gemeld', fr = String(p.road_fr ?? '').trim(), nl = String(p.road_nl ?? '').trim();
    out.push({
      id: `fixmystreet:${p.fims_id}`, kind: '311', source: 'fixmystreet', title: kind[0], detail: `Gemeld via Fix My Street op ${day.slice(8)}/${day.slice(5, 7)}, ${status}`, lat, lon,
      place: !nl || fr === nl ? fr : !fr ? nl : `${fr} - ${nl}`, t, start: t, severity: 0, basis: 'observed', expires: t + KEEP, props: { topic: kind[1], status },
    });
  }
  return out;
}

export default defineAdapter({
  id: 'fixmystreet',
  // the layer changes by the day
  intervalMs: 3 * 3600e3,
  async poll(ctx) {
    const j = await ctx.json<{ features?: any[] }>(URL_, { timeoutMs: 60e3 });
    if (!Array.isArray(j?.features)) throw new Error('no reports in the answer');
    ctx.setEvents(reports(j.features, Date.now()));
  },
});

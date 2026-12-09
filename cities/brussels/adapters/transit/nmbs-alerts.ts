import { defineAdapter, plain } from '../../../../server/src/core/adapter.ts';
import type { CityEvent } from '../../../../shared/model.ts';

const DAY = 24 * 3600e3;

/** What is wrong on the railway now, as the NMBS words it. Works planned for a weekend to come are left out: they are not today's news. */
export function disturbances(list: any[], now: number): CityEvent[] {
  const out: CityEvent[] = [];
  for (const d of list) {
    const t = Number(d.timestamp) * 1000, title = String(d.title ?? '').trim();
    if (d.type !== 'disturbance' || !title || !Number.isFinite(t) || now - t > DAY) continue;
    // iRail's own id is the place in its list (0, 1, 2…), which changes as messages come and go: the time it was issued does not
    out.push({ id: `nmbs-alerts:${d.timestamp}`, kind: 'transit-alert', source: 'nmbs-alerts', title, detail: plain(d.description, 300) || undefined, t, severity: 1, basis: 'observed', url: typeof d.link === 'string' && d.link.startsWith('https://') ? d.link : undefined, expires: now + 3600e3, props: {} });
  }
  return out;
}

/** The NMBS's disturbances, through iRail (api.irail.be, run by volunteers on the NMBS's data): one request every five minutes. They are of the whole country, and have no place on the map. */
export default defineAdapter({
  id: 'nmbs-alerts',
  intervalMs: 5 * 60e3,
  async poll(ctx) {
    const j = await ctx.json<any>('https://api.irail.be/v1/disturbances/?format=json&lang=nl');
    if (!j || typeof j !== 'object') throw new Error('no answer');
    ctx.setEvents(disturbances(j.disturbance ?? [], Date.now()));
  },
});

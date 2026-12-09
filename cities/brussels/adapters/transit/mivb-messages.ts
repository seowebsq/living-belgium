import { defineAdapter, localDate } from '../../../../server/src/core/adapter.ts';
import type { CityEvent } from '../../../../shared/model.ts';

const KEYED = 'https://api-management-opendata-production.azure-api.net/api';
/** A short, stable name for a text: the same message hangs at many stops under as many ids. */
const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };

/**
 * The MIVB's messages to travellers, as shown at its stops, once each with the lines they are about. Nearly all are works
 * that run for months ("Werken. Tot eind december, bus 36 omgeleid."): those are left out, as is the greeting. What is
 * left is a demonstration, a match, an event. A message that names today's date is marked `today`.
 */
export function messages(results: any[], now: number): CityEvent[] {
  const [, m, d] = localDate(now).split('-').map(Number), today = new RegExp(`(?<![\\d/])${d}/${m}(?!\\d)`), by = new Map<string, { lines: Set<string>; priority: number }>();
  for (const r of results) {
    let text = '', lines: string[] = [];
    try { text = (JSON.parse(r.content) as any[]).map((p) => p?.text?.[0]?.nl ?? '').join(' ').replace(/\s+/g, ' ').trim(); lines = (JSON.parse(r.lines) as any[]).map((l) => String(l.id)); } catch { continue; }
    if (!text || /werken/i.test(text) || /^goede reis/i.test(text)) continue;
    const e = by.get(text) ?? { lines: new Set<string>(), priority: 0 }; lines.forEach((l) => e.lines.add(l)); e.priority = Math.max(e.priority, Number(r.priority) || 0); by.set(text, e);
  }
  return [...by].map(([text, e]): CityEvent => {
    const isToday = today.test(text);
    return { id: `mivb-messages:${hash(text)}`, kind: 'transit-alert', source: 'mivb-messages', title: text, t: now, severity: isToday ? 1 : 0, basis: 'observed', expires: now + 3600e3, props: { lines: [...e.lines].join(', ') || undefined, today: isToday || undefined } };
  }).sort((a, b) => b.severity - a.severity).slice(0, 100);
}

/** From the Belgian Mobility Open Data Portal, with the key the vehicles use (BMC_KEY): one request every ten minutes. */
export default defineAdapter({
  id: 'mivb-messages',
  intervalMs: 10 * 60e3,
  requires: ['BMC_KEY'],
  async poll(ctx) {
    const key = ctx.secret('BMC_KEY')!; if (key === 'anonymous') return ctx.setEvents([]);   // the open tier's 100 requests a day are the vehicles'
    const j = await ctx.json<any>(`${KEYED}/datasets/stibmivb/rt/TravellersInformation?limit=1000`, { headers: { 'bmc-partner-key': key }, timeoutMs: 30e3 });
    if (!Array.isArray(j?.results)) throw new Error('no results in the answer');
    ctx.setEvents(messages(j.results, Date.now()));
  },
});

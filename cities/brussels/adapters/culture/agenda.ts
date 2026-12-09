import { defineAdapter, localDate, localTime } from '../../../../server/src/core/adapter.ts';
import { inBounds, type CityEvent, type EventKind } from '../../../../shared/model.ts';

const API = 'https://api.brussels/api/agenda/0.0.1', TOKEN = 'https://api.brussels/api/token', DAY = 86400e3;
/** The agenda's main categories that are a performance or a gathering at an hour, by their English name, and what each is here.
 *  Left out on purpose: exhibitions, courses, sport and guided tours, which are opening hours or classes (540 of 640 on the day tried). */
const KIND: Record<string, EventKind> = { Concert: 'concert', Clubbing: 'concert', Show: 'theater', Theatre: 'theater', Cinema: 'film', Festival: 'festival', 'Markets & flea markets': 'market', 'Conferences and conventions': 'lecture' };
/** The service turns XML into JSON: one of something comes as an object, several as a list. */
const list = <T>(v: T | T[] | null | undefined): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const name = (t: any) => String(t?.nl?.name ?? t?.fr?.name ?? t?.en?.name ?? '').trim();

/**
 * What is on today: one event for each showing that has an hour. Taken: name, kind, place, hours, whether it is free or
 * sold out, and the agenda's own page. Left out: descriptions, pictures, and every telephone number and e-mail address.
 */
export function happenings(events: any[], day: string): CityEvent[] {
  const out: CityEvent[] = [], seen = new Set<string>();
  for (const e of events) {
    const kind = KIND[e.categories?.main?.translations?.en], loc = e.place?.location, title = name(e.translations);
    if (!kind || !title || e.is_canceled || e.is_online || e.publication_state !== 'public' || e.show_in_agenda === false || typeof loc?.lat !== 'number' || !inBounds(loc.lat, loc.lon)) continue;
    const fr = String(e.place.translations?.fr?.name ?? '').trim(), nl = String(e.place.translations?.nl?.name ?? '').trim();
    // on nearly every day of a year ("Met Cineville ga je eindeloos naar de film!", 365 dates): a standing offer, not a showing
    const dates = list<any>(e.dates); if (dates.length >= 150) continue;
    // the name in French and in English, only where it is another than the one shown
    const other = (l: string) => { const n = String(e.translations?.[l]?.name ?? '').trim(); return n && n !== title ? n : undefined; }, fr2 = other('fr'), en2 = other('en'), titles = fr2 || en2 ? { fr: fr2, en: en2 } : undefined;
    for (const d of dates) {
      // a day-long "00:00" without an end is a festival's umbrella, not a showing
      if (d.day !== day || d.is_canceled || !d.start || (d.start === '00:00:00' && !d.end)) continue;
      const start = localTime(`${day}T${d.start}`); if (!start) continue;
      let end = d.end ? localTime(`${day}T${d.end}`) : undefined; if (end && end <= start) end += DAY;
      // the service gives some showings twice
      const id = `agenda-brussels:${e.id}:${d.start.slice(0, 5).replace(':', '')}`; if (seen.has(id)) continue; seen.add(id);
      out.push({
        id, kind, source: 'agenda-brussels', title, lat: loc.lat, lon: loc.lon,
        place: !nl || fr === nl ? fr : !fr ? nl : `${fr} - ${nl}`, t: Date.parse(e.last_updated_at) || start, start, end, severity: e.is_high_capacity ? 1 : 0, basis: 'scheduled',
        url: e.translations?.nl?.agenda_url ?? undefined, expires: (end ?? start + 3 * 3600e3) + 600e3, props: { titles, free: e.is_free || undefined, status: e.is_soldout || d.is_soldout ? 'Uitverkocht' : undefined },
      });
    }
  }
  return out.sort((a, b) => a.start! - b.start!);
}

let token: { value: string; until: number } | undefined;

/** Concerts, theatre, films, festivals, markets and lectures of today, from agenda.brussels (visit.brussels' agenda, on the Region's API portal). */
export default defineAdapter({
  id: 'agenda-brussels',
  // a day's agenda is some 26 pages of half a megabyte: asked for every three hours, and it changes little within a day
  intervalMs: 3 * 3600e3,
  requires: ['AGENDA_BRUSSELS_KEY', 'AGENDA_BRUSSELS_SECRET'],
  async poll(ctx) {
    if (!token || token.until < Date.now() + 60e3) {
      const basic = Buffer.from(`${ctx.secret('AGENDA_BRUSSELS_KEY')}:${ctx.secret('AGENDA_BRUSSELS_SECRET')}`).toString('base64');
      const j = await ctx.json<any>(TOKEN, { method: 'POST', body: 'grant_type=client_credentials', headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' } });
      if (!j?.access_token) throw new Error('no access token in the answer');
      token = { value: j.access_token, until: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
    }
    const day = localDate(), headers = { authorization: `Bearer ${token.value}`, accept: 'application/json' }, all: any[] = [];
    for (let page = 1, pages = 1; page <= pages && page <= 60; page++) {
      // a refused token is forgotten, so the next poll asks for a new one
      const r = (await ctx.json<any>(`${API}/events/date?date=${day}&page=${page}`, { headers, timeoutMs: 40e3 }).catch((e) => { token = undefined; throw e; }))?.response;
      if (!r) throw new Error(`no response on page ${page}`);
      pages = Number(r.pageCount) || 1; all.push(...list<any>(r.results?.event));
    }
    if (!all.length) throw new Error('the agenda gave no events for today');
    ctx.setEvents(happenings(all, day));
  },
});

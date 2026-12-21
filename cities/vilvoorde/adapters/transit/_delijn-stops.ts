import { CITY } from '../../../../shared/city.ts';
import type { Entity } from '../../../../shared/model.ts';
import { gtfsRoutes, zipLines } from '../../../../server/src/adapters/transit/_gtfs.ts';

/**
 * De Lijn's bus stops and their next departures, from its timetable (GTFS Static) with the delays of its realtime feed.
 * De Lijn has a service that answers "what leaves from this stop" directly (Open Data Kern), but it wants another key;
 * this needs only the two the vehicles already use.
 *
 * The timetable is all of Flanders (9 million stop times, 1.4 GB unpacked), so it is read line by line and only the
 * stops inside the city's bounds are kept: for Vilvoorde 627 poles and 328,000 stop times (measured 17 December 2026).
 * The stops are not put on the map: there are too many. They are given to /api/near, for the screen and the list page.
 *
 * As seen on 17 December 2026: every field of every file is quoted, a trip has the same id in the timetable and in the
 * realtime feed (all 2,959 trips of the feed were found), and the days a service runs are all in calendar_dates.txt.
 */
export interface Timetable {
  /** when it was read, to tell an old one from a new one */
  t: number;
  /** poles: id, name, lat, lon */
  stops: [string, string, number, number][];
  /** trips that call at a pole here: id, service, line number, colour, where it goes */
  trips: [string, string, string, string, string][];
  /** per pole (same order as stops): trip index and departure in seconds after midnight, flat */
  times: number[][];
  /** yyyymmdd: the services that run that day */
  days: Record<string, string[]>;
}

const cells = (l: string) => l.slice(1, -1).split('","');
const hms = (s: string) => { const [h, m, x] = s.split(':'); return +h * 3600 + +m * 60 + (+x || 0); };

/** Cut the city's stops, their stop times, the trips that make them and the calendar out of De Lijn's timetable zip. */
export async function readTimetable(zip: Buffer, inside: (lat: number, lon: number) => boolean, now = Date.now()): Promise<Timetable> {
  const stops: Timetable['stops'] = [], at = new Map<string, number>();
  await zipLines(zip, 'stops.txt', (l) => { const c = cells(l), lat = +c[3], lon = +c[4]; if (Number.isFinite(lat) && Number.isFinite(lon) && inside(lat, lon)) { at.set(c[0], stops.length); stops.push([c[0], c[2], lat, lon]); } });
  if (!stops.length) throw new Error('no stop of the timetable is inside the bounds');
  const times: number[][] = stops.map(() => []), tripAt = new Map<string, number>(); let n = 0;
  await zipLines(zip, 'stop_times.txt', (l) => {
    // "trip","arrival","departure","stop",...: the stop is looked at first, for nine lines in ten are another city's
    const c = cells(l), s = at.get(c[3]); if (s === undefined) return;
    let k = tripAt.get(c[0]); if (k === undefined) { k = tripAt.size; tripAt.set(c[0], k); }
    times[s].push(k, hms(c[2])); n++;
  });
  if (!n) throw new Error('no stop time of the timetable is at a stop inside the bounds');
  const routes = gtfsRoutes(zip), trips: Timetable['trips'] = new Array(tripAt.size);
  await zipLines(zip, 'trips.txt', (l) => { const c = cells(l), k = tripAt.get(c[2]); if (k === undefined) return; const r = routes[c[0]]; trips[k] = [c[2], c[1], r?.short ?? '', r?.color ?? '', c[3]]; });
  for (let k = 0; k < trips.length; k++) trips[k] ??= ['', '', '', '', ''];
  const days: Timetable['days'] = {};
  await zipLines(zip, 'calendar_dates.txt', (l) => { const c = cells(l); if (c[2] === '1') (days[c[1]] ??= []).push(c[0]); });
  return { t: now, stops, trips, times, days };
}

let TT: Timetable | null = null, DELAYS = new Map<string, number>();
export const hasTimetable = () => !!TT;
export function setTimetable(t: Timetable | null) { TT = t && Array.isArray(t.stops) && Array.isArray(t.times) ? t : null; }
export function setDelays(d: Map<string, number>) { DELAYS = d; }

/** The city's date (yyyymmdd) and the moment its day began, for a time. ponytail: the two nights a year the clock changes, that day's buses are an hour off until 3 am. */
function day(now: number, back = 0) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: CITY.tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now - back * 86400e3).map((x) => [x.type, x.value]));
  return { key: `${p.year}${p.month}${p.day}`, start: now - back * 86400e3 - (+p.hour * 3600 + +p.minute * 60 + +p.second) * 1000 };
}

/**
 * The next buses to leave a stop: "DELIJN.<pole>.<pole>" names the poles of one stop (both sides of the street).
 * Timetable times of the services that run today (and of yesterday's that run past midnight), each moved by its trip's
 * delay where the realtime feed gives one.
 */
export function busDepartures(stop: string, now = Date.now(), limit = 12, tt = TT, delays = DELAYS) {
  if (!tt) return [];
  const want = new Set(stop.split('.').slice(1)), out: { route: string; name: string; color: string; headsign: string; dir: number; minutes: number; t: number; status: string; basis: 'estimated' | 'scheduled' }[] = [];
  for (const back of [0, 1]) {
    const d = day(now, back), on = new Set(tt.days[d.key] ?? []); if (!on.size) continue;
    tt.stops.forEach((s, i) => {
      if (!want.has(s[0])) return; const row = tt.times[i];
      for (let j = 0; j < row.length; j += 2) {
        const trip = tt.trips[row[j]]; if (!on.has(trip[1])) continue;
        const late = delays.get(trip[0]), t = d.start + (row[j + 1] + (late ?? 0)) * 1000; if (t < now - 30e3 || t > now + 3 * 3600e3) continue;
        out.push({ route: trip[2], name: trip[2], color: trip[3] || '#f3c300', headsign: trip[4], dir: 0, minutes: Math.max(0, Math.round((t - now) / 60e3)), t, status: late && late >= 60 ? `+${Math.round(late / 60)} min` : '', basis: late == null ? 'scheduled' : 'estimated' });
      }
    });
  }
  return out.sort((a, b) => a.t - b.t).slice(0, limit);
}

/** The bus stops within r metres, nearest first, the poles of one name as one stop (four poles and six stops at most). */
export function busStopsNear(lat: number, lon: number, r: number, now = Date.now(), tt = TT): (Entity & { d: number })[] {
  if (!tt) return [];
  const kLat = 111200, kLon = 111200 * Math.cos((lat * Math.PI) / 180), by = new Map<string, { d: number; lat: number; lon: number; ids: string[] }>();
  const near = tt.stops.map((s) => ({ s, d: Math.hypot((s[2] - lat) * kLat, (s[3] - lon) * kLon) })).filter((x) => x.d <= r).sort((a, b) => a.d - b.d);
  for (const { s, d } of near) { const g = by.get(s[1]); if (!g) by.set(s[1], { d, lat: s[2], lon: s[3], ids: [s[0]] }); else if (g.ids.length < 4 && d - g.d < 250) g.ids.push(s[0]); }
  return [...by].slice(0, 6).map(([name, g]) => ({ id: `delijn-stops:${g.ids[0]}`, kind: 'station', source: 'delijn-stops', basis: 'observed', label: name, lat: g.lat, lon: g.lon, t: tt.t, expires: now + 3600e3, props: { stopId: `DELIJN.${g.ids.join('.')}`, names: ['De Lijn'], colors: ['#f3c300'] }, d: Math.round(g.d) }));
}

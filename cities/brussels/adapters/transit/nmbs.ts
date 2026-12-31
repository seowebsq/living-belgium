import { csv, defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';
import { unzipRaw } from '../../../../server/src/adapters/transit/_gtfs.ts';
import { course } from '../../../vilvoorde/adapters/transit/nmbs.ts';
import { place, type Stop } from '../../../vilvoorde/adapters/transit/_trains.ts';

/**
 * NMBS trains through Brussels, from the NMBS's own feed on the Belgian Mobility Open Data Portal (data.belgianmobility.io):
 * one request gives every train running in the country with the times it now expects at its calls. The NMBS publishes no
 * positions, so a train is still placed between two calls as far along as the time is, along the rails where the bake
 * knows them (Vilvoorde's _trains.ts and _rails.ts), and marked as an estimate. Unlike the boards of two stations read
 * before, this sees the trains that pass through without calling.
 * For most calls the feed says only "as the timetable has it", so the timetable is read beside it, once a day (8 MB).
 * It holds a year of trains, 68 MB of calls once unpacked: only the trains the feed names are looked up in it, and kept
 * while the feed names them.
 *   BMC_KEY   the key the MIVB's vehicles use: this adds about 2,900 requests a day to their 4,300, of the 12,000 allowed.
 */
const OPEN = 'https://api-management-discovery-production.azure-api.net/api', KEYED = 'https://api-management-opendata-production.azure-api.net/api', DAY = 24 * 3600e3;
/** The stations whose departures are counted for the city's rules: Brussel-Noord and Brussel-Zuid, by the NMBS's numbers. */
const STATIONS = ['8812005', '8814001'];
/** The stations the delays tab gives a board of: Brussel-Noord, Brussel-Centraal and Brussel-Zuid. */
const BOARDS = ['8812005', '8813003', '8814001'];

export interface Timetable {
  /** by stop_id: a station and each of its platforms */
  stops: Map<string, { name: string; lat: number; lon: number }>;
  /** the trains looked up so far, by trip_id; a bus that replaces a train is marked */
  trips: Map<string, { label: string; number: string; bus: boolean }>;
  /** by trip_id, a train's planned calls as "sequence,stop_id,arrival,departure;" with the times in seconds of its day */
  calls: Map<string, string>;
}
const secs = (s: string) => { const [h, m, x] = String(s).split(':'); return +h * 3600 + +m * 60 + +(x ?? 0); };

/** The stations of the timetable. They are named in French there: the Dutch names come from its translations. */
export function stations(f: Record<string, Buffer>): Timetable['stops'] {
  const nl = new Map<string, string>(); for (const r of csv(String(f['translations.txt'] ?? ''))) if (r.table_name === 'stops' && r.field_name === 'stop_name' && r.language === 'nl') nl.set(r.field_value, r.translation);
  const stops: Timetable['stops'] = new Map(); for (const r of csv(String(f['stops.txt'] ?? ''))) { const lat = +r.stop_lat, lon = +r.stop_lon; if (r.stop_id && Number.isFinite(lat) && Number.isFinite(lon)) stops.set(r.stop_id, { name: nl.get(r.stop_name) ?? r.stop_name, lat, lon }); }
  return stops;
}

/** Each line of a file whose column `key` is one of `ids`, as its columns by name. The file is walked as bytes, so nothing of it is kept but the lines found. */
function* lines(file: Buffer | undefined, key: string, ids: Set<string>): Generator<Record<string, string>> {
  if (!file) return; const end = (i: number) => { const n = file.indexOf(10, i); return n < 0 ? file.length : n; };
  const head = file.toString('utf8', 0, end(0)).trim().split(','), k = head.indexOf(key), last = k === head.length - 1;
  for (let i = end(0) + 1, n: number; i < file.length; i = n + 1) {
    n = end(i);
    // the calls have the train last on the line: only that is read of the 600,000 lines that are not wanted
    if (last) { const c = file.lastIndexOf(44, n - 1); if (c < i || !ids.has(file.toString('latin1', c + 1, n).trim())) continue; }
    const line = file.toString('utf8', i, n), cols = line.includes('"') ? Object.values(csv(head.map((_, j) => j).join(',') + '\n' + line + '\n')[0] ?? {}) : line.trim().split(',');
    if (ids.has(cols[k])) yield Object.fromEntries(head.map((h, j) => [h, cols[j] ?? '']));
  }
}

/** Looks some trains up in the timetable's files and adds them to what is known: their kind and number, and their calls. One that is not found is known as nothing but a train. */
export function learn(tt: Timetable, f: Record<string, Buffer>, ids: Set<string>) {
  const routes = new Map<string, { short: string; bus: boolean }>(); for (const r of csv(String(f['routes.txt'] ?? ''))) routes.set(r.route_id, { short: r.route_short_name, bus: r.route_type === '3' });
  for (const id of ids) tt.trips.set(id, { label: 'Trein', number: '', bus: false });
  for (const r of lines(f['trips.txt'], 'trip_id', ids)) { const rt = routes.get(r.route_id); tt.trips.set(r.trip_id, { label: rt?.short || 'Trein', number: r.trip_short_name, bus: !!rt?.bus }); }
  const rows = new Map<string, string[]>();
  for (const r of lines(f['stop_times.txt'], 'trip_id', ids)) (rows.get(r.trip_id) ?? rows.set(r.trip_id, []).get(r.trip_id)!).push(`${r.stop_sequence},${r.stop_id},${secs(r.arrival_time)},${secs(r.departure_time)}`);
  for (const [id, r] of rows) tt.calls.set(id, r.join(';'));
}

const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Brussels', hour: '2-digit', hourCycle: 'h23' });
/** Where a timetable counts a day's times from: twelve hours before noon in Belgium on "20261214". */
export function dayStart(d: string) { const noon = Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8), 12); return noon - +hour.format(noon) * 3600e3; }

/** One call of a train: `station` is the NMBS's number for it, `delayMin` how late it is there (the feed's delay, or where it gives none the delay the train left the call before with), `skipped` a call that is cancelled. */
export interface Call extends Stop { station: string; delayMin: number; skipped: boolean }
/**
 * A train's calls with the times now expected, from one trip update of the feed and the timetable. A call the feed
 * gives no time for is taken from the timetable, as late as the train left the call before it. A train the timetable
 * does not know keeps only the calls the feed gives times for.
 */
export function calls(u: any, tt: Timetable): Call[] {
  const trip = u?.trip ?? {}, day = dayStart(String(trip.startDate ?? '')), gone = trip.scheduleRelationship === 3;
  const ups = new Map<number, any>(); for (const s of u?.stopTimeUpdate ?? []) ups.set(+s.stopSequence, s);
  const plan = (tt.calls.get(trip.tripId) ?? '').split(';').filter(Boolean).map((r) => { const [q, stop, a, d] = r.split(','); return { q: +q, stop, a: +a, d: +d }; }).sort((x, y) => x.q - y.q);
  const rows = plan.length ? plan : [...ups.values()].map((s) => ({ q: +s.stopSequence, stop: String(s.stopId), a: NaN, d: NaN })).sort((x, y) => x.q - y.q);
  const out: Call[] = []; let last = 0, lateMs = 0;
  for (const r of rows) {
    const s = ups.get(r.q), id = String(s?.stopId ?? r.stop), base = id.replace(/_\w+$/, ''), st = tt.stops.get(base) ?? tt.stops.get(id); if (!st) continue;
    const at = (x: any, planned: number) => (Number(x?.time) > 0 ? Number(x.time) * 1000 : day + planned * 1000 + lateMs);
    let arr = at(s?.arrival ?? s?.departure, r.a), dep = at(s?.departure ?? s?.arrival, r.d); if (!Number.isFinite(arr) || !Number.isFinite(dep)) continue;
    const skipped = gone || s?.scheduleRelationship === 1, delay = Number(s?.departure?.delay ?? s?.arrival?.delay);
    if (!skipped) { if (Number.isFinite(delay)) lateMs = delay * 1000; arr = Math.max(arr, last); dep = Math.max(dep, arr); last = dep; }
    out.push({ name: st.name, lat: st.lat, lon: st.lon, arr, dep, station: base.split(':').pop()!, delayMin: lateMs / 60e3, skipped });
  }
  return out;
}

/** Of the trains leaving some stations within the hour: how many, how many five minutes late or more, how many cancelled, and the longest delay. A train's last call is not a departure. */
export function board(trains: Call[][], stations: string[], now: number) {
  let n = 0, late = 0, cancelled = 0, worst = 0;
  for (const c of trains) for (const s of leaving(c, stations, now)) { n++; if (s.skipped) cancelled++; else { if (s.delayMin >= 5) late++; worst = Math.max(worst, s.delayMin); } }
  return { departures: n, late, cancelled, worstMin: Math.round(worst) };
}
/** A train's departures from some stations within the hour. */
const leaving = (c: Call[], stations: string[], now: number) => c.filter((s, i) => i < c.length - 1 && stations.includes(s.station) && s.dep >= now && s.dep <= now + 3600e3);

/** A train as the delays tab names it: `id` is its id on the map. */
export interface Train { id: string; name: string; calls: Call[] }
/** The trains leaving some stations within the hour cancelled or five minutes late or more, each once, at the first such station: the cancelled first, then the latest. */
export function troubled(trains: Train[], stations: string[], now: number, max = 8) {
  return trains.flatMap((t) => { const s = leaving(t.calls, stations, now).find((s) => s.skipped || s.delayMin >= 5); return s ? [{ id: t.id, train: t.name, to: t.calls[t.calls.length - 1].name, at: s.name, t: s.dep, delay: Math.round(s.delayMin), cancelled: s.skipped }] : []; })
    .sort((a, b) => +b.cancelled - +a.cancelled || b.delay - a.delay).slice(0, max);
}

/** the timetable as it was downloaded, when, and when trains were last looked up in it */
let zip: Buffer | undefined, read = 0, looked = 0; const tt: Timetable = { stops: new Map(), trips: new Map(), calls: new Map() };

export default defineAdapter({
  id: 'nmbs-trains',
  intervalMs: 30e3,
  staleAfterMs: 5 * 60e3,
  requires: ['BMC_KEY'],
  async poll(ctx) {
    const key = ctx.secret('BMC_KEY')!, anon = key === 'anonymous', feed = `${anon ? OPEN : KEYED}/gtfs/feed/nmbssncb`, headers: Record<string, string> = anon ? {} : { 'bmc-partner-key': key }, now = Date.now();
    if (!zip || now - read > DAY) {
      // yesterday's timetable serves until today's can be read: it is tried again in an hour
      try { const z = await ctx.buffer(`${feed}/static`, { headers, timeoutMs: 180e3, maxBytes: 60e6 }), stops = stations(unzipRaw(z, ['stops.txt', 'translations.txt'])); if (!stops.size) throw new Error('no stations in it'); zip = z; tt.stops = stops; tt.trips.clear(); tt.calls.clear(); read = now; }
      catch (e) { if (!zip) throw e; ctx.log('timetable not read: ' + (e as Error).message); read = now - DAY + 3600e3; }
    }
    const j = await ctx.json<any>(`${feed}/rt/trip-update`, { headers, timeoutMs: 20e3 }); if (!Array.isArray(j?.entity)) throw new Error('no trip updates in the answer');
    // trains the feed names for the first time are looked up together, at most every five minutes: it is a walk through 68 MB
    // ponytail: the server stands still for about half a second meanwhile. A worker thread, if that is ever noticed.
    const named = new Set<string>(j.entity.map((e: any) => e?.tripUpdate?.trip?.tripId).filter((id: unknown) => typeof id === 'string')), fresh = new Set([...named].filter((id) => !tt.trips.has(id)));
    if (fresh.size && (!tt.trips.size || now - looked > 5 * 60e3)) { learn(tt, unzipRaw(zip, ['routes.txt', 'trips.txt', 'stop_times.txt'], 300e6), fresh); looked = now; }
    for (const id of tt.trips.keys()) if (!named.has(id)) { tt.trips.delete(id); tt.calls.delete(id); }
    const all: Train[] = [], out: Entity[] = [];
    for (const e of j.entity) {
      const u = e?.tripUpdate, trip = tt.trips.get(u?.trip?.tripId); if (!u || !trip || trip.bus) continue; // one not looked up yet waits its turn
      const c = calls(u, tt), id = `nmbs-trains:${trip.number || u.trip.tripId}`; if (!c.length) continue; all.push({ id, name: `${trip.label} ${trip.number}`.trim(), calls: c });
      const stops = c.filter((s) => !s.skipped), rough = place(stops, now); if (!rough || !inBounds(rough.lat, rough.lon, 0.3)) continue;
      // the rails' course is looked for only between the two calls the train is between now
      const i = stops.findIndex((s, k) => now > s.dep && !!stops[k + 1] && now < stops[k + 1].arr); if (i >= 0) stops[i].path = course(stops[i], stops[i + 1]);
      const p = i >= 0 ? place(stops, now) : rough; if (!p || !inBounds(p.lat, p.lon)) continue;
      const { label, number } = trip;
      out.push({
        id: `nmbs-trains:${number || u.trip.tripId}`, kind: 'commuter', source: 'nmbs-trains', basis: 'estimated', label, lat: p.lat, lon: p.lon, heading: p.heading, speed: p.speed, t: now, expires: now + 90e3,
        props: { route: label, to: stops[stops.length - 1].name, stop: p.stop, status: p.stopped ? 'STOPPED_AT' : 'IN_TRANSIT_TO', train: number, agency: 'NMBS', color: '#1a5fb4', delay: Math.round(c.find((s) => s.name === p.stop)?.delayMin ?? 0), underground: p.underground || undefined },
      });
    }
    // how the boards stand: Noord and Zuid together for the city's rules, and each station with its troubled trains for the delays tab
    const cs = all.map((t) => t.calls), name = (id: string) => cs.flat().find((s) => s.station === id)?.name;
    ctx.env('trains', { ...board(cs, STATIONS, now), stations: BOARDS.filter(name).map((id) => ({ name: name(id), ...board(cs, [id], now) })), list: troubled(all, BOARDS, now) }, now, 'observed');
    ctx.setEntities(out);
  },
});

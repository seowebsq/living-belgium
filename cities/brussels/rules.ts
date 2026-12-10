import type { CityEvent, Entity } from '../../shared/model.ts';
import { CITY } from '../../shared/city.ts';
import { distM } from '../../server/src/core/adapter.ts';
import type { Ctx, Rule } from '../../server/src/intel/engine.ts';

/**
 * What Brussels notices across its sources. Sentences are Dutch, the city's first language; the ones that differ only in
 * their numbers have their French and English in city.json (a sentence with a street or a station in it stays Dutch).
 * A rule says what was measured. Where it sets two things side by side it is marked a correlation, never a cause.
 */
const H = 3600e3, KMH = 3.6;
const T = (t: number) => new Date(t).toLocaleTimeString('nl-BE', { timeZone: CITY.tz, hour: '2-digit', minute: '2-digit' });
const reading = (e: Entity, name: string) => { const r = (e.props.readings as { name: string; value: unknown }[] | undefined)?.find((x) => x.name === name); const v = r ? Number(r.value) : NaN; return Number.isFinite(v) ? v : undefined; };
const from = (c: Ctx, kind: Entity['kind'], source: string) => c.entities(kind).filter((e) => e.source === source);
const on = (e: CityEvent, now: number) => (!e.start || e.start <= now) && (!e.end || e.end > now);
/** The densest knot among events with a place: the one with the most others within r metres, and those others. */
function knot(list: CityEvent[], r = 600) { let best: CityEvent[] = []; for (const a of list) { if (a.lat == null) continue; const g = list.filter((b) => b.lat != null && distM(a.lat!, a.lon!, b.lat!, b.lon!) < r); if (g.length > best.length) best = [a, ...g.filter((b) => b !== a)]; } return best; }
/** The hour and minute of the city's own clock. */
const clock = (t: number) => { const [h, m] = new Date(t).toLocaleTimeString('en-GB', { timeZone: CITY.tz, hour: '2-digit', minute: '2-digit', hour12: false }).split(':').map(Number); return { h, m }; };
/** A reading of the air worth a sentence. ponytail: the EU's limit and threshold values, set against one hour's reading though PM limits are for a day's mean; the sentence only states the reading. */
/**
 * A number set against its own recent past: the engine's baseline, a running mean that forgets over an hour or two, so
 * "than the past hours" and never "than usual for a Wednesday". Nothing is said before 120 samples (the baseline takes one
 * a minute at most, so about two hours), and only past `k` deviations and `min` in the number's own unit. The baseline is
 * fed whenever there is a number to give it, whether or not anything is said.
 */
const SAMPLES = 120;
const past = (c: Ctx, key: string, v: number, k: number, min: number) => { const b = c.baseline(key, v), d = v - b.mean; return b.n >= SAMPLES && Math.abs(d) > k * b.sd && Math.abs(d) >= min ? { d, mean: b.mean } : null; };
const AIR: [name: string, from: number, as: string][] = [['Stikstofdioxide', 200, 'stikstofdioxide'], ['Ozon', 180, 'ozon'], ['Fijnstof PM10', 50, 'fijnstof PM10'], ['Fijnstof PM2.5', 25, 'fijnstof PM2.5']];

/**
 * How the trains run and what the operators report. `stations` names the stations whose boards the city's train feed reads, as
 * the sentence is to name them. Another city on the same railway uses it with its own (Vilvoorde does). The NMBS's
 * disturbances are of the whole country: `near`, where given, keeps the ones whose title names a place on the city's lines.
 */
export const transit = (stations: string, near?: RegExp): Rule => ({ id: 'transit', run(c) {
  // the boards of the city's stations, as the train feed last read them
  const tr = c.env('trains');
  if (tr && tr.late >= 5 && tr.late >= tr.departures / 5) c.emit({ id: 'trains-late', kind: 'transit', text: `${tr.late} van de ${tr.departures} treinen uit ${stations} vertrekken het komende uur met minstens 5 minuten vertraging${tr.cancelled ? `, en ${tr.cancelled} ${tr.cancelled === 1 ? 'is' : 'zijn'} afgeschaft` : ''}.`, certainty: 'observed', weight: 0.85, sources: ['nmbs-trains'] });
  // the share of late trains against the past hours: only heavier, and only over a board of ten departures or more
  const late = tr && tr.departures >= 10 ? past(c, 'trains-late-share', tr.late / tr.departures, 2, 0.1) : null;
  if (late && late.d > 0) c.emit({ id: 'trains-late-usual', kind: 'transit', text: `Meer vertraging dan de voorbije uren: ${Math.round((tr.late / tr.departures) * 100)}% van de treinen uit ${stations} vertrekt te laat, tegen gemiddeld ${Math.round(late.mean * 100)}%.`, certainty: 'observed', weight: 0.7, sources: ['nmbs-trains'] });
  // what the operators themselves say: theirs to word, ours only to pass on
  const said = (e: CityEvent, who: string) => c.emit({ id: `said:${e.id}`, kind: 'transit', text: `${who}: ${e.title.replace(/\.$/, '')}.`, certainty: 'observed', weight: 0.8, evidence: [e] });
  const alerts = c.events('transit-alert');
  for (const e of alerts.filter((e) => e.source === 'nmbs-alerts' && c.now - e.t < 3 * H && (!near || near.test(e.title))).slice(0, 3)) said(e, 'NMBS');
  for (const e of alerts.filter((e) => e.source === 'mivb-messages' && e.props.today).slice(0, 3)) said(e, 'MIVB');
} });

export const RULES: Rule[] = [
  { id: 'water', run(c) {
    const g = from(c, 'gauge', 'waterinfo-levels'), up = g.filter((e) => e.props.status === 'stijgend'), w = c.env('weather');
    if (up.length >= 3 && (w?.precipMmH ?? 0) >= 0.5) c.emit({ id: 'water-rain', kind: 'weather', text: `Het regent en het water stijgt op ${up.length} van de ${g.length} meetpunten.`, certainty: 'correlation', weight: 0.8, evidence: up, sources: ['weather-now'] });
    // a gauge rising faster than in the past hours, under the 10 cm the next line names anyway
    for (const e of g) { const cm = reading(e, 'Laatste uur'), f = cm == null ? null : past(c, 'water-rise:' + e.id, cm, 3, 3); if (cm != null && f && f.d > 0 && cm < 10) c.emit({ id: `water-usual:${e.id}`, kind: 'harbor', text: `${e.label}: het water stijgt sneller dan de voorbije uren, ${cm} cm in het laatste uur tegen gemiddeld ${Math.round(f.mean)} cm.`, certainty: 'observed', lat: e.lat, lon: e.lon, weight: 0.7, evidence: [e] }); }
    for (const e of g) { const cm = reading(e, 'Laatste uur'); if (cm != null && cm >= 10) c.emit({ id: `water-fast:${e.id}`, kind: 'harbor', text: `${e.label}: het water steeg ${cm} cm in het laatste uur.`, certainty: 'observed', lat: e.lat, lon: e.lon, weight: 0.85, evidence: [e] }); }
  } },
  { id: 'air', run(c) {
    const still = (c.env('weather')?.windMps ?? 9) < 2;
    for (const e of from(c, 'sensor', 'irceline')) for (const [name, limit, as] of AIR) { const v = reading(e, name); if (v == null || v < limit) continue;
      c.emit({ id: `air:${e.id}`, kind: 'weather', text: `${e.label} meet ${v} µg/m³ ${as}${still ? ', bij weinig wind' : ''}.`, certainty: still ? 'correlation' : 'observed', lat: e.lat, lon: e.lon, weight: 0.8, evidence: [e], sources: still ? ['weather-now'] : [] }); break; }
  } },
  { id: 'air-usual', run(c) {
    // each substance's mean over the stations that measure it, against the past hours: cleaner or dirtier, a quarter apart at least
    const st = from(c, 'sensor', 'irceline');
    for (const [name, , as] of AIR) { const l = st.map((e) => reading(e, name)).filter((v): v is number => v != null); if (l.length < 2) continue; const v = l.reduce((s, x) => s + x, 0) / l.length, f = past(c, 'air:' + name, v, 2, 0);
      if (f && Math.abs(f.d) >= f.mean / 4) c.emit({ id: `air-usual:${name}`, kind: 'weather', text: `${f.d > 0 ? 'Meer' : 'Minder'} ${as} in de lucht dan de voorbije uren: gemiddeld ${Math.round(v)} µg/m³ op ${l.length} meetpunten, tegen ${Math.round(f.mean)}.`, certainty: 'observed', weight: 0.55, sources: ['irceline'] }); }
  } },
  { id: 'villo', run(c) {
    const st = from(c, 'bikeshare', 'villo').filter((e) => !e.props.status), empty = st.filter((e) => e.props.bikes === 0), full = st.filter((e) => e.props.docks === 0);
    if (st.length >= 10 && empty.length >= st.length / 4) c.emit({ id: 'villo-empty', kind: 'transit', text: `${empty.length} van de ${st.length} Villo-stations zijn leeg en ${full.length} staan vol.`, certainty: 'observed', weight: 0.6, evidence: empty });
  } },
  { id: 'shut', run(c) {
    const shut = c.events('road-closure').filter((e) => e.source === 'brussels-works' && on(e, c.now) && e.place);
    for (const e of shut) if (e.start && c.now - e.start < 24 * H) c.emit({ id: `shut:${e.id}`, kind: 'traffic', text: `Sinds vandaag afgesloten: ${e.place}.`, certainty: 'observed', lat: e.lat, lon: e.lon, weight: 0.7, evidence: [e] });
    const k = knot(shut); if (k.length >= 3) c.emit({ id: `shut-knot:${k[0].id}`, kind: 'traffic', text: `${k.length} afgesloten straten binnen 600 m rond ${k[0].place}.`, certainty: 'observed', lat: k[0].lat, lon: k[0].lon, weight: 0.65, evidence: k });
  } },
  { id: 'reports', run(c) {
    const day = c.events('311').filter((e) => e.source === 'fixmystreet' && c.now - e.t < 6 * H), by = new Map<string, CityEvent[]>();
    for (const e of day) { const k = e.title.split(': ')[1]; if (k) by.set(k, [...(by.get(k) ?? []), e]); }
    for (const [what, l] of by) { const k = knot(l); if (k.length >= 5 && k[0].place) c.emit({ id: `reports:${what}`, kind: '311', text: `${k.length} meldingen “${what}” binnen 600 m rond ${k[0].place}.`, certainty: 'observed', lat: k[0].lat, lon: k[0].lon, weight: 0.6, evidence: k }); }
    const gust = c.env('weather')?.gustMps ?? 0, trees = day.filter((e) => e.props.topic === 'tree');
    if (gust > 17 && trees.length >= 3) c.emit({ id: 'gale-trees', kind: 'weather', text: `Rukwinden tot ${Math.round(gust * KMH)} km/u en ${trees.length} meldingen over bomen of groen.`, certainty: 'correlation', weight: 0.9, evidence: trees, sources: ['weather-now'] });
  } },
  { id: 'cyclists', run(c) {
    // the count of the hour starts again at zero each hour: wait a quarter before reading anything into it, and leave the night alone
    const { h, m } = clock(c.now); if (h < 7 || h >= 20 || m < 15) return;
    const top = from(c, 'sensor', 'bike-counters').map((e) => ({ e, n: reading(e, 'Fietsers dit uur') ?? 0 })).sort((a, b) => b.n - a.n)[0];
    if (top && top.n >= 50) c.emit({ id: 'cyclists-top', kind: 'transit', text: `Drukste fietsteller dit uur: ${top.e.label.replace(/^Fietsteller /, '')}, ${top.n} fietsers.`, certainty: 'observed', lat: top.e.lat, lon: top.e.lon, weight: 0.45, evidence: [top.e] });
  } },
  { id: 'busy-area', run(c) {
    // the densest knot of what the agenda has going on now, against the past hours: more at once, five at least
    const k = knot([...c.store.events.values()].filter((e) => e.source === 'agenda-brussels' && e.start && on(e, c.now))), f = past(c, 'events-knot', k.length, 2, 2);
    if (f && f.d > 0 && k.length >= 5 && k[0].place) c.emit({ id: 'busy-area', kind: 'community', text: `${k.length} evenementen tegelijk binnen 600 m rond ${k[0].place}, meer dan de voorbije uren (gemiddeld ${Math.round(f.mean)}).`, certainty: 'observed', lat: k[0].lat, lon: k[0].lon, weight: 0.6, evidence: k });
  } },
  { id: 'big-event', run(c) {
    // what the agenda itself marks as drawing a large crowd: its hours are the agenda's word, and the transit around it is a second fact beside it, never a cause
    for (const e of c.store.events.values()) {
      if (e.source !== 'agenda-brussels' || e.severity < 1 || e.lat == null || !e.start || !e.place) continue;
      const end = e.end ?? e.start + 3 * H, soon = e.start > c.now && e.start - c.now < 1.5 * H, going = c.now >= e.start && c.now < end, out = c.now >= end && c.now - end < 0.75 * H;
      if (!soon && !going && !out) continue;
      c.emit({ id: `big:${e.id}`, kind: e.kind, text: `${e.title} in ${e.place} ${soon ? `begint volgens de agenda om ${T(e.start)}` : going ? 'is volgens de agenda bezig' : 'is volgens de agenda afgelopen'}.`, certainty: 'observed', lat: e.lat, lon: e.lon, weight: going ? 0.8 : 0.7, evidence: [e] });
      const near = c.store.entityIndex.near(e.lat, e.lon!, 1000).map((x) => x.v).filter((x) => ['subway', 'lightrail', 'bus', 'commuter'].includes(x.kind));
      if (near.length >= 5) c.emit({ id: `big-transit:${e.id}`, kind: 'transit', text: `${near.length} trams, bussen en metro's binnen 1 km van ${e.place}, terwijl ${e.title} ${soon ? 'bijna begint' : going ? 'bezig is' : 'uitgaat'}.`, certainty: 'correlation', lat: e.lat, lon: e.lon, weight: 0.75, evidence: [e, ...near] });
    }
  } },
  transit('Brussel-Noord en Brussel-Zuid'),
  { id: 'warning', run(c) {
    // the KMI's own warnings for Brabant, while they hold: its words ("Gele waarschuwing voor sneeuw ijzel"), and until when
    for (const e of c.events('weather-alert').filter((e) => e.source === 'kmi-warnings' && on(e, c.now)).slice(0, 3))
      c.emit({ id: `warning:${e.id}`, kind: 'weather', text: `KMI: ${e.title.replace(/\.$/, '')}${e.end ? `, tot ${T(e.end)}` : ''}.`, certainty: 'observed', weight: 0.6 + 0.1 * e.severity, evidence: [e] });
  } },
  { id: 'motorways', run(c) {
    // the loops in the ring and the motorways, as the feed last summed them: said only when three carriageways or more are slow
    const m = c.env('motorways'); if (!m || m.slow < 3) return;
    c.emit({ id: 'motorways-slow', kind: 'traffic', text: `Op ${m.slow} van de ${m.sites} meetpunten op de snelwegen rijdt het verkeer trager dan 50 km/u${m.jammed ? `, op ${m.jammed} trager dan 25` : ''}.`, certainty: 'observed', weight: 0.8, sources: ['motorway-speeds'] });
    if (m.worst) c.emit({ id: 'motorways-worst', kind: 'traffic', text: `Traagst op de snelwegen: ${m.worst.label}, ${m.worst.kmh} km/u.`, certainty: 'observed', weight: 0.55, sources: ['motorway-speeds'] });
  } },
];

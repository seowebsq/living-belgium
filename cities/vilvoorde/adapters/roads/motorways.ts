import { defineAdapter, distM, localTime, xmlAll, xmlText } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';

/**
 * How fast the motorways run, from the loops in the road: the Flemish Traffic Centre's open feed (Meten-in-Vlaanderen,
 * miv.opendata.belfla.be, no key). Every minute it gives, for each lane of each measuring site in Flanders, how many
 * vehicles passed in that minute and how fast, by class of vehicle. The Brussels ring is Flemish road for most of its
 * length, so this is the ring's traffic as well; another city on these roads uses the feed with its own bounds (Brussels does).
 *
 * One stretch of road for each carriageway at a site: its lanes together, the speed weighed by the vehicles that drove it,
 * drawn halfway to the next site on either side and coloured by that speed against 100 km/h.
 * Only the motorways' own carriageways are taken (road codes A…000 and R0…000): on a slip road or a national road a low
 * speed is the ordinary one, and would read as a jam. A minute with fewer than five vehicles says too little to call slow.
 * The whole of Flanders is 330 kB each time, so it is asked for every two minutes, and the sites' places once a day.
 * ponytail: a stretch is a straight line between sites, which cuts a bend short where sites lie far apart; lay it on
 * the baked road if that ever shows.
 */
const DATA = 'http://miv.opendata.belfla.be/miv/verkeersdata', SITES = 'http://miv.opendata.belfla.be/miv/configuratie/xml', DAY = 24 * 3600e3, FREE = 100, REACH = 2500;
/** The names people use for the roads the feed knows by number. */
const ROAD: Record<string, string> = { A001: 'E19', A003: 'E40', A004: 'E411', A010: 'E40', A012: 'A12', A201: 'A201', R000: 'R0' };
const num = (s: string) => Number(s.replace(',', '.'));
export interface Lane { id: string; /** carriageway and site */ group: string; /** carriageway */ code: string; road: string; name: string; km: number; lat: number; lon: number }

/** The lanes of the motorways' own carriageways inside the bounds, from the feed's list of sites. */
export function lanes(xml: string): Lane[] {
  const out: Lane[] = [];
  for (const m of xmlAll(xml, 'meetpunt')) {
    const code = xmlText(m.inner, 'Ident_8'), lat = num(xmlText(m.inner, 'breedtegraad_EPSG_4326')), lon = num(xmlText(m.inner, 'lengtegraad_EPSG_4326')), k = /^([AR]\d{3})000[12]$/.exec(code);
    if (!k || (k[1][0] === 'R' && k[1] !== 'R000') || !m.attrs.unieke_id || !Number.isFinite(lat) || !inBounds(lat, lon)) continue;
    out.push({ id: m.attrs.unieke_id, group: `${code}-${xmlText(m.inner, 'lve_nr')}`, code, road: ROAD[k[1]] ?? k[1].replace(/^A0*/, 'A'), name: xmlText(m.inner, 'volledige_naam'), km: num(xmlText(m.inner, 'Kmp_Rsys')), lat, lon });
  }
  return out;
}

export interface Summary { sites: number; slow: number; jammed: number; worst?: { label: string; kmh: number } }
/** One stretch for each carriageway that had traffic in the minute, and what the rules want to know of them together. */
export function speeds(sites: Lane[], xml: string, now: number): { entities: Entity[]; summary: Summary } {
  // each carriageway's sites in the order they lie along it, with their middles
  const lanesOf = new Map<string, Lane[]>(); for (const l of sites) lanesOf.set(l.group, [...(lanesOf.get(l.group) ?? []), l]);
  const place = new Map<string, { code: string; km: number; lat: number; lon: number; road: string; name: string }>();
  for (const [g, l] of lanesOf) place.set(g, { code: l[0].code, km: l[0].km, road: l[0].road, name: l[0].name, lat: l.reduce((s, x) => s + x.lat, 0) / l.length, lon: l.reduce((s, x) => s + x.lon, 0) / l.length });
  const along = new Map<string, string[]>(); for (const [g, p] of [...place].sort((x, y) => x[1].km - y[1].km)) along.set(p.code, [...(along.get(p.code) ?? []), g]);
  const by = new Map(sites.map((l) => [l.id, l])), read = new Map<string, { n: number; sum: number; t: number }>();
  for (const m of xmlAll(xml, 'meetpunt')) {
    const l = by.get(m.attrs.unieke_id); if (!l) continue;
    const t = localTime(xmlText(m.inner, 'tijd_waarneming').slice(0, 19));
    // a loop that is broken, or whose minute is not the current one, says nothing
    if (!t || now - t > 6 * 60e3 || xmlText(m.inner, 'defect') !== '0' || xmlText(m.inner, 'beschikbaar') !== '1' || xmlText(m.inner, 'actueel_publicatie') !== '1') continue;
    const e = read.get(l.group) ?? { n: 0, sum: 0, t: 0 }; read.set(l.group, e); e.t = Math.max(e.t, t);
    for (const c of xmlAll(m.inner, 'meetdata')) { const n = Number(xmlText(c.inner, 'verkeersintensiteit')), v = Number(xmlText(c.inner, 'voertuigsnelheid_rekenkundig')); if (n > 0 && v > 0 && v < 250) { e.n += n; e.sum += n * v; } }
  }
  const entities: Entity[] = []; let slow = 0, jammed = 0, worst: Summary['worst'];
  for (const [g, e] of read) {
    const p = place.get(g)!; if (!e.n) continue;
    const kmh = Math.round(e.sum / e.n), sure = e.n >= 5, label = `${p.road} ${p.name}`.replace(/\s+/g, ' ').trim(), ratio = sure ? Math.min(1, Math.round((kmh / FREE) * 100) / 100) : 1;
    if (sure && kmh < 50) { slow++; if (kmh < 25) jammed++; if (!worst || kmh < worst.kmh) worst = { label, kmh }; }
    // halfway to the neighbour on either side, where there is one near enough
    const order = along.get(p.code)!, i = order.indexOf(g), half = (o: string | undefined): [number, number] | null => { const q = o ? place.get(o)! : null; return q && distM(p.lat, p.lon, q.lat, q.lon) < REACH ? [(p.lat + q.lat) / 2, (p.lon + q.lon) / 2] : null; };
    const path = [half(order[i - 1]), [p.lat, p.lon] as [number, number], half(order[i + 1])].filter((x): x is [number, number] => !!x);
    entities.push({
      id: `motorway-speeds:${g}`, kind: 'roadsegment', source: 'motorway-speeds', label, lat: p.lat, lon: p.lon, t: e.t, basis: 'observed', expires: now + 10 * 60e3,
      props: { path, ratio, status: !sure || kmh >= 50 ? undefined : kmh < 25 ? 'file' : 'traag', readings: [{ name: 'Snelheid', value: kmh, unit: 'km/u' }, { name: 'Voertuigen per uur', value: e.n * 60, unit: '' }] },
    });
  }
  return { entities, summary: { sites: entities.length, slow, jammed, worst } };
}

let sites: Lane[] | undefined, sitesAt = 0;
export default defineAdapter({
  id: 'motorway-speeds',
  intervalMs: 2 * 60e3,
  staleAfterMs: 10 * 60e3,
  async poll(ctx) {
    if (!sites || Date.now() - sitesAt > DAY) { const l = lanes(await ctx.text(SITES, { timeoutMs: 40e3 })); if (!l.length) throw new Error('no motorway site inside the bounds'); sites = l; sitesAt = Date.now(); }
    const now = Date.now(), r = speeds(sites, await ctx.text(DATA, { timeoutMs: 40e3 }), now);
    ctx.setEntities(r.entities); ctx.env('motorways', r.summary, now, 'observed');
  },
});

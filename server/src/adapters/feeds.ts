import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineAdapter, plain } from '../core/adapter.ts';
import { CITY } from '../../../shared/city.ts';
import { inBounds, type Entity } from '../../../shared/model.ts';

/**
 * Lists of places a city brings itself (playgrounds, bicycle racks, drinking fountains), from city.json `feeds`: each is
 * read from its address and shown as a layer of its own, with no code. Two forms are read:
 *   geojson  a FeatureCollection of points, named by `name`, `naam` or `title`
 *   jsonld   a web page that lists its places for search engines (schema.org, in <script type="application/ld+json">):
 *            anything in it with a name and a `geo` of latitude and longitude
 * Taken: the name, the place, a street address and a link, and from a geojson list of works (murals, statues) who made
 * each and in which year, where it says so (`artist`, `year`). Nothing else in the file or the page is kept.
 * A list the city keeps itself is a file in its own folder, named in place of an address: `url` "feeds/<name>.geojson".
 * ponytail: the addresses come from the city's own file, so they are trusted. Before a town types them into a form,
 * this needs a guard on where the server may connect (no private or local addresses) and on how much it reads.
 */
export interface Spot { name: string; lat: number; lon: number; address?: string; url?: string; artist?: string; year?: number }
const MAX = 2000, num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN);
const web = (v: unknown) => (typeof v === 'string' && /^https:\/\/[^\s"<>]+$/.test(v) ? v : undefined);

export function fromGeoJson(j: any): Spot[] {
  const out: Spot[] = [];
  for (const f of Array.isArray(j?.features) ? j.features : []) {
    const p = f?.properties ?? {}, c = f?.geometry?.type === 'Point' ? f.geometry.coordinates : null, name = plain(p.name ?? p.naam ?? p.title, 80);
    const year = Math.trunc(num(p.year));
    if (c && name) out.push({ name, lat: num(c[1]), lon: num(c[0]), address: plain(p.address ?? p.adres, 120) || undefined, url: web(p.url ?? p.website), artist: plain(p.artist, 80) || undefined, year: year > 1000 && year < 2100 ? year : undefined });
  }
  return out;
}

export function fromJsonLd(html: string): Spot[] {
  const out: Spot[] = [];
  const walk = (o: any, depth: number) => {
    if (!o || typeof o !== 'object' || depth > 8 || out.length >= MAX) return;
    if (Array.isArray(o)) { for (const x of o) walk(x, depth + 1); return; }
    const name = plain(o.name, 80), a = o.address;
    if (name && o.geo && typeof o.geo === 'object') out.push({ name, lat: num(o.geo.latitude), lon: num(o.geo.longitude), address: (typeof a === 'string' ? plain(a, 120) : [a?.streetAddress, a?.addressLocality].map((x) => plain(x, 60)).filter(Boolean).join(', ')) || undefined, url: web(o.url) });
    else for (const v of Object.values(o)) walk(v, depth + 1);
  };
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) { try { walk(JSON.parse(m[1]), 0); } catch { /* a block that is not JSON is skipped */ } }
  return out;
}

/** The places of one feed as the map's entities: inside the bounds, each once. */
export function places(id: string, format: string, body: string, now: number): Entity[] {
  const seen = new Set<string>(), out: Entity[] = [];
  for (const s of format === 'geojson' ? fromGeoJson(JSON.parse(body)) : fromJsonLd(body)) {
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lon) || !inBounds(s.lat, s.lon)) continue;
    const key = `${s.lat.toFixed(5)},${s.lon.toFixed(5)}`; if (seen.has(key) || out.length >= MAX) continue; seen.add(key);
    out.push({ id: `feed-${id}:${key}`, kind: 'place', source: `feed-${id}`, label: s.name, lat: s.lat, lon: s.lon, t: now, basis: 'observed', props: { address: s.address, url: s.url, artist: s.artist, year: s.year } });
  }
  return out;
}

const OWN = /^feeds\/[a-z0-9-]+\.geojson$/, CITY_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../../cities', CITY.id);
export default (CITY.feeds ?? []).filter((f) => /^[a-z0-9-]+$/.test(f.id) && (/^https:\/\//.test(f.url) || OWN.test(f.url))).map((f) => defineAdapter({
  id: `feed-${f.id}`,
  intervalMs: Math.max(1, f.hours ?? 24) * 3600e3,
  async poll(ctx) {
    const out = places(f.id, f.format, OWN.test(f.url) ? await readFile(join(CITY_DIR, f.url), 'utf8') : await ctx.text(f.url, { timeoutMs: 30e3 }), Date.now());
    if (!out.length) throw new Error('no place with a name and a position inside the bounds');
    ctx.setEntities(out);
  },
}));

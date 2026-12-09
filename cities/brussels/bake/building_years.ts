/**
 * The year each building of the baked tiles was built, from the public files of Brussel Vroeger, the sister site.
 *     npx tsx cities/brussels/bake/building_years.ts <G> <OUT>
 * Reads the near building tiles (<OUT>/b) and, for the middle of each building's box, looks up the building that stands
 * there in Brussel Vroeger's files (one per square kilometre, brusselvroeger.be/data/gb/<x>_<y>.json, kept in <G>/years/gb
 * once fetched). Writes <G>/years/r/<tile>.json.gz, in the form of Boston's building records, so that Boston's year step
 * (cities/boston/bake/years.ts --records <G>/years/r) can give every vertex its year. The tiles are not changed.
 *
 * The buildings in the tiles are OpenStreetMap's and Overture's; Brussel Vroeger's footprints are UrbIS's. They are not
 * the same drawing, so a building is matched by where its middle falls, and one that cannot be matched gets no year and
 * always shows.
 *
 * Only exact years are used: those the inventory of architectural heritage gives. For every other building Brussel Vroeger
 * has the middle of the cadastre's period for the neighbourhood, which is fair for a street and wrong for a building (it
 * puts the cathedral in 2023 and the Palace of Justice in 1935), so those buildings get no year and always show.
 */
import { gunzipSync, gzipSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeTile } from '../../../web/src/engine/codec.ts';
import { find, lambert72 } from '../adapters/civic/_building.ts';

const [G, OUT] = process.argv.slice(2), SITE = 'https://brusselvroeger.be/data/gb', CACHE = join(G, 'years', 'gb'), REC = join(G, 'years', 'r');
mkdirSync(CACHE, { recursive: true }); mkdirSync(REC, { recursive: true });
const meta = JSON.parse(readFileSync(join(OUT, 'meta.json'), 'utf8')) as { lat0: number; lon0: number; mLat: number; mLon: number; tile: number };

const cells = new Map<string, any[]>(); let fetched = 0;
/** One square kilometre of Brussel Vroeger's buildings: from the disk, else from the site, a few a second. Outside the Region there is none. */
async function cell(cx: number, cy: number): Promise<any[]> {
  const k = `${cx}_${cy}`, f = join(CACHE, k + '.json'); let list = cells.get(k);
  if (list) return list;
  if (existsSync(f)) list = JSON.parse(readFileSync(f, 'utf8'));
  else {
    await new Promise((r) => setTimeout(r, 150)); fetched++;
    const r = await fetch(`${SITE}/${k}.json`, { headers: { 'user-agent': 'open-data-client/1.0' }, signal: AbortSignal.timeout(30000) });
    if (!r.ok && r.status !== 404) throw new Error(`${k}: HTTP ${r.status}`);
    const d = r.ok ? await r.json() : []; list = Array.isArray(d) ? d : []; writeFileSync(f, JSON.stringify(list));
  }
  cells.set(k, list!); return list!;
}
/** The building at a place in Lambert 72 metres: filed in the cell of its first point, so the cells across a near edge are tried too. */
async function at(x: number, y: number) {
  const cx = Math.floor(x / 1000), cy = Math.floor(y / 1000);
  const near = [[cx, cy], ...[[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dy]) => [cx + dx, cy + dy]).filter(([a, b]) => Math.max(a * 1000 - x, x - (a + 1) * 1000, b * 1000 - y, y - (b + 1) * 1000) < 250)] as [number, number][];
  for (const c of near) { const hit = find(c, await cell(c[0], c[1]), x, y); if (hit) return hit; }
  return null;
}

let buildings = 0, dated = 0, rough = 0, tiles = 0; const decades: Record<number, number> = {};
for (const f of readdirSync(join(OUT, 'b')).filter((n) => n.endsWith('.bin.gz')).sort()) {
  const key = f.slice(0, -7), [tx, ty] = key.split('_').map(Number), z = gunzipSync(readFileSync(join(OUT, 'b', f))), d = decodeTile(z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength) as ArrayBuffer);
  const I = d.s.info as Int16Array | undefined; if (!I) continue;
  const n = I.length / 7, p: { y?: number }[] = [];
  for (let k = 0; k < n; k++) {
    // the box in metres from the tile's middle (x east, n north), and the tile's middle from the city's
    const x0 = I[k * 7] / 4, n0 = I[k * 7 + 1] / 4, x1 = I[k * 7 + 2] / 4, n1 = I[k * 7 + 3] / 4, ex = tx * meta.tile + meta.tile / 2, en = ty * meta.tile + meta.tile / 2;
    let hit = null;
    // the middle first; a building round a courtyard has none there, so then a point towards each corner
    for (const [fx, fn] of [[0.5, 0.5], [0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) {
      const [lx, ly] = lambert72(meta.lat0 + (en + n0 + (n1 - n0) * fn) / meta.mLat, meta.lon0 + (ex + x0 + (x1 - x0) * fx) / meta.mLon);
      if ((hit = await at(lx, ly))?.year) break;
    }
    if (hit?.year && !hit.exact) { rough++; hit = null; }
    buildings++; if (hit?.year) { dated++; const dec = Math.floor(hit.year / 50) * 50; decades[dec] = (decades[dec] ?? 0) + 1; p.push({ y: hit.year }); } else p.push({});
  }
  writeFileSync(join(REC, key + '.json.gz'), gzipSync(JSON.stringify({ p, b: p.map((_, k) => k) }))); tiles++;
  if (tiles % 50 === 0) console.log(`${tiles} tiles, ${buildings} buildings, ${dated} with a year, ${fetched} files fetched`);
}
console.log(`${tiles} tiles, ${buildings} buildings: ${dated} with an exact year (${((100 * dated) / Math.max(buildings, 1)).toFixed(1)}%), ${rough} with only an estimate, left without; ${fetched} files fetched from Brussel Vroeger`);
console.log('by half century:', Object.entries(decades).sort((a, b) => +a[0] - +b[0]).map(([k, v]) => `${k}: ${v}`).join(', '));

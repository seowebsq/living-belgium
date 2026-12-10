import { userAgent } from '../../../../server/src/core/http.ts';

/**
 * When the building at a place was built, how high it is and what the heritage inventory says about it, asked for when its
 * card is opened (the engine's /api/building). All of it is read from the public files of Brussel Vroeger, the sister site
 * (its gebouwen.py and erfgoed.py), which gathered it from:
 *   footprint and height               UrbIS 3D, Paradigm (CC0)
 *   the exact year, name and type      Inventory of architectural heritage, urban.brussels (CC BY 4.0)
 *   the estimated period               cadastre per statistical sector, FPS Finance (CC BY 4.0)
 * Nothing about people. A place that is not on a footprint gets nothing.
 */
const SITE = 'https://brusselvroeger.be', FICHE = 'https://monument.heritage.brussels';
/** The site's own 3D view in each language. */
const VIEW: Record<string, string> = { nl: `${SITE}/3d`, fr: 'https://bruxellesdhier.be/3d', en: `${SITE}/en/3d` };
/** The cadastre's periods of construction, as gebouwen.py has them: an estimated year is the middle of one. */
const PERIODS = [[1800, 1849], [1850, 1874], [1875, 1899], [1900, 1918], [1919, 1930], [1931, 1940], [1941, 1950], [1951, 1960], [1961, 1970], [1971, 1980], [1981, 1990], [1991, 2000], [2001, 2010], [2011, 2020], [2021, 2026]];
const j = (u: string): Promise<any[]> => fetch(u, { signal: AbortSignal.timeout(12000), headers: { 'user-agent': userAgent(), accept: 'application/json' } }).then((r) => (r.ok ? r.json() : [])).then((d) => (Array.isArray(d) ? d : [])).catch(() => []);

/** WGS84 to Belgian Lambert 72 (EPSG:31370) in metres, good to well under a metre: the datum shift, then the cone. */
export function lambert72(lat: number, lon: number): [number, number] {
  const rad = Math.PI / 180, sec = rad / 3600, ecef = (a: number, e2: number, p: number, l: number) => { const n = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2); return [n * Math.cos(p) * Math.cos(l), n * Math.cos(p) * Math.sin(l), n * (1 - e2) * Math.sin(p)]; };
  const [x, y, z] = ecef(6378137, 0.00669437999014, lat * rad, lon * rad);
  // the published shift from BD72 to WGS84 (position vector), taken the other way round
  const rx = -0.3366 * sec, ry = 0.457 * sec, rz = -1.8422 * sec, m = 1 + 1.2747e-6;
  const X = m * (x - rz * y + ry * z) + 106.8686, Y = m * (rz * x + y - rx * z) - 52.2978, Z = m * (-ry * x + rx * y + z) + 103.7239;
  const a = 6378388, e2 = 0.00672267002233, e = Math.sqrt(e2), r = Math.hypot(X, Y); let p = Math.atan2(Z, r * (1 - e2));
  for (let i = 0; i < 5; i++) p = Math.atan2(Z + e2 * (a / Math.sqrt(1 - e2 * Math.sin(p) ** 2)) * Math.sin(p), r);
  const mm = (q: number) => Math.cos(q) / Math.sqrt(1 - e2 * Math.sin(q) ** 2), t = (q: number) => Math.tan(Math.PI / 4 - q / 2) / ((1 - e * Math.sin(q)) / (1 + e * Math.sin(q))) ** (e / 2);
  const p1 = 51.16666723333333 * rad, p2 = 49.8333339 * rad, n = Math.log(mm(p1) / mm(p2)) / Math.log(t(p1) / t(p2)), F = mm(p1) / (n * t(p1) ** n);
  const rho = a * F * t(p) ** n, th = n * (Math.atan2(Y, X) - 4.367486666666666 * rad);
  return [150000.013 + rho * Math.sin(th), 5400088.438 - rho * Math.cos(th)];
}

/** Lambert 72 back to degrees, by walking the formula above toward the point. ponytail: four steps from the city's centre, each cutting the miss a thousandfold; good for Belgium, write the closed form if this ever leaves it. */
export function wgs84(x: number, y: number): [number, number] {
  let lat = 50.85, lon = 4.35;
  for (let i = 0; i < 4; i++) { const [px, py] = lambert72(lat, lon); lat += (y - py) / 111200; lon += (x - px) / (111320 * Math.cos(lat * Math.PI / 180)); }
  return [lat, lon];
}

/** A ring of a cell file, [x, y, dx, dy, ...] in dm from the cell's south-west corner, as points in metres. */
export function ring(cell: [number, number], r: number[]): [number, number][] {
  const out: [number, number][] = []; let x = 0, y = 0;
  for (let i = 0; i + 1 < r.length; i += 2) { x += r[i]; y += r[i + 1]; out.push([cell[0] * 1000 + x / 10, cell[1] * 1000 + y / 10]); }
  return out;
}
export const inside = (pts: [number, number][], x: number, y: number) => pts.reduce((on, [x1, y1], q) => { const [x2, y2] = pts.at(q - 1)!; return (y1 > y) !== (y2 > y) && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1) ? !on : on; }, false);

/** The building of a cell that stands on (x, y): on its outline and not in one of its courtyards. */
export function find(cell: [number, number], list: any[], x: number, y: number): { year: number; exact: boolean; height: number; outline: [number, number][] } | null {
  for (const b of list) {
    if (!Array.isArray(b) || !Array.isArray(b[3])) continue; const rings = b.slice(3).map((r: number[]) => ring(cell, r));
    if (inside(rings[0], x, y) && !rings.slice(1).some((r: [number, number][]) => inside(r, x, y))) return { year: +b[0] || 0, exact: !!(b[1] & 4), height: (+b[2] || 0) / 10, outline: rings[0] };
  }
  return null;
}
/** "1909", or the period an estimated year falls in. */
export const built = (year: number, exact: boolean) => { const p = PERIODS.find(([a, b]) => year >= a && year <= b); return !year ? '' : exact || !p ? String(year) : `between ${p[0]} and ${p[1]} (estimated for the neighbourhood)`; };

export interface BuildingFacts { title: string; rows: [string, string][]; links: [string, string][]; source: string; image?: { src: string; alt: string; credit: string } }
export const BUILDING = {
  /** Where its photographs come from: the engine's /api/img passes nothing else on. */
  images: [`${FICHE}/medias/buildings/`],
  async run(lat: number, lon: number, lang = 'nl'): Promise<BuildingFacts | null> {
    const [x, y] = lambert72(lat, lon), cx = Math.floor(x / 1000), cy = Math.floor(y / 1000), key = (c: number[]) => `${c[0]}_${c[1]}`;
    // a building is filed in the cell of its first point: its own cell first, then the ones across an edge within 250 m
    // ponytail: every card fetches its cell again (some 90 kB, the engine keeps the answer six hours); keep the cells if this gets busy
    const near = [[cx, cy], ...[[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dy]) => [cx + dx, cy + dy]).filter(([a, b]) => Math.max(a * 1000 - x, x - (a + 1) * 1000, b * 1000 - y, y - (b + 1) * 1000) < 250)] as [number, number][];
    let hit: ReturnType<typeof find> = null;
    for (const c of near) { hit = find(c, await j(`${SITE}/data/gb/${key(c)}.json`), x, y); if (hit) break; }
    if (!hit) return null;
    const rows: [string, string][] = [], links: [string, string][] = [], fr = lang === 'fr'; let image: BuildingFacts['image'];
    let year = built(hit.year, hit.exact);
    // an exact year comes from a point of the heritage inventory on the footprint: its name, type and page
    if (hit.exact) for (const k of new Set(hit.outline.map(([px, py]) => key([Math.floor(px / 1000), Math.floor(py / 1000)])))) {
      const p = (await j(`${SITE}/data/e/${k}.json`)).find((q) => Array.isArray(q) && inside(hit!.outline, +q[1], +q[2])); if (!p) continue;
      const name = String((fr ? p[4] || p[3] : p[3] || p[4]) ?? ''), type = String((fr ? p[10] || p[9] : p[9] || p[10]) ?? ''), path = String((fr ? p[8] || p[7] : p[7] || p[8]) ?? '');
      if (name) rows.push(['Name', name]); if (type) rows.push(['Type', type]); if (+p[5]) year = String(+p[5]); if (p[6]) rows.push(['Heritage', 'protected']);
      if (path.startsWith('/')) links.push(['Its page in the heritage inventory', FICHE + path]);
      // the inventory's photograph, as Brussel Vroeger's own card shows it
      if (/^[\w.-]+\.(jpe?g|png)$/i.test(String(p[13] ?? ''))) image = { src: `${FICHE}/medias/buildings/${p[13]}`, alt: name, credit: 'Photograph: urban.brussels, Inventory of the architectural heritage (CC BY 4.0)' };
      break;
    }
    if (year) rows.unshift(['Built', year]); if (hit.height > 0) rows.push(['Measured height', `${Math.round(hit.height)} m`]);
    if (!rows.length) return null;
    links.unshift(['See this place through time on Brussel Vroeger', `${VIEW[lang] ?? VIEW.nl}?gebouwen#${Math.round(x)},${Math.round(y)},-2,nu,split,50`]);
    return { ...(image ? { image } : {}), title: 'About this building', rows, links, source: 'Gathered by Brussel Vroeger from UrbIS 3D (Paradigm, CC0), the inventory of architectural heritage (urban.brussels, CC BY 4.0) and the cadastre (FPS Finance, CC BY 4.0).' };
  },
};

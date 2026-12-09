import { bearing, distM } from '../../../../server/src/core/adapter.ts';

/**
 * The MIVB says where a vehicle is as "so many metres past this stop, on the way to that terminus", and gives it no
 * name. This turns that into a place on the map and a vehicle that keeps its identity from one reading to the next.
 */
export interface MivbStop { key: string; name: string; lat: number; lon: number; /** metres from the first stop, along the straight lines between stops */ s: number }
export interface Seq { line: string; dest: string; stops: MivbStop[] }
export interface Located { lat: number; lon: number; heading?: number; s: number; seq: number; /** the stop it is at or last passed, by its place in the line */ i: number; next: string; atStop: boolean }

/** Stop ids differ between the MIVB's lists by leading zeros and a letter at the end ("0470F", "470"). */
export const norm = (id: unknown) => String(id ?? '').replace(/^0+/, '').replace(/[A-Za-z]+$/, '');
/** "GARE DE L'OUEST" reads better as "Gare de l'Ouest". */
export const title = (s: string) => s.toLowerCase().replace(/(^|[\s\-/(])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase()).replace(/\b(De|Du|Des|La|Le|Les|Van|Der|Den|Het|En|Et|Aux|Au)(?=\s)/gu, (w, _a, i) => (i === 0 ? w : w.toLowerCase())).replace(/([dl])'(\p{L})/giu, (_m, a, b) => a.toLowerCase() + "'" + b.toUpperCase());
/** A name the MIVB gives in two languages: both where they differ, French first, as the street signs do. */
export function both(json: unknown): string { try { const n = typeof json === 'string' ? JSON.parse(json) : json, fr = title(String(n?.fr ?? '')), nl = title(String(n?.nl ?? '')); return !nl || fr === nl ? fr : !fr ? nl : `${fr} - ${nl}`; } catch { return ''; } }

/** The order of stops of every line in each direction, from the MIVB's stopsByLine and StopDetails. */
export function sequences(byLine: any[], details: any[]): Seq[] {
  const at = new Map<string, { name: string; lat: number; lon: number }>();
  for (const d of details ?? []) { try { const g = JSON.parse(d.gpscoordinates), lat = +g.latitude, lon = +g.longitude; if (Number.isFinite(lat) && Number.isFinite(lon) && lat && lon && !at.has(norm(d.id))) at.set(norm(d.id), { name: both(d.name), lat, lon }); } catch { /* a stop without a place */ } }
  const out: Seq[] = [];
  for (const r of byLine ?? []) {
    let pts: { id: string; order: number }[]; try { pts = JSON.parse(r.points); } catch { continue; }
    const stops: MivbStop[] = [];
    for (const p of pts.sort((a, b) => a.order - b.order)) { const st = at.get(norm(p.id)); if (!st) continue; const prev = stops[stops.length - 1]; stops.push({ key: norm(p.id), ...st, s: prev ? prev.s + distM(prev.lat, prev.lon, st.lat, st.lon) : 0 }); }
    if (stops.length > 1) out.push({ line: String(r.lineid), dest: both(r.destination), stops });
  }
  return out;
}

/** Where a vehicle is: `dist` metres past stop `point` on its line, towards terminus `direction`. Null where the line or the stop is not known. */
export function locate(seqs: Seq[], line: string, point: unknown, direction: unknown, dist: number): Located | null {
  const p = norm(point), d = norm(direction); let pick = -1, loose = -1, any = -1;
  seqs.forEach((q, n) => {
    if (q.line !== line) return; const i = q.stops.findIndex((st) => st.key === p); if (i < 0) return;
    if (q.stops[q.stops.length - 1].key === d) { if (pick < 0) pick = n; } else if (q.stops.findIndex((st) => st.key === d) > i) { if (loose < 0) loose = n; } else if (any < 0) any = n;
  });
  const n = pick >= 0 ? pick : loose >= 0 ? loose : any; if (n < 0) return null;
  const st = seqs[n].stops; let i = st.findIndex((x) => x.key === p), left = Math.max(0, Number(dist) || 0);
  // on from the stop, over as many stretches between stops as the distance takes
  while (i < st.length - 1 && left > st[i + 1].s - st[i].s) { left -= st[i + 1].s - st[i].s; i++; }
  if (i >= st.length - 1) { const e = st[st.length - 1]; return { lat: e.lat, lon: e.lon, s: e.s, seq: n, i: st.length - 1, next: e.name, atStop: true }; }
  const a = st[i], b = st[i + 1], f = b.s > a.s ? left / (b.s - a.s) : 0;
  return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, heading: bearing(a.lat, a.lon, b.lat, b.lon), s: a.s + left, seq: n, i, next: left > 0 ? b.name : a.name, atStop: left === 0 };
}

/**
 * Names for vehicles that come without one. Within one line and direction, a vehicle is taken for the one that was
 * closest behind it at the last reading (it may have slipped back 80 m, or gone on up to 1,500 m); one with nobody
 * behind it is new. Worked from the front of the line backwards.
 * ponytail: two vehicles that pass each other between readings swap names; on one line in one direction they rarely do.
 */
export class Tracker {
  private prev = new Map<string, { id: string; s: number }[]>(); private n = 0;
  assign(key: string, ss: number[]): string[] {
    const old = [...(this.prev.get(key) ?? [])], out: string[] = new Array(ss.length);
    for (const [s, i] of ss.map((s, i) => [s, i] as const).sort((a, b) => b[0] - a[0])) {
      let best = -1; for (let k = 0; k < old.length; k++) { const d = s - old[k].s; if (d >= -80 && d <= 1500 && (best < 0 || old[k].s > old[best].s)) best = k; }
      out[i] = best >= 0 ? old.splice(best, 1)[0].id : (this.n++).toString(36);
    }
    this.prev.set(key, ss.map((s, i) => ({ id: out[i], s }))); return out;
  }
}

/**
 * Where the rails run underground (bake/tunnels.py: ways as [lat, lon, ...] in 1e-5 degrees), as a set of squares of about
 * 100 m holding a point of a tunnel every 15 m. `near` says whether a place is within `r` metres (up to 100) of one.
 */
export function tunnels(ways: number[][]): { near(lat: number, lon: number, r?: number): boolean } {
  const grid = new Map<string, number[]>(), K = 1000, key = (lat: number, lon: number) => `${Math.floor(lat * K)},${Math.floor(lon * K * 0.63)}`;
  const put = (lat: number, lon: number) => { const k = key(lat, lon), c = grid.get(k); if (c) c.push(lat, lon); else grid.set(k, [lat, lon]); };
  for (const w of ways ?? []) for (let i = 0; i + 3 < w.length; i += 2) {
    const a = [w[i] / 1e5, w[i + 1] / 1e5], b = [w[i + 2] / 1e5, w[i + 3] / 1e5], n = Math.max(1, Math.ceil(distM(a[0], a[1], b[0], b[1]) / 15));
    for (let s = 0; s <= n; s++) put(a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n);
  }
  return { near(lat, lon, r = 45) { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const c = grid.get(key(lat + dy / K, lon + dx / (K * 0.63))); if (c) for (let i = 0; i < c.length; i += 2) if (distM(lat, lon, c[i], c[i + 1]) <= r) return true; } return false; } };
}
/**
 * Is a vehicle between stop `i` and the next one under the ground? Yes when both stops lie on a tunnel, no when neither
 * does; from a stop below to one above (a tunnel mouth) it is where the vehicle itself is that decides.
 * ponytail: a vehicle is placed on the straight line between its stops, which may leave a curving tunnel: hence the stops.
 */
export function below(t: { near(lat: number, lon: number, r?: number): boolean }, stops: MivbStop[], i: number, lat: number, lon: number): boolean {
  const a = stops[i], b = stops[Math.min(i + 1, stops.length - 1)], ua = t.near(a.lat, a.lon), ub = t.near(b.lat, b.lon);
  return ua === ub ? ua : t.near(lat, lon);
}

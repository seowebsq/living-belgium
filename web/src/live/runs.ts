/**
 * A visitor's own run, from a file their watch or app exported. The file is read here in the browser and only its points
 * go to the server (server/src/runs.ts), which trims the ends and shows the line to everyone. What this visitor uploaded
 * is remembered on this device with the token that takes it away again.
 */
export type Pt = [lon: number, lat: number];
export interface Mine { id: string; token: string; t: number }
const KEY = 'lb.myruns', MAX = 20000;

export function parseGpx(text: string): Pt[] {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  return [...doc.getElementsByTagName('trkpt')].map((p) => [Number(p.getAttribute('lon')), Number(p.getAttribute('lat'))] as Pt);
}

/** The positions in a FIT file: every "record" message (global number 20) with a latitude (field 0) and longitude (field 1). */
export function parseFit(buf: ArrayBuffer): Pt[] {
  const d = new DataView(buf), head = d.getUint8(0), out: Pt[] = [], K = 180 / 2 ** 31;
  if (String.fromCharCode(d.getUint8(8), d.getUint8(9), d.getUint8(10), d.getUint8(11)) !== '.FIT') throw new Error('not FIT');
  const end = Math.min(buf.byteLength, head + d.getUint32(4, true)), defs: { le: boolean; g: number; f: [number, number][]; size: number }[] = [];
  for (let p = head; p < end;) {
    const h = d.getUint8(p++), local = h & 0x80 ? (h >> 5) & 3 : h & 15;
    if (!(h & 0x80) && h & 0x40) {                                      // a definition: which fields the messages of this local type carry
      const le = d.getUint8(p + 1) === 0, g = d.getUint16(p + 2, le), n = d.getUint8(p + 4), f: [number, number][] = []; let size = 0; p += 5;
      for (let i = 0; i < n; i++, p += 3) { f.push([d.getUint8(p), d.getUint8(p + 1)]); size += d.getUint8(p + 1); }
      if (h & 0x20) { const dn = d.getUint8(p++); for (let i = 0; i < dn; i++, p += 3) size += d.getUint8(p + 1); }
      defs[local] = { le, g, f, size };
    } else {
      const df = defs[local]; if (!df) throw new Error('not FIT');
      if (df.g === 20) { let o = p, lat: number | null = null, lon: number | null = null; for (const [num, sz] of df.f) { if (sz === 4 && num === 0) lat = d.getInt32(o, df.le); else if (sz === 4 && num === 1) lon = d.getInt32(o, df.le); o += sz; } if (lat != null && lon != null && lat !== 0x7fffffff && lon !== 0x7fffffff) out.push([lon * K, lat * K]); }
      p += df.size;
    }
  }
  return out;
}

/** The points of a .gpx or .fit file, thinned to what the server takes. Throws 'unreadable' when there is no route in it. */
export async function readRun(file: File): Promise<Pt[]> {
  let pts: Pt[] = [];
  try { if (file.size > 40e6) throw new Error('large'); pts = /\.fit$/i.test(file.name) ? parseFit(await file.arrayBuffer()) : parseGpx(await file.text()); } catch { throw new Error('unreadable'); }
  pts = pts.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b)); if (pts.length < 2) throw new Error('unreadable');
  const k = Math.ceil(pts.length / MAX); return pts.filter((_, i) => i % k === 0).map(([a, b]) => [+a.toFixed(6), +b.toFixed(6)]);
}

export const mine = (): Mine[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };
const keep = (l: Mine[]) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* private mode: the run stays, the way to remove it is lost */ } };

/** Send a run. Throws the server's word for what went wrong: 'limit', 'full', 'unusable'. */
export async function uploadRun(points: Pt[]): Promise<void> {
  const r = await fetch('/api/runs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ points }) }), j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw new Error(j.error ?? 'failed');
  keep([...mine(), { id: j.id, token: j.token, t: Date.now() }]);
}
export async function removeRun(m: Mine): Promise<void> {
  const r = await fetch('/api/runs?id=' + encodeURIComponent(m.id), { method: 'DELETE', headers: { 'x-run-token': m.token } });
  // gone already (403: no such run with this token) counts as removed
  if (r.ok || r.status === 403) keep(mine().filter((x) => x.id !== m.id)); else throw new Error('failed');
}

// ---- the keeper of the site: open it with ?admin, give the token once (RUNS_ADMIN_TOKEN), then click a run to take it away
const ADMIN = 'lb.runadmin';
/** The keeper's token, asked for once when the page is opened with ?admin and kept for this tab only. Never in the address. */
export function keeperToken(ask: string): string | null {
  try { let t = sessionStorage.getItem(ADMIN); if (!t && new URLSearchParams(location.search).has('admin')) { t = prompt(ask)?.trim() || null; if (t) sessionStorage.setItem(ADMIN, t); } return t; } catch { return null; }
}
export const forgetKeeper = () => { try { sessionStorage.removeItem(ADMIN); } catch { /* nothing kept */ } };
/** The run that passes nearest to a point on the ground (metres east and north of the centre), if one is within `within` metres. */
export function nearestRun(d: { lines: number[][]; ids: string[] }, x: number, n: number, within = 30): string | null {
  let best = within, id: string | null = null;
  d.lines.forEach((l, k) => { for (let i = 0; i + 3 < l.length; i += 2) {
    const ax = l[i], an = l[i + 1], dx = l[i + 2] - ax, dn = l[i + 3] - an, len = dx * dx + dn * dn, t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (n - an) * dn) / len)) : 0, far = Math.hypot(x - ax - t * dx, n - an - t * dn);
    if (far < best) { best = far; id = d.ids[k]; }
  } });
  return id;
}
/** Take any run away with a token: the keeper's, or the one its sender holds. False when the token is not accepted. */
export async function removeAny(id: string, token: string): Promise<boolean> { return (await fetch('/api/runs?id=' + encodeURIComponent(id), { method: 'DELETE', headers: { 'x-run-token': token } })).ok; }
/** One of this visitor's own runs as the server keeps it, to play it again. */
export async function fetchRun(m: Mine): Promise<number[][]> {
  const r = await fetch('/api/runs?id=' + encodeURIComponent(m.id), { cache: 'no-store', headers: { 'x-run-token': m.token } }); if (!r.ok) throw new Error('failed');
  return (await r.json()).lines;
}

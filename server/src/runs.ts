/**
 * Runs that visitors upload, drawn for everyone as one layer. On only where city.json says "runs": true.
 * The browser reads the GPX or FIT file and sends only the points, [lon, lat]. What is kept is the line, thinned, without
 * its first and last TRIM metres (so it does not point at a front door), and the day it came in: no name, no time of the
 * run, no address of the sender. Whoever uploads gets a token that takes their run away again; RUNS_ADMIN_TOKEN takes any.
 * Visitors are not sent the runs themselves but how often each stretch is run (heat): one line where ten people ran the
 * same street, brighter. Only the keeper, with the token, gets the runs one by one, to be able to take one away.
 * ponytail: the heat is worked out again from every run after each change, and the keeper gets all runs in one answer.
 * Counts kept per cell, and the keeper's list by the place in view, when a city nears MAX_RUNS. The daily count per
 * visitor is kept in memory and starts over with the server.
 */
import { createHash, randomBytes } from 'node:crypto';
import type Database from 'better-sqlite3';
import { CITY } from '../../shared/city.ts';
import { toX, toZ } from '../../shared/geo.ts';

export const TRIM = 300, GAP = 500, MIN_LEN = 200, MAX_POINTS = 20000, MAX_BODY = 600e3, MAX_RUNS = 10000, PER_DAY = 10;
/** Runs within one cell of this many metres count as on the same stretch; a stretch is in class 0, 1, 2 or 3 when 1, 2 to 3, 4 to 9 or more runs pass. */
export const CELL = 12, CLASS = (n: number) => (n >= 10 ? 3 : n >= 4 ? 2 : n >= 2 ? 1 : 0);

/**
 * How often each stretch is run. Each run (its lines of [x, n, x, n, ...]) is cut into pieces no longer than a cell, and
 * a run counts once for every cell it passes. A cell is drawn by the first run that came through it, so ten runs down one
 * street are one line and not ten. Returns four lists of lines, one per class, least run first.
 */
export function heat(runs: number[][][]): number[][][] {
  const key = (x: number, n: number) => (Math.floor(x / CELL) + 32768) * 65536 + Math.floor(n / CELL) + 32768;
  const count = new Map<number, number>(), owner = new Map<number, number>(), out: number[][][] = [[], [], [], []];
  const pieces = (run: number[][], fn: (ax: number, an: number, bx: number, bn: number, cell: number, first: boolean) => void) => {
    for (const l of run) for (let i = 0; i + 3 < l.length; i += 2) {
      const dx = l[i + 2] - l[i], dn = l[i + 3] - l[i + 1], k = Math.max(1, Math.ceil(Math.hypot(dx, dn) / CELL));
      for (let j = 0; j < k; j++) { const ax = l[i] + (dx * j) / k, an = l[i + 1] + (dn * j) / k, bx = l[i] + (dx * (j + 1)) / k, bn = l[i + 1] + (dn * (j + 1)) / k; fn(ax, an, bx, bn, key((ax + bx) / 2, (an + bn) / 2), i === 0 && j === 0); }
    }
  };
  for (const run of runs) { const mine = new Set<number>(); pieces(run, (_ax, _an, _bx, _bn, c) => mine.add(c)); for (const c of mine) count.set(c, (count.get(c) ?? 0) + 1); }
  const r1 = (v: number) => Math.round(v * 10) / 10;
  runs.forEach((run, who) => {
    let cur: number[] | null = null, cls = -1;
    pieces(run, (ax, an, bx, bn, c, first) => {
      if (!owner.has(c)) owner.set(c, who);
      if (owner.get(c) !== who) { cur = null; return; }
      const k = CLASS(count.get(c)!);
      if (cur && k === cls && !first) cur.push(r1(bx), r1(bn)); else { cur = [r1(ax), r1(an), r1(bx), r1(bn)]; cls = k; out[k].push(cur); }
    });
  });
  return out;
}

/** Points as [lon, lat] to lines of [x, n, x, n, ...] in whole metres east and north of the centre; null when there is no usable run in them. */
export function clean(points: unknown): number[][] | null {
  if (!Array.isArray(points) || points.length < 2 || points.length > MAX_POINTS) return null;
  const b = CITY.bounds, P: { x: number; n: number; in: boolean }[] = [];
  for (const p of points) {
    if (!Array.isArray(p) || typeof p[0] !== 'number' || typeof p[1] !== 'number' || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90) return null;
    P.push({ x: toX(p[0]), n: -toZ(p[1]), in: p[1] >= b.south && p[1] <= b.north && p[0] >= b.west && p[0] <= b.east });
  }
  const d = [0]; for (let i = 1; i < P.length; i++) d.push(d[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].n - P[i - 1].n));
  const total = d[d.length - 1], step = Math.max(10, total / 1500), lines: number[][] = []; let cur: number[] = [], lx = 0, ln = 0, len = 0;
  const close = () => { if (cur.length >= 4) lines.push(cur); cur = []; };
  for (let i = 0; i < P.length; i++) {
    // a line stops at the trimmed ends, at the edge of the map, and where the watch lost its place and jumped
    const p = P[i], ok = p.in && d[i] >= TRIM && d[i] <= total - TRIM;
    if (!ok || (i > 0 && d[i] - d[i - 1] > GAP)) close();
    if (!ok) continue;
    const far = Math.hypot(p.x - lx, p.n - ln); if (cur.length && far < step) continue;
    if (cur.length) len += far; cur.push(Math.round(p.x), Math.round(p.n)); lx = p.x; ln = p.n;
  }
  close(); return len >= MIN_LEN && lines.length ? lines : null;
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export class Runs {
  /** changes with every run added or removed */
  v = 0; private day = 0; private used = new Map<string, number>(); private admin = process.env.RUNS_ADMIN_TOKEN ? sha(process.env.RUNS_ADMIN_TOKEN) : '';
  constructor(private db: Database.Database) { db.exec('create table if not exists runs(id text primary key, t integer, key text, body text)'); }
  /** Every run one by one, for the keeper only; ids[i] is the run lines[i] belongs to. */
  list(): string {
    const lines: number[][] = [], ids: string[] = [];
    for (const r of this.db.prepare('select id, body from runs order by t, id').all() as { id: string; body: string }[]) for (const l of JSON.parse(r.body)) { lines.push(l); ids.push(r.id); }
    return JSON.stringify({ lines, ids, points: [] });
  }
  /** One run as it is kept, for whoever holds its token (its sender, to watch it again) or for the keeper. */
  one(id: string, token: string): number[][] | null {
    if (!id || !token) return null; const r = this.db.prepare('select key, body from runs where id = ?').get(id) as { key: string; body: string } | undefined;
    return r && (r.key === sha(token) || this.keeper(token)) ? JSON.parse(r.body) : null;
  }
  /** What every visitor is sent: the overlay of how often each stretch is run, without the runs themselves. */
  heat(): string { return JSON.stringify({ classes: heat((this.db.prepare('select body from runs order by t, id').all() as { body: string }[]).map((r) => JSON.parse(r.body))) }); }
  /** Whether this is the keeper's token (RUNS_ADMIN_TOKEN). Never true when none is set. */
  keeper(token: string) { return !!this.admin && !!token && sha(token) === this.admin; }
  /** `who` is the visitor's key for limiting; it is counted for the day and not kept. */
  add(points: unknown, who: string, now = Date.now()): { id: string; token: string } | { error: 'limit' | 'full' | 'unusable'; status: number } {
    const day = Math.floor(now / 864e5); if (day !== this.day || this.used.size > 50000) { this.day = day; this.used.clear(); }
    const n = this.used.get(who) ?? 0; if (n >= PER_DAY) return { error: 'limit', status: 429 }; this.used.set(who, n + 1);
    if ((this.db.prepare('select count(*) n from runs').get() as { n: number }).n >= MAX_RUNS) return { error: 'full', status: 507 };
    const lines = clean(points); if (!lines) return { error: 'unusable', status: 422 };
    const id = randomBytes(8).toString('hex'), token = randomBytes(16).toString('hex');
    this.db.prepare('insert into runs values(?,?,?,?)').run(id, day * 864e5, sha(token), JSON.stringify(lines)); this.v++;
    return { id, token };
  }
  remove(id: string, token: string): boolean {
    if (!id || !token) return false; const k = sha(token);
    const r = this.keeper(token) ? this.db.prepare('delete from runs where id = ?').run(id) : this.db.prepare('delete from runs where id = ? and key = ?').run(id, k);
    if (r.changes) this.v++; return r.changes > 0;
  }
}

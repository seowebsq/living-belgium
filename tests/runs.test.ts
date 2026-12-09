import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { CITY } from '../shared/city.ts';
import { M_LAT } from '../shared/geo.ts';
import { clean, heat, PER_DAY, Runs, TRIM } from '../server/src/runs.ts';
import { nearestRun, parseFit } from '../web/src/live/runs.ts';

const { lat, lon } = CITY.center;
/** A straight run north from the centre: `m` metres, a point every 10 m. */
const north = (m: number, from = 0): [number, number][] => Array.from({ length: m / 10 + 1 }, (_, i) => [lon, lat + (from + i * 10) / M_LAT]);

describe('runs from visitors', () => {
  it('leaves out both ends of a run', () => {
    const [l] = clean(north(2000))!, n = l.filter((_, i) => i % 2 === 1);
    expect(Math.min(...n)).toBeGreaterThanOrEqual(TRIM); expect(Math.max(...n)).toBeLessThanOrEqual(2000 - TRIM); expect(l.length).toBeGreaterThan(100);
  });
  it('refuses what is not a run', () => {
    for (const bad of [null, 'x', [], [[lon, lat]], [[lon, 'a'], [lon, lat]], [[lon, 91], [lon, lat]], north(400), [[0, 0], [0.01, 0.01], [0.02, 0.02]]]) expect(clean(bad)).toBeNull();
  });
  it('breaks the line where the watch jumped, and at the edge of the map', () => {
    expect(clean([...north(1500), ...north(1500, 3000)])!.length).toBe(2);
    const out = clean([...north(1000), [lon, CITY.bounds.north + 0.01], ...north(1000, 20)]); expect(out === null || out.every((l) => l.every((v, i) => i % 2 === 0 || v < 5000))).toBe(true);
  });
  it('keeps a run, counts a visitor for the day, and gives it back only for its token', () => {
    const r = new Runs(new Database(':memory:')), a = r.add(north(2000), 'v') as { id: string; token: string };
    expect(a.id).toBeTruthy(); expect(JSON.parse(r.list()).ids).toEqual([a.id]);
    expect(r.one(a.id, a.token)!.length).toBe(1); expect(r.one(a.id, 'wrong')).toBeNull(); expect(r.one(a.id, '')).toBeNull(); expect(r.one('nope', a.token)).toBeNull();
    expect(r.remove(a.id, 'wrong')).toBe(false); expect(r.remove(a.id, '')).toBe(false); expect(r.remove(a.id, a.token)).toBe(true); expect(JSON.parse(r.list()).lines).toEqual([]);
    for (let i = 1; i < PER_DAY; i++) r.add(north(2000), 'v');
    expect(r.add(north(2000), 'v')).toEqual({ error: 'limit', status: 429 }); expect('id' in r.add(north(2000), 'w')).toBe(true);
    expect('id' in r.add(north(2000), 'v', Date.now() + 864e5)).toBe(true);
  });
  it('lets the keeper take any run away, and nobody else', () => {
    process.env.RUNS_ADMIN_TOKEN = 'keeper'; const r = new Runs(new Database(':memory:')); delete process.env.RUNS_ADMIN_TOKEN;
    const a = r.add(north(2000), 'v') as { id: string }; expect(r.remove(a.id, 'someone')).toBe(false); expect(r.remove(a.id, 'keeper')).toBe(true);
    const open = new Runs(new Database(':memory:')), b = open.add(north(2000), 'v') as { id: string }; expect(open.remove(b.id, '')).toBe(false); expect(open.remove(b.id, 'keeper')).toBe(false);
  });
  it('shows visitors how often a stretch is run, and only the keeper the runs', () => {
    const a = [[0, 0, 500, 0]], b = [[0, 3, 500, 3]], c = [[0, 400, 500, 400]], len = (ls: number[][]) => ls.reduce((s, l) => { for (let i = 0; i + 3 < l.length; i += 2) s += Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]); return s; }, 0);
    const [once, few, often, most] = heat([a, b, c]);
    expect(len(few)).toBeCloseTo(500, 0); expect(len(once)).toBeCloseTo(500, 0); expect(often).toEqual([]); expect(most).toEqual([]);      // two runs down one street are one line
    expect(len(heat(Array.from({ length: 10 }, () => a))[3])).toBeCloseTo(500, 0); expect(heat([])).toEqual([[], [], [], []]);
    process.env.RUNS_ADMIN_TOKEN = 'keeper'; const r = new Runs(new Database(':memory:')); delete process.env.RUNS_ADMIN_TOKEN; r.add(north(2000), 'v');
    expect(Object.keys(JSON.parse(r.heat()))).toEqual(['classes']); expect(r.keeper('keeper')).toBe(true); expect(r.keeper('x')).toBe(false); expect(r.keeper('')).toBe(false);
    expect(new Runs(new Database(':memory:')).keeper('')).toBe(false);
  });
  it('finds the run under a click', () => {
    const d = { lines: [[0, 0, 100, 0], [0, 200, 100, 200]], ids: ['a', 'b'] };
    expect(nearestRun(d, 50, 10)).toBe('a'); expect(nearestRun(d, 50, 190)).toBe('b'); expect(nearestRun(d, 50, 100)).toBeNull(); expect(nearestRun(d, 120, 0)).toBe('a'); expect(nearestRun(d, 140, 0)).toBeNull();
  });
  it('reads positions from a FIT file', () => {
    const semi = (deg: number) => Math.round((deg * 2 ** 31) / 180), recs = [[50.9, 4.4], [50.91, 4.41]];
    const b = new DataView(new ArrayBuffer(12 + 12 + recs.length * 9)); let p = 0;
    b.setUint8(0, 12); b.setUint32(4, 12 + recs.length * 9, true); [...'.FIT'].forEach((c, i) => b.setUint8(8 + i, c.charCodeAt(0))); p = 12;
    for (const v of [0x40, 0, 0, 20, 0, 2, 0, 4, 0x85, 1, 4, 0x85]) b.setUint8(p++, v);            // record: latitude and longitude, 4 bytes each
    for (const [la, lo] of recs) { b.setUint8(p++, 0); b.setInt32(p, semi(la), true); b.setInt32(p + 4, semi(lo), true); p += 8; }
    const out = parseFit(b.buffer); expect(out.length).toBe(2); expect(out[1][0]).toBeCloseTo(4.41, 5); expect(out[1][1]).toBeCloseTo(50.91, 5);
    expect(() => parseFit(new ArrayBuffer(20))).toThrow();
  });
});

import { expect, it } from 'vitest';
import { measure, walkFrom, walkTour, type Heritage } from '../web/src/live/walk.ts';

// buildings on a ring of 300 m round the origin, one every 30 degrees, and one far away
const ring = Array.from({ length: 12 }, (_, k): Heritage['places'][number] => { const a = (k * 30 * Math.PI) / 180; return [Math.round(300 * Math.sin(a)), Math.round(300 * Math.cos(a)), [`Huis ${k}`, `Maison ${k}`], [`Regel ${k}.`, `Ligne ${k}.`], [`https://example.org/nl/${k}`, `https://example.org/fr/${k}`], k === 0 ? 'https://example.org/p.jpg' : null]; });
const h: Heritage = { credit: 'The inventory', langs: ['nl', 'fr'], places: [...ring, [9000, 9000, ['Ver'], ['Ver.'], [''], null]] };

it('lays a loop of about the asked length past buildings round the spot, clockwise from north', () => {
  const stops = walkFrom(h.places, 0, 0, 40)!; // 40 minutes: seven stops, a ring of about 250 m
  expect(stops.length).toBeGreaterThanOrEqual(5); expect(stops.length).toBeLessThanOrEqual(7); expect(stops.every((s) => s.i < 12)).toBe(true);
  const bearing = stops.map((s) => (Math.atan2(s.x, s.n) * 180 / Math.PI + 360) % 360); expect([...bearing].sort((a, b) => a - b)).toEqual(bearing);
  const m = measure(0, 0, stops); expect(m.minutes).toBeGreaterThan(25); expect(m.minutes).toBeLessThan(60); expect(m.metres).toBeCloseTo((m.minutes - stops.length * 1.5) * 75, 5);
  // nothing in reach: no walk
  expect(walkFrom(h.places, 5000, -5000, 20)).toBeNull(); expect(walkFrom([], 0, 0, 20)).toBeNull();
});

it('tells the walk as a tour in the visitor\'s language, with the way on and the picture through the page\'s own relay', () => {
  const stops = walkFrom(h.places, 0, 0, 40)!, t = walkTour(h, 0, 0, stops, 'fr', 'Promenade', (m, b) => `${Math.round(m)} m at ${Math.round(b)}`);
  expect(t.id).toBe('walk'); expect(t.credit).toBe('The inventory'); expect(t.stops).toHaveLength(stops.length);
  expect(t.stops[0].n).toMatch(/^Maison \d+$/); expect(t.stops[0].t).toMatch(/^Ligne/); expect(t.stops[0].u).toMatch(/\/fr\//); expect(t.stops[0].z).toBe(-stops[0].n); expect(t.stops[0].d).toMatch(/^\d+ m at \d+$/); expect(t.stops.at(-1)!.d).toBeNull();
  const first = t.stops.find((s) => s.n === 'Maison 0'); if (first) expect(first.i).toEqual(['/api/img?u=' + encodeURIComponent('https://example.org/p.jpg'), 'Maison 0', 'The inventory']);
  // a language the list has not got falls back to its first
  expect(walkTour(h, 0, 0, stops, 'en', 'Walk', () => '').stops[0].n).toMatch(/^Huis/);
});

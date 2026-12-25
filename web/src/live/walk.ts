import type { Tour } from './tours.ts';

/**
 * A heritage walk from a spot the visitor picks: a loop past buildings of the city's inventory, where the city baked
 * the list (tools/bake/walk_list.py): /city/walk/heritage.json, { credit, langs, places: [[x, n, names, lines, pages,
 * picture], ...] } in metres east and north of the centre, the texts in the order of `langs`. The list is read when a
 * walk is first asked for. The walk is handed to the tours (live/tours.ts) and told like one.
 * ponytail: the loop is drawn and measured stop to stop as the crow flies, with a third added for the streets; laid over
 * the street network (as cities/vilvoorde/bake/loops.py does for running loops) when the estimate proves too rough.
 */
export interface Heritage { credit: string; langs: string[]; places: [number, number, string[], string[], string[], string | null][] }
export interface WalkStop { /** index in the list */ i: number; x: number; n: number }
/** metres a minute on foot, minutes spent at a stop, and how much longer the streets are than the straight line */
const PACE = 75, PAUSE = 1.5, STREETS = 1.3;

/** The length of a loop from (x, n) past the stops and back, by the streets, and the minutes it takes with its pauses. */
export function measure(x: number, n: number, stops: WalkStop[]): { metres: number; minutes: number } {
  let d = 0, px = x, pn = n; for (const s of [...stops, { x, n }]) { d += Math.hypot(s.x - px, s.n - pn); px = s.x; pn = s.n; }
  const metres = d * STREETS; return { metres, minutes: metres / PACE + stops.length * PAUSE };
}

/**
 * Stops for a loop of about `minutes` from (x, n): the compass round the spot is cut into as many slices as there are
 * to be stops (one for every six minutes, three to twelve), and from each slice comes the building nearest the ring a
 * loop of that length would run along. Clockwise from north. Null where fewer than two slices have a building in reach.
 */
export function walkFrom(places: Heritage['places'], x: number, n: number, minutes: number): WalkStop[] | null {
  const K = Math.min(12, Math.max(3, Math.round(minutes / 6))), straight = (Math.max(5, minutes - K * PAUSE) * PACE) / STREETS, r = straight / (2 + 2 * (K - 1) * Math.sin(Math.PI / K));
  const best: (WalkStop & { off: number })[] = [];
  places.forEach((p, i) => { const dx = p[0] - x, dn = p[1] - n, d = Math.hypot(dx, dn); if (d < 0.4 * r || d > 1.6 * r) return; const k = Math.floor(((Math.atan2(dx, dn) + 2 * Math.PI) % (2 * Math.PI)) / ((2 * Math.PI) / K)) % K, off = Math.abs(d - r); if (!best[k] || off < best[k].off) best[k] = { i, x: p[0], n: p[1], off }; });
  const stops = best.filter(Boolean).map(({ i, x, n }) => ({ i, x, n })); return stops.length < 2 ? null : stops;
}

/** The walk as a tour in the visitor's language (the list's first where it has not got theirs). `way` writes the way on: metres and a bearing in degrees. */
export function walkTour(h: Heritage, x: number, n: number, stops: WalkStop[], lang: string, title: string, way: (metres: number, bearing: number) => string): Tour {
  const l = Math.max(0, h.langs.indexOf(lang)), m = measure(x, n, stops);
  return { id: 'walk', title, about: '', minutes: [Math.round(m.minutes)], credit: h.credit, stops: stops.map((s, k) => { const p = h.places[s.i], next = stops[k + 1], pic = p[5]; return { n: p[2][l] ?? p[2][0], x: s.x, z: -s.n, t: p[3][l] ?? p[3][0] ?? '', d: next ? way(Math.hypot(next.x - s.x, next.n - s.n) * STREETS, ((Math.atan2(next.x - s.x, next.n - s.n) * 180) / Math.PI + 360) % 360) : null, u: p[4][l] || p[4][0] || null, i: pic ? ['/api/img?u=' + encodeURIComponent(pic), p[2][l] ?? p[2][0], h.credit] : null }; }) };
}

let list: Promise<Heritage | null> | undefined;
/** The city's list, read once. Null in a city that has none. */
export const heritage = () => (list ??= fetch('/city/walk/heritage.json').then((r) => (r.ok ? (r.json() as Promise<Heritage>) : null), () => null));

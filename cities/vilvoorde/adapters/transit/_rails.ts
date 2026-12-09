import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

/** The railway as a network (cities/vilvoorde/bake/rails.py): points, and for each point the points one step along the rails. */
export interface Rails { lat: Float64Array; lon: Float64Array; next: number[][]; /** steps that are in a tunnel, as from * points + to */ under: Set<number> }
/** a point passed, and whether the step on from it is in a tunnel */
export type Passed = [lat: number, lon: number, under: 0 | 1];
type LatLon = [lat: number, lon: number];

export function rails(d: { n: number[]; w: number[][]; t?: number[] }): Rails {
  const k = d.n.length / 2, lat = new Float64Array(k), lon = new Float64Array(k), next: number[][] = Array.from({ length: k }, () => []);
  for (let i = 0; i < k; i++) { lat[i] = d.n[i * 2] / 1e5; lon[i] = d.n[i * 2 + 1] / 1e5; }
  const under = new Set<number>();
  d.w.forEach((w, n) => { for (let i = 1; i < w.length; i++) { next[w[i - 1]].push(w[i]); next[w[i]].push(w[i - 1]); if (d.t?.[n]) { under.add(w[i - 1] * k + w[i]); under.add(w[i] * k + w[i - 1]); } } });
  return { lat, lon, next, under };
}
/** Null when the bake has not made the file: trains then go in straight lines. */
export function loadRails(file: string): Rails | null { try { return rails(JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'))); } catch { return null; } }

const metres = (aLat: number, aLon: number, bLat: number, bLon: number) => Math.hypot((aLat - bLat) * 111200, (aLon - bLon) * 111200 * Math.cos((aLat * Math.PI) / 180));

/**
 * The shortest way over the rails from one place to another, as the points passed. A station is taken to be every point
 * of the network within `reach` metres of it, so any of its tracks will do. Null when a place is not on the network,
 * when the two are not joined, or when the way round is so much longer than the straight line that it cannot be right.
 */
export function route(r: Rails, a: LatLon, b: LatLon, reach = 250): Passed[] | null {
  const k = r.lat.length, cost = new Float64Array(k).fill(Infinity), from = new Int32Array(k).fill(-1), goal = new Uint8Array(k), limit = metres(a[0], a[1], b[0], b[1]) * 2.5 + 5000;
  const heap: number[] = [], push = (i: number) => { heap.push(i); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (cost[heap[p]] <= cost[heap[c]]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let p = 0; for (;;) { let m = p; const l = p * 2 + 1, q = l + 1; if (l < heap.length && cost[heap[l]] < cost[heap[m]]) m = l; if (q < heap.length && cost[heap[q]] < cost[heap[m]]) m = q; if (m === p) break; [heap[p], heap[m]] = [heap[m], heap[p]]; p = m; } } return top; };
  let goals = 0;
  for (let i = 0; i < k; i++) { const da = metres(a[0], a[1], r.lat[i], r.lon[i]); if (da <= reach) { cost[i] = da; push(i); } if (metres(b[0], b[1], r.lat[i], r.lon[i]) <= reach) { goal[i] = 1; goals++; } }
  if (!heap.length || !goals) return null;
  const done = new Uint8Array(k);
  while (heap.length) {
    const i = pop(); if (done[i]) continue; done[i] = 1; if (cost[i] > limit) return null;
    if (goal[i]) { const out: Passed[] = []; for (let j = i, on = -1; j >= 0; on = j, j = from[j]) out.push([r.lat[j], r.lon[j], on >= 0 && r.under.has(j * k + on) ? 1 : 0]); return out.reverse(); }
    for (const j of r.next[i]) { const c = cost[i] + metres(r.lat[i], r.lon[i], r.lat[j], r.lon[j]); if (c < cost[j]) { cost[j] = c; from[j] = i; push(j); } }
  }
  return null;
}

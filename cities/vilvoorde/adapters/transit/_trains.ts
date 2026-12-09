import { bearing, distM } from '../../../../server/src/core/adapter.ts';

/** One call of a train, with the delay already added to its times (ms). `path` is the rails' course from here to the next call, where it is known. */
export interface Stop { name: string; lat: number; lon: number; arr: number; dep: number; path?: [lat: number, lon: number, under?: 0 | 1][] | null }
export interface Place { lat: number; lon: number; heading?: number; speed: number; /** the stop it stands at, or is on its way to */ stop: string; stopped: boolean; /** in a tunnel, where the rails' course says so */ underground?: boolean }

/** The point a share `f` (0 to 1) of the way along a line of points, and which way the line runs there. */
export function along(path: [number, number, (0 | 1)?][], f: number): { lat: number; lon: number; heading: number; length: number; under: boolean } {
  const d = [0]; for (let i = 1; i < path.length; i++) d.push(d[i - 1] + distM(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1]));
  const length = d[d.length - 1], want = Math.max(0, Math.min(1, f)) * length; let i = 1; while (i < path.length - 1 && d[i] < want) i++;
  const a = path[i - 1], b = path[i], g = d[i] > d[i - 1] ? (want - d[i - 1]) / (d[i] - d[i - 1]) : 0;
  return { lat: a[0] + (b[0] - a[0]) * g, lon: a[1] + (b[1] - a[1]) * g, heading: bearing(a[0], a[1], b[0], b[1]), length, under: a[2] === 1 };
}

/**
 * Where a train is at `now`, worked out from its calls: standing at a stop between arriving and leaving, otherwise on
 * its way to the next one, as far along as the time is: along the rails where their course is known, on the straight
 * line otherwise. Null before its first call and after its last.
 * ponytail: one speed between two calls. Slowing into a station, when someone watches closely enough to mind.
 */
export function place(stops: Stop[], now: number): Place | null {
  if (stops.length < 2 || now < stops[0].dep - 60e3 || now > stops[stops.length - 1].arr) return null;
  for (let i = 0; i < stops.length; i++) {
    const a = stops[i], b = stops[i + 1];
    if (now <= a.dep || !b) return { lat: a.lat, lon: a.lon, speed: 0, stop: a.name, stopped: true };
    if (now < b.arr) {
      const f = (now - a.dep) / Math.max(1, b.arr - a.dep), secs = Math.max(1, (b.arr - a.dep) / 1000);
      if (a.path && a.path.length > 1) { const p = along(a.path, f); return { lat: p.lat, lon: p.lon, heading: p.heading, speed: p.length / secs, stop: b.name, stopped: false, underground: p.under }; }
      return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, heading: bearing(a.lat, a.lon, b.lat, b.lon), speed: distM(a.lat, a.lon, b.lat, b.lon) / secs, stop: b.name, stopped: false };
    }
  }
  return null;
}

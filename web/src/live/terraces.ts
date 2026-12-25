import type { Entity } from '../../../shared/model.ts';
import { toLat, toLon } from '../../../shared/geo.ts';

/**
 * Café terraces and whether the sun reaches them, where the city baked them (tools/bake/terraces.py):
 * /city/sun/terraces.json, { bins, places: [[name, kind, x, n, horizon], ...] } in metres east and north of the centre.
 * A horizon is base64 of `bins` bytes, one for each slice of the compass clockwise from north: the angle in degrees the
 * sun must stand above to clear the roofs that way. The page sets the sun of the hour its light shows against it, so
 * the slider under Light answers "and at five?". It says where direct sun can reach, not that the sky is clear.
 */
export interface Terrace { name: string; kind: string; lat: number; lon: number; hz: Uint8Array }
export interface SunAt { t: number; alt: number; az: number }
const STEP = 5 * 60e3;

/** Does the sun, this high and on this bearing (degrees), clear the roofs round a terrace? */
export const sunlit = (hz: Uint8Array, alt: number, az: number) => alt > 0 && alt > hz[Math.floor(((((az % 360) + 360) % 360) / 360) * hz.length) % hz.length];

/** The sun from t on, every five minutes until it has set (or for 18 hours): empty at night. */
export function sunPath(t: number, sun: (t: number) => { alt: number; az: number }): SunAt[] {
  const out: SunAt[] = []; for (let k = 0; k < 216; k++) { const s = sun(t + k * STEP); if (s.alt <= 0) break; out.push({ t: t + k * STEP, alt: s.alt, az: s.az }); } return out;
}

/** What a terrace's card says: whether it has sun at the start of the path, and until or from when. `at` writes a time. */
export function sunText(hz: Uint8Array, path: SunAt[], at: (t: number) => string): { sun: boolean; text: string } {
  if (!path.length) return { sun: false, text: 'The sun is down' };
  const now = sunlit(hz, path[0].alt, path[0].az), turn = path.find((p) => sunlit(hz, p.alt, p.az) !== now);
  if (now) return { sun: true, text: turn ? `In the sun until ${at(turn.t)}` : 'In the sun until sunset' };
  return { sun: false, text: turn ? `In the shade, sun from ${at(turn.t)}` : 'In the shade until sunset' };
}

/** The terraces as the map's places, each saying how it stands at the head of the path. */
export function terraceEntities(ts: Terrace[], path: SunAt[], t: number, at: (t: number) => string): Entity[] {
  return ts.map((x, i): Entity => { const s = sunText(x.hz, path, at); return { id: `terraces:${i}`, kind: 'place', source: 'terraces', label: x.name, lat: x.lat, lon: x.lon, t, basis: 'estimated', props: { sun: s.sun, readings: [{ name: 'Direct sun', value: s.text }] } }; });
}

/** Read the city's terraces. Quiet in a city that has none. */
export async function loadTerraces(): Promise<Terrace[]> {
  try {
    const r = await fetch('/city/sun/terraces.json', { priority: 'low' }); if (!r.ok) return [];
    const d = (await r.json()) as { bins: number; places: [string, string, number, number, string][] };
    return d.places.map(([name, kind, x, n, h]) => ({ name, kind, lat: toLat(-n), lon: toLon(x), hz: Uint8Array.from(atob(h), (c) => c.charCodeAt(0)) })).filter((x) => x.hz.length === d.bins);
  } catch { return []; }
}

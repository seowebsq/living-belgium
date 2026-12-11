/** Local metric frame (x east, z south, y up; metres from CENTER). Mirrors tools/bake/geo.py. */
import { CENTER } from './model.ts';
const p = (CENTER.lat * Math.PI) / 180;
export const M_LAT = 111132.954 - 559.822 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p);
export const M_LON = 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p) + 0.118 * Math.cos(5 * p);
export const toX = (lon: number) => (lon - CENTER.lon) * M_LON;
export const toZ = (lat: number) => -(lat - CENTER.lat) * M_LAT;
export const toLon = (x: number) => x / M_LON + CENTER.lon;
export const toLat = (z: number) => -z / M_LAT + CENTER.lat;
/** A web mercator tile's square in metres, minx,miny,maxx,maxy: what a WMS is asked for, {bbox} in an old map's address. */
export function tileBbox(z: number, x: number, y: number): string {
  const R = 20037508.342789244, s = (2 * R) / 2 ** z;
  return [-R + x * s, R - (y + 1) * s, -R + (x + 1) * s, R - y * s].map((v) => v.toFixed(2)).join(',');
}

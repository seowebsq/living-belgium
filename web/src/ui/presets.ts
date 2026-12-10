import { sunMoon } from '../engine/sky.ts';
import { hourIn } from './dom.ts';
const H = 3600e3;
/** the latest moment at or before t at hour h of the city's clock */
const lastAt = (t: number, h: number) => t - ((((hourIn(t) - h) % 24) + 24) % 24) * H;
/** that day's sunset (the sun's upper edge on the horizon, by the same ephemeris that lights the scene), found by halving the afternoon from noon n */
function sunset(n: number) { let a = n, b = n + 12 * H; if (sunMoon(a).sun.alt < -0.833 || sunMoon(b).sun.alt > -0.833) return null; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (sunMoon(m).sun.alt > -0.833) a = m; else b = m; } return Math.round(b / 60e3) * 60e3; }
/**
 * Moments worth replaying, each on the most recent recorded day that has it, with ten minutes after it to watch; one
 * the recording does not reach is not offered. ponytail: the commute and the last trains are fixed hours (08:00, 00:30)
 * for every city; a city.json field if one city's night differs.
 */
export function presets(range: { from: number; to: number }): [string, number][] {
  const end = range.to - 10 * 60e3, noon = lastAt(end, 12); let ss = sunset(noon); if (ss != null && ss > end) ss = sunset(noon - 24 * H);
  return ([['Morning commute', lastAt(end, 8)], ['Sunset', ss], ['Last trains', lastAt(end, 0.5)]] as [string, number | null][]).filter((p): p is [string, number] => p[1] != null && p[1] >= range.from);
}

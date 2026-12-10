import { LOC, h } from './dom.ts';
/**
 * The ups and downs of a loop or a run, from the ground the scene stands on (the city's height grid, en.city.height):
 * sampled every `step` metres along lines kept as [x, n, x, n, ...] (metres east and north of the centre, as the server
 * keeps runs). A break between lines adds no distance. The climb is every rise between samples added up, so it is the
 * ground's climb, not a watch's: bridges and stairs are not in it.
 */
export function profile(lines: number[][], height: (x: number, z: number) => number, step = 25) {
  const d: number[] = [], e: number[] = []; let run = 0, climb = 0;
  const at = (x: number, n: number) => { const v = height(x, -n); if (d.length && v > e[e.length - 1]) climb += v - e[e.length - 1]; d.push(run); e.push(v); };
  for (const l of lines) { for (let i = 0; i + 3 < l.length; i += 2) { const dx = l[i + 2] - l[i], dn = l[i + 3] - l[i + 1], len = Math.hypot(dx, dn), k = Math.max(1, Math.ceil(len / step)); for (let j = 0; j < k; j++) at(l[i] + (dx * j) / k, l[i + 1] + (dn * j) / k); run += len; } if (l.length >= 2) at(l[l.length - 2], l[l.length - 1]); }
  return { d, e, km: run / 1000, climb: Math.round(climb), lo: Math.round(Math.min(...e)), hi: Math.round(Math.max(...e)) };
}
/** The profile as a small drawing, with its numbers in words beside it for anyone who cannot see the drawing. ponytail: metres, as the cities with runs measure; fLen if a city in feet gets loops. */
export function profileFig(p: ReturnType<typeof profile>) {
  const W = 240, H = 56, span = Math.max(5, p.hi - p.lo), end = p.d[p.d.length - 1] || 1, NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('width', String(W)); s.setAttribute('height', String(H)); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'prof');
  path.setAttribute('d', 'M' + p.d.map((x, i) => `${((x / end) * W).toFixed(1)},${(H - 2 - ((p.e[i] - p.lo) / span) * (H - 4)).toFixed(1)}`).join('L')); s.append(path);
  return h('figure', { class: 'prof' }, s, h('figcaption', {}, `Climbs ${p.climb} m over ${p.km.toLocaleString(LOC, { maximumFractionDigits: 1 })} km, between ${p.lo} m and ${p.hi} m high.`));
}

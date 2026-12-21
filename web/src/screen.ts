/**
 * A screen for one place: the city moving around an address, with the next departures from the nearest stops, the weather
 * and what is in the way. Meant for a wall in a lobby, so nothing here needs a hand.
 *   /screen.html?lat=50.8455&lon=4.3571&name=Central+Station&lang=nl      (r=600 for the radius in metres)
 * ponytail: a mock-up to show people. The place comes from the address, anyone can open any place, and nothing is sold
 * or locked yet; a paid version needs a key per screen and its own share of the departures budget on the server.
 */
import { CITY } from '../../shared/city.ts';
import { inBounds } from '../../shared/model.ts';
import { toX, toZ } from '../../shared/geo.ts';
import { LANG, LOC, fLen, fTemp, fTime, h, tr, weatherWords } from './ui/dom.ts';
import { sortNear, type Near } from './ui/near.ts';

const q = new URLSearchParams(location.search), $ = (id: string) => document.getElementById(id)!;
const lat = +(q.get('lat') ?? CITY.center.lat), lon = +(q.get('lon') ?? CITY.center.lon), r = Math.min(2000, Math.max(200, +(q.get('r') ?? 600) || 600));
const ok = Number.isFinite(lat) && Number.isFinite(lon) && inBounds(lat, lon);
if (LANG) document.documentElement.lang = LANG;
$('name').textContent = q.get('name')?.slice(0, 40) || CITY.name; $('by').textContent = `${CITY.title} · ${location.host}`; document.title = `${$('name').textContent} · ${CITY.title}`;

// the city itself, without its buttons, turning slowly around the place
const map = $('map') as HTMLIFrameElement, x = Math.round(toX(lon)), z = Math.round(toZ(lat)); let az = 20;
map.addEventListener('load', () => {
  const d = map.contentDocument; if (!d) return; d.head.append(Object.assign(d.createElement('style'), { textContent: '#ui{display:none}' }));
  setInterval(() => { az = (az + 30) % 360; (map.contentWindow as any)?.lb?.e?.rig.flyTo({ x, z, dist: 900, az, tilt: 38 }); }, 40e3);
});
if (ok) map.src = `/${LANG ? '?lang=' + LANG : ''}#${x},${z},900,${az},38`;

const tick = () => { const now = new Date(); $('clock').textContent = now.toLocaleTimeString(LOC, { timeZone: CITY.tz, hour: '2-digit', minute: '2-digit' }); $('date').textContent = now.toLocaleDateString(LOC, { timeZone: CITY.tz, weekday: 'long', day: 'numeric', month: 'long' }); };
tick(); setInterval(tick, 5000);

type Dep = { route?: string; color?: string; headsign?: string; minutes?: number | null; t?: number; status?: string };
async function departures(stop: string): Promise<Dep[]> { const res = await fetch('/api/predictions?stop=' + encodeURIComponent(stop)).catch(() => null); return res?.ok ? ((await res.json()) as Dep[]).slice(0, 3) : []; }
const row = (d: Dep) => { const to = d.headsign && d.route && d.headsign.startsWith(d.route + ' ') ? d.headsign.slice(d.route.length + 1) : (d.headsign ?? ''); return h('li', {}, h('span', { class: 'line', style: /^#[0-9a-f]{6}$/i.test(d.color ?? '') ? `background:${d.color}` : '' }, d.route ?? ''), h('span', { class: 'to' }, to, d.status ? h('small', {}, d.status) : null), h('span', { class: 'min' }, d.minutes == null ? '' : d.minutes <= 0 ? tr('now') : d.minutes < 60 ? `${d.minutes} min` : fTime(d.t ?? Date.now() + d.minutes * 60000))); };

async function draw() {
  if (!ok) { $('stops').replaceChildren(h('p', {}, 'That place is outside the area this site covers.')); return; }
  try {
    const res = await fetch(`/api/near?lat=${lat}&lon=${lon}&r=${r}`); if (!res.ok) throw new Error(String(res.status));
    const n: Near = await res.json(), now = Date.now(), s = sortNear(n, now), w = n.weather?.value;
    // three stops at most: the server allows few new departure lookups a minute, shared by every visitor
    let stops = s.stops.slice(0, 3), deps = await Promise.all(stops.map((e) => (e.props.stopId ? departures(String(e.props.stopId)) : [])));
    // a stop with nothing to say gives its room to the others (the last one stays, to say there is nothing)
    if (deps.some((d) => d.length)) { stops = stops.filter((_, i) => deps[i].length); deps = deps.filter((d) => d.length); }
    $('wx').replaceChildren(...(w ? [h('b', {}, w.tempC != null ? fTemp(w.tempC) : ''), weatherWords(w).slice(w.tempC != null ? 1 : 0, 4).join(' · ')] : []));
    $('stops').replaceChildren(...(stops.length ? stops.map((e, i) => h('section', {}, h('h2', {}, e.label, h('small', {}, fLen(e.d))), deps[i].length ? h('ul', {}, ...deps[i].map(row)) : h('p', { class: 'quiet' }, 'No departures predicted.'))) : [h('p', { class: 'quiet' }, 'No stops close by.')]));
    const worst = s.disruptions[0]; $('notice').replaceChildren(...(worst ? [h('strong', {}, worst.title), worst.place ? ` · ${worst.place}` : ''] : []));
    $('age').textContent = `${tr('Updated')} ${fTime(now)}`;
  } catch { $('age').textContent = tr('The live city could not be reached. Trying again in a minute.'); }
}
void draw(); setInterval(() => void draw(), 30e3);

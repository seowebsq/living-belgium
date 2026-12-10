/**
 * The city without the map: what is around one saved place (the weather, the nearest stops and their departures, what is on,
 * what is in the way) as a plain page, for screen readers, small phones and devices that cannot draw the 3D city. It loads
 * neither three.js nor the engine. The place is kept on this device only (lb.home, the same key the 3D app's places panel
 * sets) and goes to the server only as the point /api/near is asked about.
 */
import { CITY } from '../../shared/city.ts';
import { inBounds, type CityEvent } from '../../shared/model.ts';
import { toLat, toLon } from '../../shared/geo.ts';
import { BASIS, LANG, ago, fDay, fLen, fTime, fWhen, h, safeUrl, tr, weatherWords } from './ui/dom.ts';
import { sortNear, type Near } from './ui/near.ts';

type Home = { n: string; lat: number; lon: number };
const get = (): Home | null => { try { return JSON.parse(localStorage.getItem('lb.home') ?? 'null'); } catch { return null; } };
const put = (v: Home | null) => { try { if (v) localStorage.setItem('lb.home', JSON.stringify(v)); else localStorage.removeItem('lb.home'); } catch { /* private mode */ } };
if (LANG) document.documentElement.lang = LANG;
document.title = `${tr('Nearby')} · ${CITY.title}`; document.querySelector('header a')!.textContent = tr('Open the live 3D city');
const pick = document.getElementById('pick')!, out = document.getElementById('out')!, status = document.getElementById('status')!;
/** said politely to a screen reader: only what follows the visitor's own action, never the minute's refresh */
const say = (s: string) => { status.textContent = tr(s); };

// the city's opening views as places to choose; the whole-city ones are too wide to be a neighbourhood
const PLACES = (CITY.places ?? []).filter(([, p]) => (p.dist ?? 0) <= 8000).map(([n, p]) => ({ n, lat: +toLat(p.z ?? 0).toFixed(5), lon: +toLon(p.x ?? 0).toFixed(5) }));
function choose(p: Home) { if (!inBounds(p.lat, p.lon)) return say('That place is outside the area this site covers.'); put(p); say(p.n); drawPick(); void draw(); }
function locate() { say('Finding your location…'); navigator.geolocation?.getCurrentPosition((g) => choose({ n: tr('My location'), lat: +g.coords.latitude.toFixed(4), lon: +g.coords.longitude.toFixed(4) }), () => say('Your browser did not give a location.'), { maximumAge: 300e3, timeout: 15e3 }); if (!navigator.geolocation) say('Your browser did not give a location.'); }
function drawPick() {
  const home = get();
  pick.replaceChildren(h('h2', {}, 'My neighbourhood'), h('p', {}, home ? h('strong', {}, home.n) : 'Choose a place to see what is around it.'), h('p', {}, h('button', { type: 'button', onclick: locate }, 'Use my location'), home ? h('button', { type: 'button', onclick: () => { put(null); say('Forgotten.'); drawPick(); void draw(); } }, 'Forget this place') : null),
    ...(PLACES.length ? [h('h3', {}, 'Or choose a place'), h('ul', { class: 'chips' }, ...PLACES.map((p) => h('li', {}, h('button', { type: 'button', 'aria-pressed': String(home?.n === p.n), onclick: () => choose(p) }, p.n))))] : []), h('p', { class: 'quiet' }, 'Your place is kept on this device only.'));
}

/** how something is known and how old it is, in the cards' words */
const prov = (basis: string, t: number, now: number) => h('small', {}, BASIS[basis] ?? basis, now - t > -60e3 && now - t < 400 * 86400e3 ? ` · ${ago(now - t)} ago` : '');
const when = (e: CityEvent, now: number) => (e.start ? (e.props.allDay ? fDay(e.start) : fWhen(e.start, now)) : '');
const item = (e: CityEvent & { d?: number }, now: number) => { const u = safeUrl(e.url); return h('li', {}, h('strong', {}, e.title), h('br'), [when(e, now), e.place ?? '', e.d != null ? fLen(e.d) : tr('Across the city')].filter(Boolean).join(' · '), e.detail && e.detail !== e.title ? h('p', {}, e.detail.slice(0, 280)) : null, h('br'), prov(e.basis, e.t, now), u ? [' · ', h('a', { href: u, rel: 'noopener noreferrer' }, 'Read more')] : null); };
const list = (title: string, empty: string, l: Node[]) => h('section', {}, h('h2', {}, title), l.length ? h('ul', {}, ...l) : h('p', { class: 'quiet' }, empty));

/** one stop's next departures, as the stop cards ask for them (/api/predictions) */
async function departures(stop: string): Promise<Node> {
  const r = await fetch('/api/predictions?stop=' + encodeURIComponent(stop)).catch(() => null);
  if (!r?.ok) return h('p', { class: 'quiet' }, r?.status === 429 ? 'Departures are busy, try again in a minute.' : 'No departures predicted.');
  const l = ((await r.json()) as any[]).slice(0, 6); if (!l.length) return h('p', { class: 'quiet' }, 'No departures predicted.');
  return h('ul', {}, ...l.map((x) => h('li', {}, h('strong', {}, x.headsign && x.route && !String(x.headsign).startsWith(x.route) ? `${x.route} – ${x.headsign}` : (x.headsign ?? x.route)), ' · ', x.minutes == null ? '' : x.minutes <= 0 ? 'now' : x.minutes < 60 ? `${x.minutes} min` : fTime(x.t ?? Date.now() + x.minutes * 60000), x.status ? ` · ${x.status}` : '', ' · ', h('small', {}, x.basis === 'scheduled' ? 'Timetable only' : 'Predicted'))));
}

let busy = false;
async function draw() {
  const home = get(); if (!home) { out.replaceChildren(); return; } if (busy) return; busy = true;
  try {
    const r = await fetch(`/api/near?lat=${home.lat}&lon=${home.lon}&r=600`); if (!r.ok) throw new Error(String(r.status));
    const n: Near = await r.json(), now = Date.now(), s = sortNear(n, now), w = n.weather;
    // departures for the two nearest stops only: the server allows few new lookups a minute, shared by every visitor
    const deps = await Promise.all(s.stops.map((x, i) => (i < 2 && x.props.stopId ? departures(String(x.props.stopId)) : null)));
    out.replaceChildren(
      h('section', {}, h('h2', {}, 'Weather'), w ? h('p', {}, weatherWords(w.value).join(' · ') || '–', h('br'), prov(w.basis, w.t, now)) : h('p', { class: 'quiet' }, 'No weather reading right now.')),
      list('Stops and departures', 'No stops close by.', s.stops.map((x, i) => h('li', {}, h('h3', {}, x.label, h('small', {}, ' · ', fLen(x.d))), deps[i]))),
      list('Disruptions', 'No disruptions nearby.', s.disruptions.map((e) => item(e, now))),
      list('Events nearby', 'Nothing on nearby.', s.events.map((e) => item(e, now))),
      h('p', { class: 'quiet' }, 'Updated', ' ' + fTime(now)));
  } catch { out.replaceChildren(h('p', {}, 'The live city could not be reached. Trying again in a minute.')); }
  busy = false;
}
// refreshed each minute, unless the visitor is hidden away or is on a link in the list (a redraw would take their place)
drawPick(); void draw(); setInterval(() => { if (!document.hidden && !out.contains(document.activeElement)) void draw(); }, 60e3);

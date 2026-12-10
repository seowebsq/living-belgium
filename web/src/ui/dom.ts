import { CITY, pickLanguage } from '../../../shared/city.ts';
/** Tiny hyperscript. All text goes through textContent, so feed data can never become markup. */
type Kid = Node | string | number | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v); else if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k === 'title' || k === 'aria-label' || k === 'placeholder') e.setAttribute(k, tr(String(v))); else if (k in e && k !== 'list') (e as any)[k] = v; else e.setAttribute(k, v === true ? '' : String(v)); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : typeof c === 'string' ? tr(c) : String(c)); return e;
}
export function svg(path: string, size = 18, extra = ''): SVGSVGElement { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', String(size)); s.setAttribute('height', String(size)); s.setAttribute('aria-hidden', 'true'); if (extra) s.setAttribute('class', extra); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', path); s.append(p); return s; }
const TZ = CITY.tz, SI = CITY.units === 'metric';
/** The languages the city offers, and this visitor's: asked for in the address (and then remembered), chosen before, or the browser's. Empty where the city has one language. */
export const LANGUAGES = CITY.languages ? Object.keys(CITY.languages) : [];
export const LANG = LANGUAGES.length ? pickLanguage(LANGUAGES, (() => { try { const q = new URLSearchParams(location.search).get('lang'); if (q && LANGUAGES.includes(q)) localStorage.setItem('lb.lang', q); return [q, localStorage.getItem('lb.lang'), ...navigator.languages]; } catch { return []; } })()) : '';
const WORDS = LANG ? CITY.languages![LANG].words : CITY.text?.words;
export const LOC = LANG ? CITY.languages![LANG].locale : (CITY.locale ?? 'en-US');
/**
 * A text in the city's language, from a word list (city.json text.words). Looked up whole first, then with each number
 * written as # and the numbers put back. A text that is not in the list stays as it is.
 * ponytail: lookup by the English text, so feed data that happens to equal an interface word is translated too, and a
 * sentence with a name in it needs its own entry. Keys and a message catalogue if that ever bites.
 */
export function translate(words: Record<string, string> | undefined, s: string): string {
  if (!words) return s; if (Object.hasOwn(words, s)) return words[s];
  const n: string[] = [], k = s.replace(/\d+(?:[.,]\d+)*/g, (m) => (n.push(m), '#')); if (!n.length || !Object.hasOwn(words, k)) return s;
  let i = 0; return words[k].replace(/#/g, () => n[i++] ?? '');
}
export const tr = (s: string) => translate(WORDS, s);
export const fTemp = (c: number) => `${Math.round(SI ? c : c * 1.8 + 32)}°`;
export const fSpeed = (mps: number) => (SI ? `${Math.round(mps * 3.6)} km/h` : `${Math.round(mps * 2.237)} mph`);
export const fLen = (m: number) => (SI ? `${Math.round(m)} m` : `${Math.round(m * 3.281)} ft`);
export const fTime = (t: number) => new Date(t).toLocaleTimeString(LOC, { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
export const fDay = (t: number) => new Date(t).toLocaleDateString(LOC, { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' });
export const dayKey = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ });
export const fWhen = (t: number, now = Date.now()) => (dayKey(t) === dayKey(now) ? fTime(t) : `${fDay(t)}, ${fTime(t)}`);
export const BASIS: Record<string, string> = { observed: 'Observed', estimated: 'Estimated', scheduled: 'Scheduled, not confirmed', historical: 'Historical record', simulated: 'Simulated' };
export const COMP = (d: number) => ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round((((d % 360) + 360) % 360) / 45) % 8];
/** The weather (the env reading "weather") in the city's words: temperature, sky, and the wind when it counts. "Clear" is also a button, so the weather's words are looked up as "weather: Clear". */
export const wx = (s: string) => { const k = 'weather: ' + s, t = tr(k); return t === k ? s : t; };
export function weatherWords(w: any): string[] {
  const p: string[] = [];
  if (w?.tempC != null) p.push(fTemp(w.tempC)); if (w?.text) p.push(wx(String(w.text))); else if (w?.wx) p.push(wx(w.wx)); if (w?.windMps > 5) p.push(`${tr(`${COMP(w.windDir ?? 0)} wind`)} ${fSpeed(w.windMps)}`); return p;
}
export function ago(ms: number): string { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s}s` : s < 5400 ? `${Math.round(s / 60)} min` : s < 129600 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} d`; }
export const hourIn = (t: number) => { const p = new Date(t).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).split(':'); return (+p[0] % 24) + +p[1] / 60; };
export const safeUrl = (u: unknown) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : undefined);

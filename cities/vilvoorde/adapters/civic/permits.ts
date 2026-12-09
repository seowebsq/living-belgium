import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { CITY } from '../../../../shared/city.ts';
import type { CityEvent } from '../../../../shared/model.ts';

/**
 * Applications for an environmental permit (omgevingsvergunning) of the last DAYS days, from the Omgevingsloket as the
 * Departement Omgeving publishes it on MercatorNet. One mark per dossier, at the middle of its ground: what is asked
 * for, how it stands, and a link to the dossier at the Omgevingsloket itself. The applicant is never asked for or shown.
 * Dossiers that were withdrawn or were never valid are left out.
 */
const b = CITY.bounds, DAYS = 90, MAX = 300;
const WFS = 'https://www.mercator.vlaanderen.be/raadpleegdienstenmercatorpubliek/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=lu:lu_omv_gd_v2&outputFormat=application/json&srsName=EPSG:4326&count=1000&sortBy=datum_indiening%20DESC&propertyName=datum_indiening,handeling_omschrijving,huidige_toestand,projectnummer,project_link,geom';
/** "Bouwen of herbouwen; Verwijderen van vrijstaande gebouwen; ..." to a title of at most two of them. */
export const permitTitle = (h: unknown) => { const l = String(h ?? '').split(';').map((s) => s.trim().replace(/\s*\(.*$/, '')).filter(Boolean); return l.length ? l.slice(0, 2).join(', ') + (l.length > 2 ? ', …' : '') : 'Omgevingsvergunning'; };
/** The middle of whatever shape a dossier has: the middle of the box round all its points. */
export function middle(coords: unknown): [number, number] | null {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  (function walk(a: any) { if (typeof a?.[0] === 'number') { w = Math.min(w, a[0]); e = Math.max(e, a[0]); s = Math.min(s, a[1]); n = Math.max(n, a[1]); } else if (Array.isArray(a)) a.forEach(walk); })(coords);
  return Number.isFinite(w) && Number.isFinite(s) ? [(w + e) / 2, (s + n) / 2] : null;
}

export default defineAdapter({
  id: 'omgevingsloket-permits',
  intervalMs: 3600e3,
  staleAfterMs: 6 * 3600e3,
  async poll(ctx) {
    const now = Date.now(), since = new Date(now - DAYS * 86400e3).toISOString().slice(0, 10);
    const cql = encodeURIComponent(`datum_indiening >= '${since}' AND BBOX(geom,${b.west},${b.south},${b.east},${b.north},'EPSG:4326')`);
    const j = await ctx.json<{ features?: any[] }>(`${WFS}&CQL_FILTER=${cql}`, { timeoutMs: 60e3 }), seen = new Set<string>(), out: CityEvent[] = [];
    for (const f of j.features ?? []) {
      const p = f.properties ?? {}, nr = String(p.projectnummer ?? ''), at = middle(f.geometry?.coordinates), t = Date.parse(p.datum_indiening);
      if (!/^\d{6,12}$/.test(nr) || seen.has(nr) || !at || !Number.isFinite(t) || /^(Stopgezet|Niet rechtsgeldig)/i.test(p.huidige_toestand ?? '')) continue;
      seen.add(nr);
      out.push({
        id: `omgevingsloket-permits:${nr}`, kind: 'permit', source: 'omgevingsloket-permits', title: permitTitle(p.handeling_omschrijving), detail: typeof p.huidige_toestand === 'string' ? p.huidige_toestand : undefined,
        lon: at[0], lat: at[1], t, severity: 0, basis: 'observed', expires: now + 6 * 3600e3,
        url: typeof p.project_link === 'string' && p.project_link.startsWith('https://') ? p.project_link : undefined, props: { dossier: nr, ingediend: String(p.datum_indiening) },
      });
      if (out.length >= MAX) break;
    }
    ctx.setEvents(out);
  },
});

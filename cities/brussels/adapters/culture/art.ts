import { defineAdapter, plain } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';

/**
 * Works of art and fountains along the Region's roads, from Brussels Mobility's open map service (the layer
 * bm_public_space:artistic_heritage, no key): what it is called, who made it, in which year, and where it stands.
 * A register that changes a few times a year, so it is read once a day.
 * Kept: the names in both languages, the maker, the year, the street. Left out: what a work is valued at, who maintains
 * it and the notes of the service, which are its keeper's business.
 */
const URL_ = 'https://data.mobility.brussels/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&srsName=EPSG:4326&typeNames=bm_public_space:artistic_heritage';
/** French and Dutch side by side where they differ, French first, as the street signs do. The register marks a Dutch name it made itself with a star. */
const both = (fr: unknown, nl: unknown) => { const a = plain(fr, 80), b = plain(nl, 80).replace(/^\*\s*/, ''); return !b || a.toLowerCase() === b.toLowerCase() ? a : !a ? b : `${a} - ${b}`; };

export function works(features: any[], now: number): Entity[] {
  const out: Entity[] = [];
  for (const f of features) {
    const p = f.properties ?? {}, [lon, lat] = f.geometry?.coordinates ?? [], label = both(p.fr_name, p.du_name), year = Number(String(p.build_year ?? '').slice(0, 4));
    if (p.gid == null || !label || typeof lat !== 'number' || !inBounds(lat, lon)) continue;
    out.push({
      id: `brussels-public-art:${p.gid}`, kind: 'art', source: 'brussels-public-art', label, lat, lon, t: now, basis: 'observed',
      props: { artist: plain(p.artist, 80) || undefined, year: year > 1000 && year < 2100 ? year : undefined, type: p.type === 'FON' ? 'Fontein' : p.type === 'MON' ? 'Kunstwerk of monument' : undefined, place: both(p.fr_ad_1, p.du_ad_1) || undefined },
    });
  }
  return out;
}

export default defineAdapter({
  id: 'brussels-public-art',
  intervalMs: 24 * 3600e3,
  async poll(ctx) {
    const j = await ctx.json<{ features?: any[] }>(URL_, { timeoutMs: 40e3 }); if (!j.features) throw new Error('no features in the answer');
    const out = works(j.features, Date.now()); if (!out.length) throw new Error('no work of art inside the bounds');
    ctx.setEntities(out);
  },
});

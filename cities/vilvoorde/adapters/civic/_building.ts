import { userAgent } from '../../../../server/src/core/http.ts';

/**
 * What Flanders' open registers say about the address a building stands at, asked for when its card is opened
 * (the engine's /api/building). It follows woningprofiel.be: the place is turned into the nearest official address
 * (Geopunt), and that address is looked up where each fact is kept:
 *   the parcel and its size            GRB, Digitaal Vlaanderen
 *   the dwellings in the building      Gebouwenregister, Basisregisters Vlaanderen
 *   what the land is zoned for         gewestplan, Departement Omgeving (MercatorNet)
 *   heritage protection                Onroerend Erfgoed (MercatorNet)
 *   its photograph and description     Inventaris and Beeldbank Onroerend Erfgoed, for a building of the inventory
 *   how likely it is to flood          informatieplicht-kaarten, waterinfo.be (VMM)
 *   nitrogen dioxide in the air        IRCELINE, yearly mean of 2024
 * Nothing about people: no owner, no resident, no applicant. Every lookup may fail by itself; its line is then left out.
 * A building further than FAR metres from any address (a shed, a hall) gets nothing, not its neighbour's facts.
 */
const FAR = 60, MERC = 'https://www.mercator.vlaanderen.be/raadpleegdienstenmercatorpubliek/wfs?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&count=3';
export const FLOOD = ['A: geen overstroming gemodelleerd', 'B: kleine kans onder klimaatverandering', 'C: kleine kans', 'D: middelgrote kans'];
const HERITAGE = ['ps:ps_bes_monument', 'ps:ps_bes_sd_gezicht', 'ps:ps_vast_be'];
const j = (u: string): Promise<any> => fetch(u, { signal: AbortSignal.timeout(12000), headers: { 'user-agent': userAgent(), accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const slugify = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** The address page on woningprofiel.be: "Spiegelstraat 48, 1800 Vilvoorde" and 2280987 to /adres/spiegelstraat-48-vilvoorde-2280987. The number is the key. */
export const adresPad = (full: string, id: number | string) => { const m = /^(.*),\s*\d{4}\s+(.+)$/.exec(full || ''); return `/adres/${[slugify(m ? `${m[1]} ${m[2]}` : String(full || '')), id].filter(Boolean).join('-')}`; };

export interface BuildingFacts { title: string; rows: [string, string][]; links: [string, string][]; source: string; image?: { src: string; alt: string; credit: string }; text?: string }
/** The licences that allow a photograph to be shown here with its credit line, as Vlaanderen Vroeger's beeldbank.js has them: about one image in nine has none. */
const OPEN = /modellicentie-gratis-hergebruik|creativecommons\.org\/licenses\/by(-sa)?\/4\.0|publicdomain\/(zero|mark)/, BANK = 'https://beeldbank.onroerenderfgoed.be/images/';
/**
 * The inventory's own photograph and short description of a designated building: its record names the heritage object it
 * designates, with that object's first photograph, and the Beeldbank says under which licence and with which credit line.
 */
export async function inventory(url: string): Promise<Pick<BuildingFacts, 'image' | 'text'>> {
  if (!/^https:\/\/inventaris\.onroerenderfgoed\.be\/aanduidingsobjecten\/\d+$/.test(url)) return {};
  const o = ((await j(url))?.relaties ?? []).find((r: any) => r?.verwant?.id === 4), id = /\/afbeeldingen\/(\d+)$/.exec(o?.primaire_foto ?? '')?.[1];
  const text = typeof o?.korte_beschrijving === 'string' && o.korte_beschrijving ? o.korte_beschrijving : undefined;
  const pic = id ? await j(BANK + id) : null;
  if (!pic || !(pic.licenses ?? []).some((l: any) => OPEN.test(l?.uri ?? '')) || typeof pic.naamsvermelding !== 'string') return { text };
  return { text, image: { src: `${BANK}${id}/content/medium`, alt: String(o.omschrijving ?? ''), credit: `Foto: ${pic.naamsvermelding}` } };
}
export const BUILDING = {
  /** Where its photographs come from: the engine's /api/img passes nothing else on. */
  images: [BANK],
  async run(lat: number, lon: number): Promise<BuildingFacts | null> {
    const loc = (await j(`https://geo.api.vlaanderen.be/geolocation/v4/Location?latlon=${lat},${lon}&c=1`))?.LocationResult?.[0], at = loc?.Location;
    if (!loc?.ID || !at || typeof loc.FormattedAddress !== 'string') return null;
    if (Math.hypot((at.Lat_WGS84 - lat) * 111200, (at.Lon_WGS84 - lon) * 111200 * Math.cos((lat * Math.PI) / 180)) > FAR) return null;
    const X = at.X_Lambert72, Y = at.Y_Lambert72, P8 = `POINT(${at.X_Lambert2008}%20${at.Y_Lambert2008})`;
    const flood = (kind: string) => j(`https://inspirepub.waterinfo.be/arcgis/rest/services/informatieplicht/overstromingsgevoelige_gebieden_${kind}/MapServer/0/query?geometry=${X},${Y}&geometryType=esriGeometryPoint&inSR=31370&spatialRel=esriSpatialRelIntersects&outFields=gridcode&returnGeometry=false&f=json`)
      .then((d) => (d && Array.isArray(d.features) ? Math.max(0, ...d.features.map((f: any) => +f.attributes?.gridcode || 0)) : null));
    const [adp, units, gwp, rain, river, no2, ...erf] = await Promise.all([
      j(`https://geo.api.vlaanderen.be/GRB/wms?service=WMS&version=1.3.0&request=GetFeatureInfo&layers=GRB_ADP&query_layers=GRB_ADP&crs=EPSG:31370&bbox=${X - 50},${Y - 50},${X + 50},${Y + 50}&width=101&height=101&i=50&j=50&info_format=application/json`),
      j(`https://api.basisregisters.vlaanderen.be/v2/gebouweenheden?adresobjectid=${encodeURIComponent(loc.ID)}`),
      j(`${MERC}&typeNames=lu:lu_gwp_gv&propertyName=svnaam,categorie&CQL_FILTER=INTERSECTS(geometrie,${P8})`),
      flood('pluviaal'), flood('fluviaal'),
      j(`https://geo.irceline.be/rioifdm/wms?service=WMS&version=1.3.0&request=GetFeatureInfo&layers=no2_anmean_2024_atmostreet&query_layers=no2_anmean_2024_atmostreet&styles=&crs=EPSG:4326&bbox=${lat - 0.001},${lon - 0.001},${lat + 0.001},${lon + 0.001}&width=101&height=101&i=50&j=50&info_format=application/json`),
      // heritage is asked at the place itself, not at the address: a church has no house number and would get its neighbour's answer
      ...HERITAGE.map((l) => j(`${MERC}&typeNames=${l}&propertyName=naam,type_naam,geld_start,url&CQL_FILTER=INTERSECTS(geom,SRID=4326;POINT(${lon}%20${lat}))`)),
    ]);
    const rows: [string, string][] = [['Adres', loc.FormattedAddress]], links: [string, string][] = []; let more: Pick<BuildingFacts, 'image' | 'text'> = {};
    const parcel = adp?.features?.[0]?.properties; if (parcel?.CAPAKEY) rows.push(['Perceel', `${parcel.CAPAKEY}${parcel.OPPERVL > 0 ? ` · ${Math.round(parcel.OPPERVL).toLocaleString('nl-BE')} m²` : ''}`]);
    const n = units?.gebouweenheden?.length; if (n) rows.push(['Wooneenheden op dit adres', String(n)]);
    const zone = gwp?.features?.[0]?.properties?.svnaam; if (typeof zone === 'string' && zone) rows.push(['Bestemming (gewestplan)', zone]);
    for (const f of erf.flatMap((e: any) => e?.features ?? []).slice(0, 2)) { const p = f.properties ?? {}; if (!p.naam) continue; rows.push(['Erfgoed', `${p.type_naam ?? 'aanduiding'}: ${p.naam}${/^\d{4}/.test(p.geld_start ?? '') ? ` (sinds ${String(p.geld_start).slice(0, 4)})` : ''}`]); if (typeof p.url === 'string' && p.url.startsWith('https://')) { links.push(['Fiche in de inventaris van Onroerend Erfgoed', p.url]); if (!more.image && !more.text) more = await inventory(p.url); } }
    if (rain != null) rows.push(['Overstroming door regen', FLOOD[rain] ?? String(rain)]);
    if (river != null) rows.push(['Overstroming vanuit waterloop', FLOOD[river] ?? String(river)]);
    const air = no2?.features?.[0]?.properties?.GRAY_INDEX; if (typeof air === 'number' && air > 0 && air < 200) rows.push(['Lucht: NO₂', `${Math.round(air)} µg/m³ (jaargemiddelde 2024)`]);
    links.unshift(['Volledig woningprofiel op woningprofiel.be', 'https://woningprofiel.be' + adresPad(loc.FormattedAddress, loc.ID)]);
    return { ...more, title: 'Woningprofiel', rows, links, source: 'Opgezocht op het dichtstbijzijnde adres. Bronnen: Digitaal Vlaanderen, Departement Omgeving, Onroerend Erfgoed, VMM (waterinfo.be) en IRCELINE.' };
  },
};

/**
 * The place this build shows. Everything that names it lives in cities/<id>/; the engine reads it here.
 * CITY=<id> picks the folder (boston when unset). The browser bundle and the tests get the file inlined by
 * Vite (`__CITY__`); the server reads it from disk.
 */
export interface Pose { x: number; z: number; dist: number; az: number; tilt: number }
export type RunwayPair = [a: string, alat: number, alon: number, b: string, blat: number, blon: number];
export interface City {
  /** format of this file; the engine refuses one it does not know */
  v: 1;
  /** folder name: lowercase letters, digits and hyphens */
  id: string;
  /** "Boston" */
  name: string;
  /** "Living Boston" */
  title: string;
  /** the wider area in words, "Greater Boston" */
  region: string;
  description: string;
  /** IANA time zone the city keeps */
  tz: string;
  /** language tag for dates, numbers and the page, "nl-BE". Left out, en-US. */
  locale?: string;
  /**
   * The languages the site is offered in, by code ("nl", "fr", "en"); the first is the one a visitor gets whose own is not
   * among them. Each has its locale and, where it is not the engine's English, its word list (as text.words; it also
   * carries the city's own texts and its feeds' labels into that language). A visitor's language is the one in the
   * address (?lang=fr), else the one they chose before, else their browser's. Left out, the site has one language:
   * `locale` and `text.words`.
   */
  languages?: Record<string, { locale: string; words?: Record<string, string> }>;
  /** 'metric' shows °C, km/h and metres. Left out, °F, mph and feet. */
  units?: 'metric' | 'imperial';
  /** origin of the local metric frame: x east and z south of here, in metres */
  center: { lat: number; lon: number };
  /** what is baked and what feeds are clipped to */
  bounds: { south: number; west: number; north: number; east: number };
  /** where ships are followed: [south, west, north, east]. Left out, the bounds are used. */
  sea?: [number, number, number, number];
  /** where aircraft are asked for: a point and a radius in nautical miles. Left out, the centre and 40. */
  air?: { lat: number; lon: number; nm: number };
  /** the main airport, for runway use and for telling an arrival from an overflight */
  airport?: {
    icao: string; iata: string; name: string; lat: number; lon: number;
    /** height drawn for aircraft on the ground here, metres */
    groundM?: number;
    /** GPS height minus sea-level height here (geoid undulation), metres */
    geoidM?: number;
    /** threshold coordinates of each runway's two ends (OurAirports publishes them) */
    runways?: RunwayPair[];
  };
  /**
   * Transit agencies that publish GTFS-realtime vehicle positions. Each becomes a feed named transit-<id>, with no code:
   * the engine reads `vehicles` every 15 seconds and `gtfs` (the agency's static GTFS zip) once a day for route names.
   * Each needs a source record of that name in the city's registry.
   */
  transit?: { id: string; name: string; vehicles: string; gtfs?: string }[];
  /**
   * How leaves and grass follow the year. "north" is a northern temperate city, tuned on Boston, and is what a city gets
   * when this is left out. "south" is the same calendar six months on. "evergreen" has no seasons: trees stay in leaf and
   * grass stays green.
   */
  seasons?: 'north' | 'south' | 'evergreen';
  /**
   * Lists of places the city brings itself, each shown as a layer of its own with no code (server/src/adapters/feeds.ts):
   * `url` is a GeoJSON file of points (`format` "geojson"), at an address or in the city's own folder as
   * "feeds/<name>.geojson", or a web page that lists its places for search engines ("jsonld"). `name` is the layer's
   * name, `credit` whose list it is and under which terms, shown with the sources.
   * `icon` is one of the map's glyphs ("dot" when left out), `color` its colour, `hours` how often it is read (24).
   * `on` false leaves the layer switched off until the visitor asks for it.
   */
  feeds?: { id: string; name: string; url: string; format: 'geojson' | 'jsonld'; credit: string; icon?: string; color?: string; hours?: number; on?: boolean }[];
  view: { open: Pose; openPhone?: Pose };
  /** saved views offered under Places */
  places?: [string, Partial<Pose>][];
  labels?: {
    /** names drawn on water and other open ground: [name, x, z, most kilometres of camera distance it shows at] */
    water?: [string, number, number, number][];
    /** squares worth a label, as a regular expression on the name */
    squares?: string;
  };
  text?: {
    /** what the picture shown with a shared link (static/media/social.jpg, 1200 by 630) is of */
    picture?: string;
    searchHint?: string;
    /** where building shapes come from, inside the core model and outside it */
    buildingCore?: string; buildingRest?: string;
    form?: string;
    /** the Sources paragraph: strings, and [label, address] pairs for links */
    credits?: (string | [string, string])[];
    /** who runs this, and what it is not */
    standing?: string;
    /** the local name of the bike share, and of any layer in the Layers panel by its id */
    bikeshare?: string; layers?: Record<string, string>;
    /** where the city's privacy page is, "/privacy.html" for a file in its static/ folder: linked from About and beside the upload of runs */
    privacy?: string;
    /** the city's landing page per language, "/welcome.html" for a file in its static/ folder: linked from About */
    landing?: Record<string, string>;
    /** short paragraphs for About, on what else this city has to find */
    more?: string[];
    /**
     * The interface in the city's language: the engine's English text → the city's. Looked up whole; a text with
     * numbers in it is also looked up with each number written as #, and the numbers are put back ("# min ago").
     */
    words?: Record<string, string>;
  };
  /** where the code is, for the About panel */
  repo?: string;
  /** who made this city's site: shown as "by <name>" under the title and in About, linked when there is a `url` */
  by?: { name: string; url?: string; /** a site or a body, not a person */ org?: boolean };
  /** a site with the traffic on the roads round the city. With it the feed gets a tab "Traffic information" that holds all there is about the roads,
   *  and ends in a link to this site */
  trafficInfo?: string;
  /** the address this city is published at. The signup form is shown only there (and on localhost), so a copy elsewhere does not carry it. */
  home?: string;
  /**
   * An email signup, shown in About and at the end of a tour. It is a plain form posted to `action` in a new tab, with one
   * field named `email` and, when `tag` is given, a hidden field named `tag`. `label` is the field's label, `note` a line
   * under it, and `credit` a [text, address] link to the service that sends the mail.
   */
  newsletter?: { action: string; label: string; tag?: string; note?: string; credit?: [string, string] };
  /** true leaves a layer out of the Layers panel while there is nothing in it. Left out, an empty layer is listed, greyed. */
  hideEmptyLayers?: boolean;
  /** true lets visitors upload a run (a .gpx or .fit file), shown to everyone as a layer: server/src/runs.ts */
  runs?: boolean;
  /** false takes away the engine's own credit in About: "Built on Living Boston" and "Part of Living World" */
  credit?: boolean;
  /**
   * The page's look, to match a site the city is shown on. Colours as #rrggbb: `ink` the text, `deep` the dark behind the
   * panels, `acc` links and what is on, `fill` the filled buttons (`acc` when left out), `on` the text on them. `serif` and
   * `ui` name the typefaces of the titles and of the rest. `rule` is a stripe across the top of the page, one to five colours
   * in equal bands (a flag's), and `mark` a picture of the city's own static folder ("/mark.svg") put before the title.
   * Each one left out keeps the engine's.
   */
  theme?: Theme;
}
/** A city's look: see City.theme. */
export interface Theme { ink?: string; deep?: string; acc?: string; fill?: string; on?: string; serif?: string; ui?: string; rule?: string[]; mark?: string }
const COLOUR = /^#[0-9a-f]{6}$/i, FONTS = /^[\w ,'"-]{1,200}$/, MARK = /^\/[a-z0-9-]+\.svg$/;
/** Is this a theme, and nothing that could break out of the stylesheet it is written into? */
export function themeOk(t: unknown): t is Theme {
  return !!t && typeof t === 'object' && !Array.isArray(t) && Object.entries(t).every(([k, v]) =>
    ['ink', 'deep', 'acc', 'fill', 'on'].includes(k) ? typeof v === 'string' && COLOUR.test(v)
      : k === 'serif' || k === 'ui' ? typeof v === 'string' && FONTS.test(v)
        : k === 'rule' ? Array.isArray(v) && v.length >= 1 && v.length <= 5 && v.every((x) => typeof x === 'string' && COLOUR.test(x))
          : k === 'mark' && typeof v === 'string' && MARK.test(v));
}
/** The theme as the page's own custom properties, which outrank style.css's (html:root over :root). */
export function themeCss(t: Theme): string {
  const v: string[] = [], pc = (x: number) => +x.toFixed(2);
  for (const k of ['ink', 'deep', 'acc', 'fill', 'on'] as const) if (t[k]) v.push(`--${k}:${t[k]}`);
  if (t.serif) v.push(`--serif:${t.serif}`);
  if (t.ui) v.push(`--ui:${t.ui}`);
  if (t.rule) v.push(`--rule:linear-gradient(90deg,${t.rule.map((c, i, a) => `${c} ${pc((100 * i) / a.length)}% ${pc((100 * (i + 1)) / a.length)}%`).join(',')})`);
  if (t.mark) v.push(`--mark:url("${t.mark}")`, `--mark-on:''`);
  return `html:root{${v.join(';')}}`;
}

/** The engine's own credit, which every city shows in About unless its file says `"credit": false`. */
export const ENGINE = { title: 'Living Boston', repo: 'https://github.com/RealMithrandir/living-boston', world: ['Living World', 'https://world.pja.fyi'] as [string, string] };

declare const __CITY__: City | undefined;
// held in a name so the bundler does not take the paths below for assets to ship
const HERE = import.meta.url;

function read(): City {
  if (typeof __CITY__ !== 'undefined') return __CITY__;
  const p = (globalThis as any).process, fs = p?.getBuiltinModule?.('node:fs'), url = p?.getBuiltinModule?.('node:url');
  if (!fs || !url) throw new Error('The city file could not be read: this needs Node 20.19 or newer, or a Vite build.');
  const id = cityId(), f = url.fileURLToPath(new URL(`../cities/${id}/city.json`, HERE));
  if (!fs.existsSync(f)) throw new Error(`No city "${id}": ${f} is missing. Set CITY to a folder under cities/.`);
  return check(JSON.parse(fs.readFileSync(f, 'utf8')), id);
}

/** The folder under cities/ in use. */
export function cityId(): string {
  if (typeof __CITY__ !== 'undefined') return __CITY__.id;
  const p = (globalThis as any).process; let id = p?.env?.CITY;
  // the .env file is read later than this module, so look there for this one name
  if (!id) try { const fs = p?.getBuiltinModule?.('node:fs'), url = p?.getBuiltinModule?.('node:url'); id = /^\s*CITY\s*=\s*['"]?([a-z0-9-]+)/m.exec(fs.readFileSync(url.fileURLToPath(new URL('../.env', HERE)), 'utf8'))?.[1]; } catch { /* no .env */ }
  id ||= 'boston';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) throw new Error(`CITY must be lowercase letters, digits and hyphens, not "${id}"`);
  return id;
}

/** Say plainly what is wrong with a city file. */
export function check(c: any, id: string): City {
  const bad = (m: string): never => { throw new Error(`cities/${id}/city.json: ${m}`); };
  if (!c || typeof c !== 'object') bad('must hold one JSON object');
  if (c.v !== 1) bad(`"v" is ${JSON.stringify(c.v)}; this engine reads version 1`);
  if (c.id !== id) bad(`"id" is ${JSON.stringify(c.id)} but the folder is "${id}"`);
  for (const k of ['name', 'title', 'region', 'description', 'tz']) if (typeof c[k] !== 'string' || !c[k]) bad(`"${k}" is required`);
  const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && v >= lo && v <= hi;
  if (!num(c.center?.lat, -90, 90) || !num(c.center?.lon, -180, 180)) bad('"center" needs lat and lon');
  const b = c.bounds ?? {};
  if (!num(b.south, -90, 90) || !num(b.north, -90, 90) || !num(b.west, -180, 180) || !num(b.east, -180, 180) || b.south >= b.north || b.west >= b.east) bad('"bounds" needs south < north and west < east');
  if (c.center.lat < b.south || c.center.lat > b.north || c.center.lon < b.west || c.center.lon > b.east) bad('"center" must lie inside "bounds"');
  try { new Intl.DateTimeFormat('en', { timeZone: c.tz }); } catch { bad(`"tz" is not a time zone name: ${c.tz}`); }
  if (c.locale !== undefined) try { new Intl.DateTimeFormat(c.locale); } catch { bad(`"locale" is not a language tag: ${c.locale}`); }
  if (c.units !== undefined && c.units !== 'metric' && c.units !== 'imperial') bad('"units" is "metric" or "imperial"');
  if (c.languages !== undefined) {
    const l = c.languages && typeof c.languages === 'object' ? Object.entries(c.languages) : []; if (!l.length) bad('"languages" needs at least one language');
    for (const [code, v] of l as [string, any][]) { if (!/^[a-z]{2,3}$/.test(code)) bad(`"languages": "${code}" is not a language code`); try { new Intl.DateTimeFormat(v?.locale); } catch { bad(`"languages.${code}.locale" is not a language tag: ${v?.locale}`); } if (typeof v?.locale !== 'string') bad(`"languages.${code}" needs a "locale"`); }
  }
  if (!c.view?.open || !['x', 'z', 'dist', 'az', 'tilt'].every((k) => typeof c.view.open[k] === 'number')) bad('"view.open" needs x, z, dist, az and tilt');
  const web = (v: unknown) => { try { return typeof v === 'string' && new URL(v).protocol === 'https:'; } catch { return false; } };
  if (c.by !== undefined && (typeof c.by?.name !== 'string' || !c.by.name || (c.by.url !== undefined && !web(c.by.url)))) bad('"by" needs a name, and its "url" must be an https address');
  if (c.home !== undefined && !web(c.home)) bad('"home" must be an https address');
  if (c.repo !== undefined && !web(c.repo)) bad('"repo" must be an https address');
  const n = c.newsletter;
  if (n !== undefined && (!web(n?.action) || typeof n.label !== 'string' || !n.label || (n.tag !== undefined && !/^[a-z0-9-]+$/.test(n.tag)) || (n.credit !== undefined && !(Array.isArray(n.credit) && typeof n.credit[0] === 'string' && web(n.credit[1]))))) bad('"newsletter" needs an https "action" and a "label"; "tag" is lowercase letters, digits and hyphens; "credit" is [text, https address]');
  if (c.credit !== undefined && typeof c.credit !== 'boolean') bad('"credit" is true or false');
  if (c.runs !== undefined && typeof c.runs !== 'boolean') bad('"runs" is true or false');
  if (c.hideEmptyLayers !== undefined && typeof c.hideEmptyLayers !== 'boolean') bad('"hideEmptyLayers" is true or false');
  // written into the page's own stylesheet, so nothing but colours, typeface names and a picture of the city's own get through
  if (c.theme !== undefined && !themeOk(c.theme)) bad('"theme" holds ink, deep, acc, fill and on (each a #rrggbb colour), serif and ui (typeface names), rule (one to five colours) and mark (a picture of the city\'s own, "/mark.svg")');
  if (c.seasons !== undefined && !['north', 'south', 'evergreen'].includes(c.seasons)) bad('"seasons" is "north", "south" or "evergreen"');
  return c as City;
}

export const CITY: City = read();

/** A visitor's language among those a city offers: the first of what was asked for that is offered, by its code or the part before a hyphen ("fr-BE" is "fr"); else the city's first. */
export function pickLanguage(offered: string[], asked: (string | null | undefined)[]): string {
  for (const a of asked) { if (!a) continue; const c = a.toLowerCase(), hit = offered.find((o) => o === c) ?? offered.find((o) => o === c.split('-')[0]); if (hit) return hit; }
  return offered[0];
}
/** The language, locale and words of a city when no visitor is asking: on the server, and in the page before it runs. */
export const defaultLanguage = (c: City = CITY) => (c.languages ? Object.keys(c.languages)[0] : (c.locale ?? 'en').split('-')[0]);
export const defaultLocale = (c: City = CITY) => (c.languages ? Object.values(c.languages)[0].locale : (c.locale ?? 'en-US'));
export const defaultWords = (c: City = CITY) => (c.languages ? Object.values(c.languages)[0].words : c.text?.words);

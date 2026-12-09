import { defineAdapter, distM, plain, ts, MPS_PER_KNOT, type AdapterContext } from '../../../../server/src/core/adapter.ts';
import { CITY } from '../../../../shared/city.ts';
import type { CityEvent } from '../../../../shared/model.ts';
import { modelNow, WORDS, type Wx } from '../../../../server/src/adapters/env/weather.ts';

/**
 * The weather as KMI measures it, and KMI's warnings, for a Belgian city.
 *
 * Weather: the latest readings of KMI's automatic stations (every 10 minutes) and synop stations (every hour), from its
 * open-data WFS, laid over the model the engine reads. Each value comes from the nearest station within 25 km that
 * reports it; the model keeps what no station measures (cloud layers, visibility, snow depth, day or night). The rain
 * gauge also holds the model's rain to what fell. Readings are raw: KMI validates them later.
 *
 * Warnings: KMI's yellow, orange and red warnings for its region around the city, in the CAP messages it files with
 * MeteoAlarm. KMI's own open-data service does not carry them.
 */
const KMI = 'https://opendata.meteo.be/service', DAY = 24 * 3600e3, MAX_KM = 25;
const wfs = (layer: string, fields?: string, filter?: string) =>
  `${KMI}/${layer.split(':')[0]}/wfs?service=WFS&version=2.0.0&request=GetFeature&typenames=${layer}&outputFormat=application/json`
  + (fields ? '&propertyName=' + fields : '') + (filter ? '&CQL_FILTER=' + encodeURIComponent(filter) : '');
const since = (ms: number) => `timestamp>='${new Date(Date.now() - ms).toISOString().slice(0, 19)}Z'`;
const AWS = 'code,timestamp,the_geom,temp_dry_shelter_avg,humidity_rel_shelter_avg,wind_speed_10m,wind_direction,wind_gusts_speed,precip_quantity';
const SYNOP = 'code,timestamp,the_geom,temp,humidity_relative,wind_speed,wind_speed_unit,wind_direction,wind_peak_speed,pressure,cloudiness';

const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const r = (v: number | undefined, d = 1) => (v === undefined ? undefined : Math.round(v * 10 ** d) / 10 ** d);
/** "SINT-KATELIJNE-WAVER" → "Sint-Katelijne-Waver" */
const title = (s: string) => s.toLowerCase().replace(/(^|[\s/(-])\p{L}/gu, (c) => c.toUpperCase());

export interface Report {
  name: string; km: number; t: number;
  tempC?: number; humidity?: number; wind?: { mps: number; dir?: number; gust?: number }; pressureHpa?: number; cloud?: number; precip10?: number;
}

/** One station's report from either layer. */
export function report(f: any, layer: 'aws' | 'synop', names: Record<string, string>): Report | undefined {
  const p = f?.properties, [lon, lat] = f?.geometry?.coordinates ?? [], t = ts(p?.timestamp);
  if (!p || !t || typeof lat !== 'number' || typeof lon !== 'number') return undefined;
  const synop = layer === 'synop', knots = p.wind_speed_unit === 3 || p.wind_speed_unit === 4, speed = (v: unknown) => (n(v) === undefined ? undefined : knots ? (v as number) * MPS_PER_KNOT : (v as number));
  // Only 10 m wind: Uccle's automatic station measures at 30 m, which blows harder than the street.
  const mps = synop ? speed(p.wind_speed) : n(p.wind_speed_10m), oktas = n(p.cloudiness);
  return {
    name: names[p.code] ?? String(p.code), km: distM(CITY.center.lat, CITY.center.lon, lat, lon) / 1000, t,
    tempC: n(synop ? p.temp : p.temp_dry_shelter_avg), humidity: n(synop ? p.humidity_relative : p.humidity_rel_shelter_avg),
    wind: mps === undefined ? undefined : { mps, dir: n(p.wind_direction), gust: synop ? speed(p.wind_peak_speed) : n(p.wind_gusts_speed) },
    pressureHpa: synop ? n(p.pressure) : undefined, // the automatic stations give it at their own height, not at sea level
    cloud: oktas === undefined ? undefined : Math.min(oktas, 8) / 8, // 9 is a hidden sky, as in fog
    precip10: synop ? undefined : n(p.precip_quantity), // mm in the last 10 minutes
  };
}

/** The newest reading of the nearest station that has one. Two stations on one spot (to the km) count as one. */
export function nearest(list: Report[], k: keyof Report): Report | undefined {
  return list.filter((x) => x[k] !== undefined && x.km <= MAX_KM).sort((a, b) => Math.round(a.km) - Math.round(b.km) || b.t - a.t)[0];
}

/** The model's sky held to what the rain gauge caught: no rain or snow where it caught none, rain or snow where it did. */
export function held(wx: Wx, mm10: number, tempC = 5, cloud = 1): Wx {
  const wet = wx === 'rain' || wx === 'snow' || wx === 'sleet';
  if (mm10 > 0) return wet || wx === 'thunder' ? wx : tempC <= 0 ? 'snow' : 'rain';
  return wet ? (cloud >= 0.6 ? 'cloudy' : 'clear') : wx;
}

/** The stations' readings over the model's, or the model alone when no station is near. */
export function merge(model: { value: Record<string, any>; t: number } | undefined, list: Report[]) {
  const m = model?.value ?? {}, T = nearest(list, 'tempC'), H = nearest(list, 'humidity'), W = nearest(list, 'wind'), P = nearest(list, 'pressureHpa'), C = nearest(list, 'cloud'), R = nearest(list, 'precip10');
  const used = [T, H, W, P, C, R].filter((x): x is Report => !!x);
  if (!used.length) return model && { value: m, t: model.t, basis: 'estimated' as const };
  const tempC: number | undefined = T?.tempC ?? m.tempC, rh: number | undefined = H?.humidity ?? m.humidity, cloud: number | undefined = C?.cloud ?? m.cloud;
  const windMps: number | undefined = W?.wind!.mps ?? m.windMps, kmh = (windMps ?? 0) * 3.6;
  const base: Wx = m.wx ?? ((cloud ?? 0) >= 0.6 ? 'cloudy' : 'clear'), wx = R ? held(base, R.precip10!, tempC, cloud) : base, rate = R && R.precip10! * 6;
  const feelsC = T ? (T.tempC! <= 10 && kmh > 4.8 ? 13.12 + 0.6215 * T.tempC! - 11.37 * kmh ** 0.16 + 0.3965 * T.tempC! * kmh ** 0.16 : T.tempC! < 26.7 ? T.tempC : m.feelsC) : m.feelsC;
  const g = tempC !== undefined && rh ? Math.log(rh / 100) + (17.625 * tempC) / (243.04 + tempC) : undefined; // Magnus
  const value = {
    ...m, tempC: r(tempC), feelsC: r(feelsC), dewC: T || H ? r(g === undefined ? undefined : (243.04 * g) / (17.625 - g)) : m.dewC, humidity: r(rh, 0),
    windMps: r(windMps), windDir: W ? r(W.wind!.dir, 0) : m.windDir, gustMps: W ? r(W.wind!.gust) : m.gustMps, pressureHpa: r(P?.pressureHpa ?? m.pressureHpa), cloud: r(cloud, 2),
    precipMmH: rate === undefined ? m.precipMmH : r(rate, 2), rainMmH: rate === undefined ? m.rainMmH : wx === 'snow' ? 0 : r(rate, 2),
    snowMmH: rate === undefined ? m.snowMmH : rate > 0 && (wx === 'snow' || wx === 'sleet') ? m.snowMmH : 0,
    wx, text: WORDS[wx],
    sources: [...new Set(used.map((s) => `KMI ${s.name} (${Math.round(s.km)} km)`)), ...(model ? ['Open-Meteo (model) for the rest'] : [])],
  };
  return { value: Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== null)), t: T?.t ?? Math.max(...used.map((s) => s.t)), basis: 'observed' as const };
}

async function stationNames(ctx: AdapterContext): Promise<Record<string, string>> {
  let names = ctx.cacheGet<Record<string, string>>('names');
  if (!names) {
    names = {};
    for (const layer of ['aws:aws_station', 'synop:synop_station'])
      for (const f of (await ctx.json(wfs(layer, 'code,name'), { timeoutMs: 40e3 })).features ?? []) if (f.properties?.name) names[f.properties.code] = title(f.properties.name);
    ctx.cacheSet('names', names, DAY);
  }
  return names;
}

const weather = defineAdapter({
  id: 'weather-now',
  intervalMs: 10 * 60e3,
  staleAfterMs: 60 * 60e3,
  async poll(ctx) {
    const [model, aws, synop] = await Promise.allSettled([
      modelNow(ctx), ctx.json(wfs('aws:aws_10min', AWS, since(40 * 60e3)), { timeoutMs: 40e3 }), ctx.json(wfs('synop:synop_data', SYNOP, since(2 * 3600e3)), { timeoutMs: 40e3 }),
    ]);
    const names = await stationNames(ctx).catch((e) => { ctx.log('station names unavailable: ' + e.message); return {}; });
    const feats = (s: PromiseSettledResult<any>, layer: 'aws' | 'synop') => (s.status === 'fulfilled' ? s.value?.features ?? [] : []).map((f: any) => report(f, layer, names)).filter((x: Report | undefined): x is Report => !!x);
    for (const s of [model, aws, synop]) if (s.status === 'rejected') ctx.log(String(s.reason?.message ?? s.reason));
    const out = merge(model.status === 'fulfilled' ? model.value : undefined, [...feats(aws, 'aws'), ...feats(synop, 'synop')]);
    if (!out) throw new Error('no weather from KMI or the model');
    ctx.env('weather', out.value, out.t, out.basis);
  },
});

/** KMI's warning region the city lies in, as MeteoAlarm codes it. Brabant takes in Brussels and both Brabants. */
const REGION = 'BE004'; // ponytail: right for Brussels and Vilvoorde; a city in another province needs its own code, from city.json once there is one
const MA = 'https://feeds.meteoalarm.org/api/v1/warnings/feeds-belgium';
/** awareness level → name, colour, severity */
const LEVEL: Record<number, [string, string, 1 | 2 | 3]> = { 2: ['geel', '#f2c200', 1], 3: ['oranje', '#f07d00', 2], 4: ['rood', '#d7191c', 3] };

/** The warnings in force or still to come for a region: the newest message of each chain, yellow or above, one per hazard. */
export function active(warnings: any[], region: string, now: number): CityEvent[] {
  const alerts = warnings.map((w) => w?.alert).filter((a) => a?.status === 'Actual');
  // An update names the message it replaces ("sender,identifier,sent", space-separated); only the newest stands.
  const replaced = new Set(alerts.flatMap((a) => String(a.references ?? '').split(/\s+/).map((x) => x.split(',')[1])));
  const byType = new Map<number, CityEvent>();
  for (const a of alerts) {
    if (replaced.has(a.identifier) || a.msgType === 'Cancel') continue;
    const info: any[] = a.info ?? [], nl = info.find((i) => i.language === 'nl-BE') ?? info[0];
    const area = nl?.area?.find((x: any) => x.geocode?.some((g: any) => g.value === region)); if (!area) continue;
    const param = (k: string) => parseInt(String(nl.parameter?.find((p: any) => p.valueName === k)?.value ?? ''));
    const lv = LEVEL[param('awareness_level')], type = param('awareness_type'), end = ts(nl.expires), sent = ts(a.sent) ?? now;
    if (!lv || !end || end <= now || (byType.get(type)?.t ?? -1) >= sent) continue;
    const other = (l: string) => info.find((i) => String(i.language).startsWith(l))?.event as string | undefined;
    byType.set(type, {
      id: `kmi-warnings:${region}:${type}`, kind: 'weather-alert', source: 'kmi-warnings', title: plain(nl.event, 120), detail: plain(nl.description, 500) || undefined,
      place: area.areaDesc, t: sent, start: ts(nl.onset) ?? ts(nl.effective), end, severity: lv[2], basis: 'estimated', url: nl.web, expires: end,
      props: { color: lv[1], level: lv[0], titles: { fr: other('fr'), en: other('en') } },
    });
  }
  return [...byType.values()];
}

const warnings = defineAdapter({
  id: 'kmi-warnings',
  intervalMs: 5 * 60e3,
  staleAfterMs: 30 * 60e3,
  async poll(ctx) {
    const d = await ctx.json<{ warnings?: any[] }>(MA, { timeoutMs: 30e3 });
    if (!Array.isArray(d?.warnings)) throw new Error('no warnings list');
    ctx.setEvents(active(d.warnings, REGION, Date.now()));
  },
});

export default [weather, warnings];

# Brussels Live Feeds Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use godmode:task-runner to implement this plan task-by-task.

**Goal:** Add five keyless live feeds to Brussels (Villo docks, air quality, roadworks, bike counters, Fix My Street), record
the dead tunnel-traffic feed, and leave two keyed feeds (events, flights) ready to write once their keys exist.

**Architecture:** Each feed is one adapter file under `cities/brussels/adapters/<domain>/`, discovered from the file system,
plus one record in `cities/brussels/registry/sources.json`. Each adapter keeps its logic in one exported pure function that a
test can call without the network; `poll` only fetches and hands over. No engine, renderer or shared code changes.

**Tech Stack:** TypeScript run by tsx, vitest, the adapter contract in `server/src/core/adapter.ts`, types in `shared/model.ts`.

Design: [2026-12-09-brussels-live-feeds-design.md](2026-12-09-brussels-live-feeds-design.md). Branch: `brussels-live-feeds` (off `main`).

---

## Read this first

- **Rules for adapters:** `docs/ADAPTERS.md`. The ones that bite: never invent data, `t` is the provider's time, ids are
  `${sourceId}:${nativeId}`, no personal details, clip to `inBounds`, keep payloads to hundreds of items.
- **Commands** (Git Bash; all from the repository root):
  - one test file: `CITY=brussels npx vitest run cities/brussels/tests/feeds.test.ts`
  - all Brussels tests: `CITY=brussels npm test`
  - types: `npm run typecheck`
  - run one adapter against the real feed: `CITY=brussels npm run probe -- '^villo$'` (add `--full` for more samples)
- **Languages.** Brussels's default language is Dutch. Adapters write Dutch; `cities/brussels/city.json` holds the French
  and English for each Dutch string under `languages.fr.words` and `languages.en.words` (see `"Waterpeil"` there). A place
  with a French and a Dutch name is written `French - Dutch`, as `both()` in `adapters/transit/_mivb.ts` does.
- **Registry records.** Type `SourceRecord` in `shared/model.ts`. Append to the array in
  `cities/brussels/registry/sources.json` (one-space indent, as the file has). `tested.result` must be what your own probe
  run printed: where a record below says `<from the probe>`, run the probe and write what it showed (HTTP status, size,
  how many items, how old). Do not copy numbers from this plan.
- **Licences were not read for this plan.** Every record says so in `license`, as the De Lijn record does.
- **All tests go in one new file**, `cities/brussels/tests/feeds.test.ts`, started in Task 1 and added to after.

What was measured on 2026-12-09, so you know what to expect: every endpoint below answered HTTP 200 without a key.

---

### Task 1: Villo docks

**Files:**
- Create: `cities/brussels/adapters/transit/villo.ts`
- Create: `cities/brussels/tests/feeds.test.ts`
- Modify: `cities/brussels/registry/sources.json` (append a record)

The feed is GBFS 2.3. `station_information.json` gives `{station_id, name, lat, lon, capacity}`; names are upper case and
some start with a number ("002 - ELOY"). `station_status.json` gives `num_bikes_available`, `num_docks_available`,
`is_installed`, `is_renting`, `is_returning`, `last_reported` (epoch seconds) and
`vehicle_types_available: [{vehicle_type_id: "mechanical" | "electrical", count}]`.

**Step 1: Write the failing test**

`cities/brussels/tests/feeds.test.ts`:

```ts
import { expect, it } from 'vitest';

it('turns Villo stations into docks with their bikes', async () => {
  const { docks } = await import('../adapters/transit/villo.ts');
  const info = [{ station_id: '2', name: '002 - ELOY', lat: 50.836151, lon: 4.326019, capacity: 25 }, { station_id: '9', name: 'FAR AWAY', lat: 48.85, lon: 2.35, capacity: 10 }, { station_id: '3', name: 'GONE', lat: 50.84, lon: 4.35, capacity: 10 }];
  const status = [
    { station_id: '2', num_bikes_available: 11, num_docks_available: 14, is_installed: true, is_renting: true, is_returning: false, last_reported: 1796702559, vehicle_types_available: [{ vehicle_type_id: 'mechanical', count: 5 }, { vehicle_type_id: 'electrical', count: 6 }] },
    { station_id: '9', num_bikes_available: 1, num_docks_available: 1, is_installed: true, is_renting: true, is_returning: true, last_reported: 1796702559 },
    { station_id: '3', num_bikes_available: 0, num_docks_available: 0, is_installed: false, is_renting: false, is_returning: false, last_reported: 1796702559 },
  ];
  const out = docks(info, status, 1796772652000);
  expect(out.length).toBe(1);                                              // outside the bounds and not installed are left out
  expect(out[0]).toMatchObject({ id: 'villo:2', kind: 'bikeshare', label: 'Eloy', t: 1796702559000, basis: 'observed', props: { bikes: 11, ebikes: 6, docks: 14, capacity: 25, status: 'Alleen ophalen' } });
});
```

**Step 2: Run it to see it fail**

Run: `CITY=brussels npx vitest run cities/brussels/tests/feeds.test.ts`
Expected: FAIL, cannot find `../adapters/transit/villo.ts`.

**Step 3: Write the adapter**

`cities/brussels/adapters/transit/villo.ts`:

```ts
import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';
import { title } from './_mivb.ts';

const BASE = 'https://api.cyclocity.fr/contracts/bruxelles/gbfs/v2';
let info: any[] | undefined, infoAt = 0;

/** Villo's stations with what stands in them now. `feed` is the feed's own time, used where a station gives none. */
export function docks(info: any[], status: any[], feed: number): Entity[] {
  const by = new Map<string, any>(status.map((x) => [x.station_id, x])), out: Entity[] = [];
  for (const s of info) {
    const x = by.get(s.station_id); if (!x || !x.is_installed || !inBounds(s.lat, s.lon)) continue;
    const ebikes = (x.vehicle_types_available ?? []).find((v: any) => v.vehicle_type_id === 'electrical')?.count ?? 0;
    out.push({
      id: 'villo:' + s.station_id, kind: 'bikeshare', source: 'villo', label: title(String(s.name).replace(/^\d+\s*-\s*/, '')), lat: s.lat, lon: s.lon,
      t: x.last_reported > 1e9 ? x.last_reported * 1000 : feed, basis: 'observed', expires: Date.now() + 15 * 60e3,
      props: { bikes: x.num_bikes_available, ebikes, docks: x.num_docks_available, capacity: s.capacity, status: !x.is_renting && !x.is_returning ? 'Buiten dienst' : !x.is_renting ? 'Alleen terugbrengen' : !x.is_returning ? 'Alleen ophalen' : undefined, url: 'https://www.villo.be/' },
    });
  }
  return out;
}

/** Villo, Brussels's shared bicycles (JCDecaux, GBFS, no key). The status says it changes within seconds; a minute is polite. */
export default defineAdapter({
  id: 'villo',
  intervalMs: 60e3,
  async poll(ctx) {
    if (!info || Date.now() - infoAt > 6 * 3600e3) { info = (await ctx.json<any>(`${BASE}/station_information.json`)).data.stations; infoAt = Date.now(); }
    const s = await ctx.json<any>(`${BASE}/station_status.json`), out = docks(info!, s.data.stations, s.last_updated * 1000);
    if (!out.length) throw new Error('no Villo stations in feed');
    ctx.setEntities(out);
  },
});
```

**Step 4: Run the test, the types and the real feed**

Run: `CITY=brussels npx vitest run cities/brussels/tests/feeds.test.ts` Expected: 1 passed.
Run: `npm run typecheck` Expected: no output, exit 0.
Run: `CITY=brussels npm run probe -- '^villo$'` Expected: a line for `villo` with some hundreds of `bikeshare` and sample
stations with plausible names. If names look wrong (for example "Leopold Ii"), that is `title()`; leave it and note it in
`limitations`.

**Step 5: Add the registry record and the words**

Append to `cities/brussels/registry/sources.json`:

```json
 {
  "id": "villo",
  "name": "Villo shared bicycles",
  "provider": "JCDecaux (Villo)",
  "category": "transit",
  "docs": "https://www.villo.be/",
  "endpoint": "https://api.cyclocity.fr/contracts/bruxelles/gbfs/gbfs.json",
  "dataType": "GBFS 2.3 (JSON): station_information and station_status",
  "coverage": "Brussels-Capital Region",
  "auth": "none",
  "pricing": "free",
  "rateLimit": "none published; station_status gives a ttl of 5 s; polled every 60 s",
  "updateFrequency": "seconds",
  "observedLatency": "<from the probe>",
  "license": "Not read for this record: read it before going public",
  "class": "live",
  "status": "integrated",
  "tested": { "at": "<today>", "result": "<from the probe>" },
  "limitations": "Station names are the operator's upper-case French or Dutch, put in title case.",
  "adapter": "cities/brussels/adapters/transit/villo.ts"
 }
```

In `cities/brussels/city.json`, add to `languages.fr.words` and to `languages.en.words` (before the closing brace of each
`words`, minding the comma on the line before):

| Dutch | fr | en |
|---|---|---|
| `Buiten dienst` | `Hors service` | `Out of service` |
| `Alleen terugbrengen` | `Retour uniquement` | `Returns only` |
| `Alleen ophalen` | `Retrait uniquement` | `Rentals only` |

Run: `CITY=brussels npm test` Expected: all pass (the registry and language tests read these files).

**Step 6: Commit**

```bash
git add cities/brussels/adapters/transit/villo.ts cities/brussels/tests/feeds.test.ts cities/brussels/registry/sources.json cities/brussels/city.json
git commit -m "Brussels: Villo's stations and the bikes standing in them"
```

---

### Task 2: Air quality (irCEL-CELINE)

**Files:**
- Create: `cities/brussels/adapters/env/air.ts`
- Modify: `cities/brussels/tests/feeds.test.ts`, `cities/brussels/registry/sources.json`, `cities/brussels/city.json`

One request returns every series near the centre with its last value, about 1 MB:
`https://geo.irceline.be/sos/api/v1/timeseries?expanded=true&near={"center":{"type":"Point","coordinates":[4.3525,50.8467]},"radius":15}`
(the `near` value URL-encoded). The radius is not applied strictly (stations 25 km away came back), so clip with `inBounds`.
A series looks like:

```json
{ "id": "6522", "uom": "µg/m³",
  "station": { "properties": { "id": 1109, "label": "41B001 - Arts-Loi" }, "geometry": { "coordinates": [4.3687, 50.8457, "NaN"] } },
  "lastValue": { "timestamp": 1796770800000, "value": 21.5 },
  "parameters": { "phenomenon": { "id": "8", "label": "Nitrogen dioxide" } } }
```

Phenomenon ids wanted: `8` NO₂, `5` PM10, `6001` PM2.5, `7` ozone. Many series are dead (last value years ago), and one
station can have two series of one phenomenon: keep the newest, and only values from the last three hours.

**Step 1: Write the failing test** (append to `feeds.test.ts`)

```ts
it('gives an air station its newest readings and drops the stale ones', async () => {
  const { stations } = await import('../adapters/env/air.ts');
  const now = 1796772000000, H = 3600e3;
  const s = (id: number, label: string, lon: number, lat: number, ph: string, value: number, age: number) => ({ uom: 'µg/m³', station: { properties: { id, label }, geometry: { coordinates: [lon, lat, 'NaN'] } }, lastValue: { timestamp: now - age, value }, parameters: { phenomenon: { id: ph } } });
  const out = stations([
    s(1109, '41B001 - Arts-Loi', 4.3687, 50.8457, '8', 21.52, H), s(1109, '41B001 - Arts-Loi', 4.3687, 50.8457, '8', 99, 2 * H),   // two series: the newer wins
    s(1109, '41B001 - Arts-Loi', 4.3687, 50.8457, '5', 14, 2 * H), s(1109, '41B001 - Arts-Loi', 4.3687, 50.8457, '7', 40, 5 * H),   // ozone is too old
    s(1109, '41B001 - Arts-Loi', 4.3687, 50.8457, '10', 0.3, H),                                                                     // carbon monoxide is not asked for
    s(1738, '42BO01 - Bonheiden', 4.5165, 51.0271, '8', 9, H), s(2000, '41X000 - Stil', 4.35, 50.85, '8', 9, 30 * 24 * H),          // out of bounds; dead
  ], now);
  expect(out.length).toBe(1);
  expect(out[0]).toMatchObject({ id: 'irceline:1109', kind: 'sensor', label: 'Luchtmeetpunt Arts-Loi', t: now - H, basis: 'observed' });
  expect(out[0].props.readings).toEqual([{ name: 'Stikstofdioxide', value: 21.5, unit: 'µg/m³' }, { name: 'Fijnstof PM10', value: 14, unit: 'µg/m³' }]);
});
```

**Step 2:** Run: `CITY=brussels npx vitest run cities/brussels/tests/feeds.test.ts` Expected: FAIL, cannot find `../adapters/env/air.ts`.

**Step 3: Write the adapter**

`cities/brussels/adapters/env/air.ts`:

```ts
import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { CITY } from '../../../../shared/city.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';
import { readings } from '../../../../server/src/adapters/env/_readings.ts';

const near = encodeURIComponent(JSON.stringify({ center: { type: 'Point', coordinates: [CITY.center.lon, CITY.center.lat] }, radius: 15 }));
const URL_ = `https://geo.irceline.be/sos/api/v1/timeseries?expanded=true&near=${near}`, FRESH = 3 * 3600e3;
/** irCEL's phenomenon ids, in the order shown. */
const WANT: [id: string, name: string][] = [['8', 'Stikstofdioxide'], ['5', 'Fijnstof PM10'], ['6001', 'Fijnstof PM2.5'], ['7', 'Ozon']];

/** One sensor for each station in bounds that has a wanted reading from the last three hours; of two series, the newer. */
export function stations(series: any[], now: number): Entity[] {
  const by = new Map<number, { label: string; lat: number; lon: number; v: Map<string, { t: number; value: number; unit: string }> }>();
  for (const s of series) {
    const ph = String(s.parameters?.phenomenon?.id), last = s.lastValue, p = s.station?.properties, [lon, lat] = s.station?.geometry?.coordinates ?? [];
    if (!WANT.some(([id]) => id === ph) || !p || typeof last?.value !== 'number' || now - last.timestamp > FRESH || typeof lat !== 'number' || !inBounds(lat, lon)) continue;
    const st = by.get(p.id) ?? { label: String(p.label).replace(/^\S+\s+-\s+/, ''), lat, lon, v: new Map() }; by.set(p.id, st);
    if ((st.v.get(ph)?.t ?? 0) < last.timestamp) st.v.set(ph, { t: last.timestamp, value: last.value, unit: s.uom });
  }
  return [...by].map(([id, st]): Entity => ({
    id: 'irceline:' + id, kind: 'sensor', source: 'irceline', label: 'Luchtmeetpunt ' + st.label, lat: st.lat, lon: st.lon,
    t: Math.max(...[...st.v.values()].map((x) => x.t)), basis: 'observed', expires: now + FRESH,
    props: { readings: readings(WANT.filter(([ph]) => st.v.has(ph)).map(([ph, name]) => [name, st.v.get(ph)!.value, st.v.get(ph)!.unit])), url: 'https://www.irceline.be/' },
  }));
}

/** The air at the official measuring stations (irCEL-CELINE's open timeseries service, no key). Values are hourly. */
export default defineAdapter({
  id: 'irceline',
  intervalMs: 30 * 60e3,
  staleAfterMs: 3 * 3600e3,
  async poll(ctx) {
    const out = stations(await ctx.json<any[]>(URL_, { timeoutMs: 40e3 }), Date.now());
    if (!out.length) throw new Error('no fresh air readings in bounds');
    ctx.setEntities(out);
  },
});
```

If `staleAfterMs` is not a field of `Adapter` in `server/src/core/adapter.ts`, check how
`cities/vilvoorde/adapters/roads/gipod.ts` sets it and do the same.

**Step 4:** Run the test (2 passed), `npm run typecheck`, then `CITY=brussels npm run probe -- '^irceline$' 60 --full`.
Expected: some tens of `sensor`, each with one to four readings in µg/m³ and an age under three hours.

**Step 5: Registry and words**

```json
 {
  "id": "irceline",
  "name": "Air quality at the official stations",
  "provider": "irCEL-CELINE (Belgian Interregional Environment Agency)",
  "category": "environment",
  "docs": "https://www.irceline.be/en/documentation/open-data",
  "endpoint": "https://geo.irceline.be/sos/api/v1/timeseries?expanded=true&near=...",
  "dataType": "JSON, 52°North timeseries API: every series near a point, with its last value",
  "coverage": "Belgium; asked for 15 km around the centre and cut to the bounds",
  "auth": "none",
  "pricing": "free",
  "rateLimit": "none published; one request of about 1 MB every 30 minutes",
  "updateFrequency": "hourly",
  "observedLatency": "<from the probe>",
  "license": "Not read for this record: read it before going public",
  "class": "near-real-time",
  "status": "integrated",
  "tested": { "at": "<today>", "result": "<from the probe>" },
  "limitations": "Hourly values that have not been validated yet. Only nitrogen dioxide, PM10, PM2.5 and ozone are shown, and only when newer than three hours; many series in the service are long dead. The radius asked for is not applied strictly by the service.",
  "adapter": "cities/brussels/adapters/env/air.ts"
 }
```

Words for `fr` and `en` in `city.json`:

| Dutch | fr | en |
|---|---|---|
| `Stikstofdioxide` | `Dioxyde d'azote` | `Nitrogen dioxide` |
| `Fijnstof PM10` | `Particules PM10` | `Particulates PM10` |
| `Fijnstof PM2.5` | `Particules PM2.5` | `Particulates PM2.5` |
| `Ozon` | `Ozone` | `Ozone` |

A label such as "Luchtmeetpunt Arts-Loi" carries a name and is not translated; say so in the pull request.

Run: `CITY=brussels npm test` Expected: all pass.

**Step 6: Commit**

```bash
git add cities/brussels/adapters/env/air.ts cities/brussels/tests/feeds.test.ts cities/brussels/registry/sources.json cities/brussels/city.json
git commit -m "Brussels: the air at the official measuring stations"
```

---

### Task 3: Roadworks and closures

**Files:**
- Create: `cities/brussels/adapters/roads/works.ts`
- Modify: `cities/brussels/tests/feeds.test.ts`, `cities/brussels/registry/sources.json`

Source: Brussels Mobility's open map service, layer `bm_traffic:events` (208 features, 13 kB on the day measured):
`https://data.mobility.brussels/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&srsName=EPSG:4326&typeNames=bm_traffic:events`

A feature: `geometry.coordinates: [lon, lat]`, and `properties`: `fid`, `location_fr`, `location_nl`, `consequences_nl`
("Versmalde rijstroken | Voetpad versperd"), `importance` ("0" to "3", a string), `start_time`, `end_time`, `last_update`
(ISO, UTC), `is_active` (boolean).

**Do not use `bm_osiris:chantiers_actu`.** It carries the name, telephone and e-mail of each site's contact, and records
that ended in 2018.

**Step 1: Write the failing test** (append)

```ts
it('shows the roadworks that are on, and a closed street as a closure', async () => {
  const { works } = await import('../adapters/roads/works.ts');
  const now = Date.parse('2026-12-09T00:00:00Z');
  const f = (fid: number, p: object) => ({ geometry: { coordinates: [4.3362, 50.8546] }, properties: { fid, location_fr: 'Chaussée de Gand', location_nl: 'Steenweg op Gent', consequences_nl: 'Versmalde rijstroken | Voetpad versperd | Fietspad versperd', importance: '1', start_time: '2026-12-07T00:00:00Z', end_time: '2026-12-11T23:59:00Z', last_update: '2026-12-07T00:00:00Z', is_active: true, ...p } });
  const out = works([f(1, {}), f(2, { consequences_nl: 'Beide rijrichtingen afgesloten', importance: '3' }), f(3, { is_active: false }), f(4, { end_time: '2026-12-01T00:00:00Z' })], now);
  expect(out.map((e) => e.id)).toEqual(['brussels-works:2', 'brussels-works:1']);          // the closure first; inactive and ended are left out
  expect(out[0]).toMatchObject({ kind: 'road-closure', severity: 1, title: 'Beide rijrichtingen afgesloten', place: 'Chaussée de Gand - Steenweg op Gent', basis: 'scheduled' });
  expect(out[1]).toMatchObject({ kind: 'construction', severity: 0, title: 'Versmalde rijstroken, Voetpad versperd, …', start: Date.parse('2026-12-07T00:00:00Z') });
});
```

**Step 2:** Run the test file. Expected: FAIL, cannot find `../adapters/roads/works.ts`.

**Step 3: Write the adapter**

`cities/brussels/adapters/roads/works.ts`:

```ts
import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type CityEvent } from '../../../../shared/model.ts';

const URL_ = 'https://data.mobility.brussels/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&srsName=EPSG:4326&typeNames=bm_traffic:events', MAX = 300;

/** What is on now: a street shut in one or both directions is a closure and comes first. Titles are the service's own Dutch. */
export function works(features: any[], now: number): CityEvent[] {
  const out: CityEvent[] = [];
  for (const f of features) {
    const p = f.properties ?? {}, [lon, lat] = f.geometry?.coordinates ?? [], start = Date.parse(p.start_time), end = Date.parse(p.end_time);
    if (!p.is_active || p.fid == null || typeof lat !== 'number' || !inBounds(lat, lon) || !Number.isFinite(start) || !Number.isFinite(end) || end < now) continue;
    const l = String(p.consequences_nl ?? '').split('|').map((s) => s.trim()).filter(Boolean), closed = /afgesloten/i.test(p.consequences_nl ?? '') || p.importance === '3';
    const fr = String(p.location_fr ?? '').trim(), nl = String(p.location_nl ?? '').trim();
    out.push({
      id: `brussels-works:${p.fid}`, kind: closed ? 'road-closure' : 'construction', source: 'brussels-works', title: l.length ? l.slice(0, 2).join(', ') + (l.length > 2 ? ', …' : '') : 'Wegenwerken',
      lat, lon, place: !nl || fr === nl ? fr : !fr ? nl : `${fr} - ${nl}`, t: Date.parse(p.last_update) || start, start, end, severity: closed ? 1 : 0, basis: 'scheduled', expires: now + 2 * 3600e3, props: {},
    });
  }
  return out.sort((a, b) => b.severity - a.severity || (a.start ?? 0) - (b.start ?? 0)).slice(0, MAX);
}

/** Roadworks on Brussels's streets, from Brussels Mobility's open map service (no key). */
export default defineAdapter({
  id: 'brussels-works',
  intervalMs: 15 * 60e3,
  async poll(ctx) {
    const j = await ctx.json<{ features?: any[] }>(URL_, { timeoutMs: 40e3 });
    if (!j.features) throw new Error('no features in the answer');
    ctx.setEvents(works(j.features, Date.now()));
  },
});
```

**Step 4:** Test (3 passed), `npm run typecheck`, `CITY=brussels npm run probe -- '^brussels-works$' 60`.
Expected: around 150 events, `construction` and `road-closure`.

**Step 5: Registry record**

```json
 {
  "id": "brussels-works",
  "name": "Roadworks and closed streets",
  "provider": "Brussels Mobility",
  "category": "roads",
  "docs": "https://data.mobility.brussels/",
  "endpoint": "https://data.mobility.brussels/geoserver/ows (WFS, layer bm_traffic:events)",
  "dataType": "GeoJSON from a WFS: points with what the works mean for traffic, from when until when",
  "coverage": "Brussels-Capital Region",
  "auth": "none",
  "pricing": "free",
  "rateLimit": "none published; polled every 15 minutes",
  "updateFrequency": "minutes (the layer is rewritten about every minute)",
  "observedLatency": "<from the probe>",
  "license": "Not read for this record: read it before going public",
  "class": "scheduled",
  "status": "integrated",
  "tested": { "at": "<today>", "result": "<from the probe>" },
  "limitations": "Only roadworks are in the layer; no accidents or jams were seen in it. What the works mean is shown in the service's Dutch only, though it gives French too. The layer of worksites (bm_osiris:chantiers_actu) is not used: it names each site's contact person and holds sites that ended years ago.",
  "adapter": "cities/brussels/adapters/roads/works.ts"
 }
```

**Step 6: Commit**

```bash
git add cities/brussels/adapters/roads/works.ts cities/brussels/tests/feeds.test.ts cities/brussels/registry/sources.json
git commit -m "Brussels: roadworks and closed streets from Brussels Mobility"
```

---

### Task 4: Bike counters, and the tunnel counts that are dead

**Files:**
- Create: `cities/brussels/adapters/roads/bike-counters.ts`
- Modify: `cities/brussels/tests/feeds.test.ts`, `cities/brussels/registry/sources.json`, `cities/brussels/city.json`

Two requests to `https://data.mobility.brussels/bike/api/counts/`:
- `?request=devices`: GeoJSON, 18 counters; `properties.device_name` ("CAT17"), `active`, `road_nl`
  ("Veeweidekaai 11 - 1070 Anderlecht"), `road_fr`; `geometry.coordinates: [lon, lat]`.
- `?request=live`: `{ data: { CAT17: { hour_cnt, day_cnt, year_cnt, cnt_time: "2026/12/09 00:24:02" } } }`, the time in
  Brussels's own clock.

**Step 1: Write the failing test** (append)

```ts
it('puts the count of the hour and the day on a bike counter', async () => {
  const { counters } = await import('../adapters/roads/bike-counters.ts');
  const dev = (name: string, active: boolean) => ({ geometry: { coordinates: [4.302, 50.8206] }, properties: { device_name: name, active, road_nl: 'Veeweidekaai 11 - 1070 Anderlecht', road_fr: 'Quai de Veeweyde 11 - 1070 Anderlecht' } });
  const now = Date.parse('2026-12-09T08:30:00+01:00');
  const out = counters([dev('CAT17', true), dev('OFF1', false), dev('OLD1', true), dev('NONE', true)], { CAT17: { hour_cnt: 14, day_cnt: 120, year_cnt: 652230, cnt_time: '2026/12/09 08:24:02' }, OFF1: { hour_cnt: 1, day_cnt: 1, year_cnt: 1, cnt_time: '2026/12/09 08:24:02' }, OLD1: { hour_cnt: 1, day_cnt: 1, year_cnt: 1, cnt_time: '2026/12/08 08:24:02' } }, now);
  expect(out.length).toBe(1);                                              // switched off, a day old and without a count are left out
  expect(out[0]).toMatchObject({ id: 'bike-counters:CAT17', kind: 'sensor', label: 'Fietsteller Quai de Veeweyde - Veeweidekaai', t: Date.parse('2026-12-09T08:24:02+01:00') });
  expect(out[0].props.readings).toEqual([{ name: 'Fietsers dit uur', value: 14, unit: '' }, { name: 'Fietsers vandaag', value: 120, unit: '' }]);
});
```

**Step 2:** Run the test file. Expected: FAIL, cannot find `../adapters/roads/bike-counters.ts`.

**Step 3: Write the adapter**

`cities/brussels/adapters/roads/bike-counters.ts`:

```ts
import { defineAdapter, localTime } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';

const BASE = 'https://data.mobility.brussels/bike/api/counts/?request=', FRESH = 3600e3;
let devices: any[] | undefined, devicesAt = 0;
/** "Veeweidekaai 11 - 1070 Anderlecht" to the street alone. */
const street = (s: unknown) => String(s ?? '').split(' - ')[0].replace(/\s+\d+\w?$/, '').trim();

/** The counters that are on and counted within the hour. A counter gives whole numbers, so they are not rounded. */
export function counters(devices: any[], live: Record<string, any>, now: number): Entity[] {
  const out: Entity[] = [];
  for (const d of devices) {
    const p = d.properties ?? {}, [lon, lat] = d.geometry?.coordinates ?? [], c = live[p.device_name], t = c && localTime(String(c.cnt_time).replace(/\//g, '-').replace(' ', 'T'));
    if (!p.active || !c || !t || now - t > FRESH || typeof lat !== 'number' || !inBounds(lat, lon)) continue;
    const fr = street(p.road_fr), nl = street(p.road_nl);
    out.push({
      id: 'bike-counters:' + p.device_name, kind: 'sensor', source: 'bike-counters', label: 'Fietsteller ' + (!nl || fr === nl ? fr : !fr ? nl : `${fr} - ${nl}`), lat, lon, t, basis: 'observed', expires: now + FRESH,
      props: { readings: [{ name: 'Fietsers dit uur', value: c.hour_cnt, unit: '' }, { name: 'Fietsers vandaag', value: c.day_cnt, unit: '' }] },
    });
  }
  return out;
}

/** Brussels Mobility's bicycle counters in the road (no key). */
export default defineAdapter({
  id: 'bike-counters',
  intervalMs: 5 * 60e3,
  async poll(ctx) {
    if (!devices || Date.now() - devicesAt > 6 * 3600e3) { devices = (await ctx.json<any>(BASE + 'devices')).features; devicesAt = Date.now(); }
    const out = counters(devices!, (await ctx.json<any>(BASE + 'live')).data ?? {}, Date.now());
    if (!out.length) throw new Error('no bike counter counted within the hour');
    ctx.setEntities(out);
  },
});
```

`localTime` is in `server/src/core/adapter.ts` (line 84): read it before relying on it. It must take
`"2026-12-09T08:24:02"` as the city's own clock and return epoch milliseconds. If it wants another form, change the two
`replace` calls to give it that form; the test above tells you when it is right.

**Step 4:** Test (4 passed), `npm run typecheck`, `CITY=brussels npm run probe -- '^bike-counters$' --full`.
Expected: up to 18 `sensor`, ages of a few minutes. If ages show as about an hour off, the time zone is wrong: fix the
parsing, not the threshold.

**Step 5: Registry, twice, and words**

```json
 {
  "id": "bike-counters",
  "name": "Bicycle counters",
  "provider": "Brussels Mobility",
  "category": "roads",
  "docs": "https://data.mobility.brussels/bike/api/counts/",
  "endpoint": "https://data.mobility.brussels/bike/api/counts/?request=live",
  "dataType": "JSON: the count of this hour, this day and this year for each counter; the places come from ?request=devices",
  "coverage": "Brussels-Capital Region, 18 counters",
  "auth": "none",
  "pricing": "free",
  "rateLimit": "none published; polled every 5 minutes",
  "updateFrequency": "minutes",
  "observedLatency": "<from the probe>",
  "license": "Not read for this record: read it before going public",
  "class": "live",
  "status": "integrated",
  "tested": { "at": "<today>", "result": "<from the probe>" },
  "limitations": "A counter that has not counted within the hour is not shown.",
  "adapter": "cities/brussels/adapters/roads/bike-counters.ts"
 },
 {
  "id": "brussels-traffic-counts",
  "name": "Traffic counts in the tunnels",
  "provider": "Brussels Mobility",
  "category": "roads",
  "docs": "https://data.mobility.brussels/traffic/api/counts/",
  "endpoint": "https://data.mobility.brussels/traffic/api/counts/?request=live",
  "dataType": "JSON: vehicles, speed and occupancy for each of 90 detectors, by the minute",
  "coverage": "the road tunnels of the Brussels-Capital Region",
  "auth": "none",
  "pricing": "free",
  "rateLimit": "none published",
  "updateFrequency": "meant to be each minute",
  "observedLatency": null,
  "license": "Not read",
  "class": "live",
  "status": "unavailable",
  "tested": { "at": "2026-12-09", "result": "HTTP 200, 3 kB, 90 detectors, but nothing current: the newest minute was 2026-10-19 01:11 and the rest dated from 2025 or were empty." },
  "limitations": "The service answers but its readings stopped. Look again later; an adapter would be a copy of the bike counters'."
 }
```

Run the tunnel request yourself first (`curl -s --compressed 'https://data.mobility.brussels/traffic/api/counts/?request=live'`
and look at the `end_time` values). If they are current again, do not write `unavailable`: stop and say so, because a
sixth adapter is then worth writing.

Words for `fr` and `en`:

| Dutch | fr | en |
|---|---|---|
| `Fietsers dit uur` | `Cyclistes cette heure` | `Cyclists this hour` |
| `Fietsers vandaag` | `Cyclistes aujourd'hui` | `Cyclists today` |

Run: `CITY=brussels npm test` Expected: all pass.

**Step 6: Commit**

```bash
git add cities/brussels/adapters/roads/bike-counters.ts cities/brussels/tests/feeds.test.ts cities/brussels/registry/sources.json cities/brussels/city.json
git commit -m "Brussels: the bicycle counters, and a note that the tunnel counts have stopped"
```

---

### Task 5: Fix My Street

**Files:**
- Modify: `cities/brussels/adapters/civic/_building.ts` (add `wgs84` after `lambert72`, which ends at line 32)
- Create: `cities/brussels/adapters/civic/fixmystreet.ts`
- Modify: `cities/brussels/tests/feeds.test.ts`, `cities/brussels/registry/sources.json`, `cities/brussels/city.json`

`https://fixmystreet.brussels/api/incidents?page=0&size=100` returns the 100 newest reports (about a day and a half,
235 kB) under `_embedded.response`. Fields used, and no others:

- `id`, `creationDate` ("2026-12-08T23:45:15.186636", Brussels's own clock, no zone), `status` (`CREATED`, `PROCESSING`, `CLOSED`)
- `location.coordinates.x`, `.y`: **Belgian Lambert 72 metres, not degrees**
- `location.address.streetNameFr`, `.streetNameNl` (never `streetNumber`)
- `category.nameNl`, `category.nameEn`: "Public furniture / Bollard / damaged", three levels joined by " / "
- `privateLocation`, `visibility`

Privacy, which the test below pins down: only the six kinds of report about public things are kept (by the first level
of `category.nameEn`); a report on a private place or not visible to all is dropped; no house number, no free text, no
photographs, no reporter, no department contact. Abandoned vehicles are dropped: they are somebody's property.

**Step 1: Write the failing tests** (append)

```ts
it('turns Lambert 72 back into degrees', async () => {
  const { wgs84 } = await import('../adapters/civic/_building.ts');
  const [lat, lon] = wgs84(153933.5, 179764.06);                            // the address of the building test, the other way
  expect(lat).toBeCloseTo(50.92817082, 5); expect(lon).toBeCloseTo(4.42470348, 5);
});

it('shows a report about a public thing and nothing about a person', async () => {
  const { reports } = await import('../adapters/civic/fixmystreet.ts');
  const now = Date.parse('2026-12-09T00:30:00+01:00');
  const r = (id: number, p: object = {}) => ({ id, creationDate: '2026-12-08T23:45:15.186636', status: 'PROCESSING', privateLocation: false, visibility: 'ALL', location: { coordinates: { x: 153452.37, y: 164836.59 }, address: { streetNumber: '184', streetNameFr: 'Chaussée de La Hulpe', streetNameNl: 'Terhulpsesteenweg' } }, category: { nameNl: 'Stadsmeubilair / Paaltje / beschadigd', nameEn: 'Public furniture / Bollard / damaged' }, responsibleDepartment: { contact: { emailAddress: 'x@example.org' } }, ...p });
  const out = reports([r(1), r(2, { privateLocation: true }), r(3, { visibility: 'OWNER' }), r(4, { category: { nameNl: 'Achtergelaten voertuig / Auto', nameEn: 'Abandoned vehicle / Car' } }), r(5, { creationDate: '2026-12-07T09:00:00' }), r(6, { status: 'CLOSED', category: { nameNl: 'Openbare netheid / Sluikstort', nameEn: 'Public cleanliness / Illegal dumping' } })], now);
  expect(out.map((e) => e.id)).toEqual(['fixmystreet:1', 'fixmystreet:6']);
  expect(out[0]).toMatchObject({ kind: '311', title: 'Stadsmeubilair: paaltje', detail: 'Gemeld via Fix My Street, in behandeling', place: 'Chaussée de La Hulpe - Terhulpsesteenweg', severity: 0, basis: 'observed', t: Date.parse('2026-12-08T23:45:15+01:00'), props: { topic: 'other', status: 'in behandeling' } });
  expect(out[0].lat).toBeCloseTo(50.794, 2); expect(out[0].lon).toBeCloseTo(4.418, 2);
  expect(out[1]).toMatchObject({ title: 'Openbare netheid: sluikstort', props: { topic: 'litter', status: 'afgehandeld' } });
  expect(JSON.stringify(out)).not.toMatch(/184|example\.org/);              // no house number, no contact
});
```

The two `toBeCloseTo(…, 2)` values are a hand estimate for that Lambert point in Watermael-Boitsfort. If only those two
lines fail after Step 3 while the `wgs84` test passes, replace them with what `wgs84(153452.37, 164836.59)` returns,
after checking on a map that it lies on the Chaussée de La Hulpe.

**Step 2:** Run the test file. Expected: 2 FAIL (`wgs84` is not a function; cannot find `fixmystreet.ts`).

**Step 3a: Add `wgs84`** to `cities/brussels/adapters/civic/_building.ts`, right after `lambert72`:

```ts
/** Lambert 72 back to degrees, by walking the formula above toward the point. ponytail: four steps from the city's centre, each cutting the miss a thousandfold; good for Belgium, write the closed form if this ever leaves it. */
export function wgs84(x: number, y: number): [number, number] {
  let lat = 50.85, lon = 4.35;
  for (let i = 0; i < 4; i++) { const [px, py] = lambert72(lat, lon); lat += (y - py) / 111200; lon += (x - px) / (111320 * Math.cos(lat * Math.PI / 180)); }
  return [lat, lon];
}
```

**Step 3b: Write the adapter**

`cities/brussels/adapters/civic/fixmystreet.ts`:

```ts
import { defineAdapter, localTime } from '../../../../server/src/core/adapter.ts';
import { inBounds, type CityEvent } from '../../../../shared/model.ts';
import { wgs84 } from './_building.ts';

const URL_ = 'https://fixmystreet.brussels/api/incidents?page=0&size=100', KEEP = 26 * 3600e3;
/** The kinds of report that are about a public thing, by the first level of the English category, with the renderer's topic. */
const TOPIC: Record<string, string> = { 'Public furniture': 'other', Nature: 'tree', 'Public lighting': 'light', 'Public cleanliness': 'litter', Signage: 'sign', Road: 'pothole' };
const STATUS: Record<string, string> = { CREATED: 'gemeld', PROCESSING: 'in behandeling', CLOSED: 'afgehandeld' };

/** Reports of the last 26 hours about public things: what kind, which street, how far along. Nothing a person wrote. */
export function reports(list: any[], now: number): CityEvent[] {
  const out: CityEvent[] = [];
  for (const r of list) {
    const topic = TOPIC[String(r.category?.nameEn).split(' / ')[0]], t = localTime(String(r.creationDate).slice(0, 19)), c = r.location?.coordinates;
    if (!topic || r.privateLocation || r.visibility !== 'ALL' || !t || now - t > KEEP || typeof c?.x !== 'number' || typeof c?.y !== 'number') continue;
    const [lat, lon] = wgs84(c.x, c.y); if (!inBounds(lat, lon)) continue;
    const [a, b] = String(r.category.nameNl).split(' / '), status = STATUS[r.status] ?? 'gemeld', ad = r.location.address ?? {}, fr = String(ad.streetNameFr ?? ''), nl = String(ad.streetNameNl ?? '');
    out.push({
      id: `fixmystreet:${r.id}`, kind: '311', source: 'fixmystreet', title: b ? `${a}: ${b.toLowerCase()}` : a, detail: `Gemeld via Fix My Street, ${status}`, lat, lon,
      place: !nl || fr === nl ? fr : !fr ? nl : `${fr} - ${nl}`, t, start: t, severity: 0, basis: 'observed', expires: t + KEEP, props: { topic, status },
    });
  }
  return out;
}

/** What people report on Brussels's streets: a broken bollard, a dead lamp, dumped rubbish (fixmystreet.brussels, no key). */
export default defineAdapter({
  id: 'fixmystreet',
  intervalMs: 10 * 60e3,
  async poll(ctx) {
    const j = await ctx.json<any>(URL_, { timeoutMs: 40e3 }), list = j?._embedded?.response;
    if (!Array.isArray(list)) throw new Error('no reports in the answer');
    ctx.setEvents(reports(list, Date.now()));
  },
});
```

`localTime` again: it must take `"2026-12-08T23:45:15"` as Brussels's clock (see the note in Task 4).

**Step 4:** Test (6 passed), `npm run typecheck`, `CITY=brussels npm run probe -- '^fixmystreet$' 60 --full`.
Expected: 50 to 100 events of kind `311`. Read every sample title: if any names a person, a home or a vehicle, tighten
`TOPIC` and add that case to the test before going on.

**Step 5: Registry and words**

```json
 {
  "id": "fixmystreet",
  "name": "Reports on the street (Fix My Street)",
  "provider": "Brussels-Capital Region (Fix My Street Brussels)",
  "category": "civic",
  "docs": "https://fixmystreet.brussels/",
  "endpoint": "https://fixmystreet.brussels/api/incidents?page=0&size=100",
  "dataType": "JSON (HAL): the newest reports, with category, status, street and a point in Lambert 72",
  "coverage": "Brussels-Capital Region",
  "auth": "none",
  "pricing": "free",
  "rateLimit": "none published; one page of 100 every 10 minutes",
  "updateFrequency": "minutes",
  "observedLatency": "<from the probe>",
  "license": "Not read for this record: read it before going public",
  "class": "live",
  "status": "integrated",
  "tested": { "at": "<today>", "result": "<from the probe>" },
  "limitations": "Only reports about public furniture, greenery, lighting, cleanliness, signs and the road, of the last 26 hours, and at most the newest 100. Taken: kind, status, street and time. Left out: house numbers, descriptions, photographs, who reported it, who handles it, abandoned vehicles, and anything on a private place. Titles are the service's Dutch.",
  "adapter": "cities/brussels/adapters/civic/fixmystreet.ts"
 }
```

Words for `fr` and `en` (the `#`-free whole sentences `translate()` matches exactly):

| Dutch | fr | en |
|---|---|---|
| `Gemeld via Fix My Street, gemeld` | `Signalé via Fix My Street, signalé` | `Reported to Fix My Street, reported` |
| `Gemeld via Fix My Street, in behandeling` | `Signalé via Fix My Street, en traitement` | `Reported to Fix My Street, in progress` |
| `Gemeld via Fix My Street, afgehandeld` | `Signalé via Fix My Street, clôturé` | `Reported to Fix My Street, closed` |
| `gemeld` | `signalé` | `reported` |
| `in behandeling` | `en traitement` | `in progress` |
| `afgehandeld` | `clôturé` | `closed` |

Run: `CITY=brussels npm test` Expected: all pass.

**Step 6: Commit**

```bash
git add cities/brussels/adapters/civic/fixmystreet.ts cities/brussels/adapters/civic/_building.ts cities/brussels/tests/feeds.test.ts cities/brussels/registry/sources.json cities/brussels/city.json
git commit -m "Brussels: what people report on the street, without anything about a person"
```

---

### Task 6: See it in the city

**Files:** none, unless something is wrong.

**Step 1:** Run: `CITY=brussels npm run dev` and open http://localhost:5173.

**Step 2:** Check, in the layers panel (`L`) and on the map:
- Villo stations show with bikes and docks on their card.
- Air stations and bike counters show as sensors with their readings, in Dutch, and in French and English after
  switching language.
- Roadworks and Fix My Street reports appear in the feed and on the map; a closed street reads as a closure.
- Source health (in About, `?`) lists `villo`, `irceline`, `brussels-works`, `bike-counters`, `fixmystreet` as live.

**Step 3:** Run: `CITY=brussels npm test && npm run typecheck` Expected: all pass, no type errors.

**Step 4:** If a layer does not show because the renderer groups it somewhere unexpected, read "Props the renderer
understands" in `docs/ADAPTERS.md` (the `layer` prop) before changing anything else. Commit any fix on its own.

---

### Task 7: The two keyed feeds (blocked until the keys exist)

**Do not start this task without a key in hand.** No endpoint or field of either service was seen for this plan, and
`docs/ADAPTERS.md` forbids writing an adapter against a guessed one.

What the owner does first:
- **Events:** ask for access to the agenda.brussels API (visit.brussels' open data). Key name to use: `AGENDA_BRUSSELS_KEY`.
- **Flights at Zaventem:** ask for access to the Brussels Airport API on its developer portal. Key name: `BRU_AIRPORT_KEY`.

Then, for each, with the key in `.env`:
1. Read the service's documentation and terms. If the terms forbid showing the data publicly, add a registry record with
   `status: "restricted"` and stop.
2. Make one request by hand and save the answer; write the test from that real answer, as in Tasks 1 to 5.
3. Write the adapter with `requires: ['<KEY NAME>']` and the key read by `ctx.secret()`, never placed in a URL that is
   logged. Patterns: `cities/boston/adapters/culture/ticketing.ts` for events at venues, and for flights read
   `server/src/adapters/air/_routes.ts` first, since aircraft already get `from` and `to` there.
4. Probe it, add the registry record with `status: "needs-key"`, an `activation` line saying where the key comes from,
   add the key name to `.env.example`, and commit.

---

## Done means

- `CITY=brussels npm test` and `npm run typecheck` pass.
- Five new adapters probe clean against their real feeds, each with a registry record whose `tested` says what was seen.
- The tunnel counts are recorded as `unavailable` with the evidence.
- Task 7 is either done with real keys or left untouched.

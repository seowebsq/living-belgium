# Brussels: more live feeds (design)

Approved 2026-12-09. Eight new feeds for `cities/brussels/`, one small adapter file each with a record in
`registry/sources.json`. No engine or renderer changes: each uses a kind the renderer already draws.

## Feeds

| Feed | Source | Shown as | Key |
|---|---|---|---|
| Villo docks | JCDecaux GBFS, `api.cyclocity.fr/contracts/bruxelles/gbfs/gbfs.json` | `bikeshare` stations: bikes, free docks | none |
| Air quality | irCEL-CELINE, `geo.irceline.be/sos/api/v1` | `sensor` readings: NO2, PM10, PM2.5, O3; only series with a reading from the last three hours | none |
| Bike counters | Brussels Mobility, `data.mobility.brussels/bike/api/counts/` | `sensor` readings: this hour, today | none |
| Tunnel traffic | Brussels Mobility, `data.mobility.brussels/traffic/api/counts/` | `sensor` readings: vehicles per minute, speed | none |
| Roadworks and traffic events | Brussels Mobility geoserver WFS (`bm_osiris:chantiers_actu`, `bm_traffic:events`) | `construction` and `road-closure` events, as Vilvoorde's GIPOD feed | none |
| Fix My Street | `fixmystreet.brussels/api/incidents` | events by category and street, last 26 hours | none |
| Events | agenda.brussels | scheduled events at venues | to be requested |
| Flights at Zaventem | Brussels Airport API | origin and destination on aircraft already drawn | to be requested |

All six keyless endpoints answered on 2026-12-09. The tunnel traffic feed answered with readings dated 2026-10-19: the
adapter shows nothing when readings are older than an hour, and the feed is dropped if it stays that way.

Left out: Dott scooters (thousands of loose vehicles, against the bounded-payload rule) and traffic cameras (the open
service lists enforcement cameras only, no images).

## Decisions

- **Privacy.** Fix My Street: category, status, street and time only. No description, photos or reporter, and nothing
  flagged `privateLocation`. Roadworks drop the hand-written description, as GIPOD does.
- **Languages.** Feeds that give Dutch, French and English pass all three through, following the MIVB adapter's pattern.
- **Keyed feeds** declare `requires`, stay dormant without the key, and are marked untested in the registry until run live.
- **Failure.** A feed that is down throws; the runner backs off and other feeds are unaffected.
- **Testing.** `npm run probe` against each live endpoint, and one small test for each adapter with real logic (the
  stale-reading cut-off, the Fix My Street filter) in `cities/brussels/tests/brussels.test.ts`.

## Order

Villo, air quality, roadworks, bike counters, Fix My Street, tunnel traffic, then the two keyed feeds. One commit each,
on a branch off `main` (not `brussels-underground`, which has unfinished tunnel work).

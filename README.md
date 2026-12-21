# Living Belgium

**Two Belgian cities as live 3D miniatures, running on their real open data.** Trams, buses, metros, trains and planes move
where they really are. The light follows the real sun, and the weather is today's.

| | |
|---|---|
| **Brussels Live** | **Living Vilvoorde** |
| [live.brusselvroeger.be](https://live.brusselvroeger.be) | [vilvoordecity.vlaanderenvroeger.be](https://vilvoordecity.vlaanderenvroeger.be) |
| ![Brussels from above](cities/brussels/static/media/poster.jpg) | ![Vilvoorde from above](cities/vilvoorde/static/media/poster.jpg) |
| In Dutch, French and English | In Dutch |

Built on **[Living Boston](https://github.com/RealMithrandir/living-boston)** by [Philip Anderson](https://pja.fyi), and part of
[Living World](https://world.pja.fyi), a globe of places other people have built. The engine is his; this repository adds two
cities to it, each in its own folder: [`cities/brussels/`](cities/brussels) and [`cities/vilvoorde/`](cities/vilvoorde).

## Brussels Live

- **Everything that rides.** The MIVB-STIB's metros, trams and buses, De Lijn's buses, the trains of the NMBS-SNCB, the planes
  overhead and the Villo bikes at their stations. Pick one and ride along.
- **The metro under the streets.** Metros and pre-metro trams go under the ground where their tunnels are, and the ground opens
  to show them.
- **Unbury the Senne.** The wave button reveals mapped covered sections of the present-day river, with historical maps
  underneath for comparison, in Dutch, French and English. It does not reconstruct the historic course or measured depth.
  Dashed green lines optionally join nearby, aligned ends (up to 600 m apart); these are straight-line estimates, not
  verified river routes or tunnels. Larger gaps remain open. Rebuild the Brussels overlays to include `senne.json.gz`.
- **Stops with their next departures.** Click one of the MIVB-STIB's 318 metro and tram stops for the waiting times at its
  platforms.
- **Shared scooters and bicycles.** Dott's and Bolt's, counted by block of 300 m, as a layer to switch on.
- **A card for every building.** Its year of construction, name, measured height and heritage record, gathered by
  [Brussel Vroeger](https://brusselvroeger.be) from UrbIS 3D, the inventory of architectural heritage and the cadastre.
- **The city in a year.** One slider from 1800 to today: buildings appear in the year they were built, on the map of the time.
- **The ground in the past.** The Fricx map of 1712, Ferraris of 1777, Vandermaelen of 1854 and air photographs from 1971 on,
  laid under today's buildings.
- **What is going on.** Today's concerts, theatre, films and markets from agenda.brussels, delays and disruptions, the KMI's
  weather and warnings, air quality, fine dust as people measure it at home, bicycle counts, motorway speeds, and the art and
  fountains along the Region's roads.
- **Trees of their own kind.** The 33,811 trees along the regional roads are in Brussels Mobility's register with their
  species, and each turns the colour its kind turns in autumn.
- **Three languages.** Dutch, French and English, chosen from the page.

## Living Vilvoorde

- **Trains and buses.** The NMBS-SNCB's trains through the station, in their tunnel where there is one, and De Lijn's buses on
  their lines.
- **A card for every building.** Address, parcel, zoning and heritage, from Flanders' public registers.
- **Running.** Suggested loops to follow on the map, the conditions for a run right now, and your own runs laid on the city.
- **The ground in the past.** The Fricx map of 1712 and air photographs from 1971 to today.
- **A town that notices.** The same rules engine as Boston's, reading across the weather, the water, the air and the traffic.

Every item says where it comes from, how old it is, and whether it is observed, estimated, scheduled or simulated. The cars in
the streets are simulated, and are labelled so.

## Run it

Needs Node 22.12 or newer, and [uv](https://docs.astral.sh/uv/) for the bake.

```sh
git clone https://github.com/seowebsq/living-belgium && cd living-belgium
npm install
CITY=brussels npm run bake     # or CITY=vilvoorde: buildings, terrain, water, streets and the city's own layers
CITY=brussels npm run build
CITY=brussels npm start        # http://localhost:8787
```

`CITY=brussels npm run dev` gives hot reload on port 5173. Most feeds need no key. A few free ones add the rest, in `.env`:

| Key | For | Where |
|---|---|---|
| `DELIJN_KEY` | De Lijn's buses | [data.delijn.be](https://data.delijn.be), product "De Lijn GTFS Realtime" |
| `DELIJN_STATIC_KEY` | their line numbers and the lines on the map | the same, product "De Lijn GTFS Static" |
| `AGENDA_BRUSSELS_KEY`, `AGENDA_BRUSSELS_SECRET` | the events in Brussels | [api.brussels](https://api.brussels) |

A source without its key stays dormant and says so in the sources panel; the rest runs.

**Deploy it** on a server that already runs Caddy, without Docker: `deploy/plain.sh user@server your.domain` (the top of
[the script](deploy/plain.sh) says what it does). With Docker and Cloudflare: [docs/DEPLOY.md](docs/DEPLOY.md).

## How it is put together

A city is one folder, and the engine around it names no place. In each of the two:

- `city.json`: its name, bounds, texts and languages;
- `bake.json`, `bake.sh` and `bake/`: how its buildings, lines and old maps are prepared;
- `adapters/`: one small file for each live source;
- `registry/sources.json`: every source with its provider, terms and what was tested;
- `rules.ts`: what the city notices across its sources;
- `tests/`.

How the engine works, and how to write an adapter or start a city of your own, is in Living Boston's documents, kept here as
they are: [ARCHITECTURE.md](ARCHITECTURE.md), [docs/ADAPTERS.md](docs/ADAPTERS.md), [docs/NEW_CITY.md](docs/NEW_CITY.md).
`cities/boston/` and `cities/seattle/` are still here as the examples those documents point to.

## Data

The main sources are the MIVB-STIB, De Lijn, the NMBS-SNCB through [iRail](https://irail.be), the KMI-IRM, irCEL-CELINE,
Brussels Mobility, visit.brussels, Dott and Bolt, the Vlaamse Milieumaatschappij, the Vlaams Verkeerscentrum, Digitaal Vlaanderen, the
Departement Omgeving, Paradigm (UrbIS), Sensor.Community, JCDecaux (Villo), OpenStreetMap and Overture. Each city's
`registry/sources.json` gives the terms of every one, and the sources panel on each site shows which are running.

Each source keeps its own licence. Carry the OpenStreetMap attribution with the tiles, and read a feed's terms before you use
it yourself: several were read only as far as this use needs.

## Using it

Drag to pan, right-drag to turn and tilt, scroll to zoom. On touch, pinch and twist. Click anything; double-click a vehicle to
ride along.
`/` search · `L` layers · `P` places · `T` time and playback · `U` underground · `M` ambient · `H` hide interface · `?` about

## Known limits

- The NMBS-SNCB publishes no positions: a train is placed between two stops from its timetable and its delay.
- De Lijn's feed gives no direction, so where a bus is heading is not shown.
- A building's year in Brussels is exact where the heritage inventory or the cadastre gives one, and otherwise an estimate for
  the neighbourhood, shown as a span of years.
- The MIVB-STIB gives two passages for each line at a platform, and bus stops are not on the map.
- Shared scooters and bicycles are Dott's and Bolt's only, and one in use is in no feed.
- Street cars and lit windows are simulated.
- Ships and bird sightings are dormant on both sites: their sources want keys that are not set.

## Credit and licence

Code is [MIT](LICENSE), as Living Boston's is. Thank you to Philip Anderson for building it and for giving it away. The simulated explosion's fireball is
[Fire Pro](https://github.com/dgreenheck/threejs-fire-pro) by Daniel Greenheck, also MIT (`web/vendor/fire-pro`).

Not affiliated with or endorsed by the MIVB-STIB, De Lijn, the NMBS-SNCB, the Brussels-Capital Region, the City of Vilvoorde
or any data provider. Not for navigation or safety decisions.

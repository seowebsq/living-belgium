"""What lies under Brussels, baked as switchable layers beside the tiles.
  overlays.py <G> <OUT>     reads <G>/osm/region.osm.pbf, writes <OUT>/o/meta.json and <OUT>/o/<id>.json.gz
The Senne payload also includes explicitly estimated straight-line gap connections, kept separate from mapped lines.
The engine draws whatever is listed (web/src/live/overlays.ts). Mapped geometry is from OpenStreetMap (© OpenStreetMap
contributors, ODbL), so each layer is as complete as its mappers made it and no more:
  rivers       rivers and streams where they run under the ground: the Zenne under the centre, the Maalbeek, the Woluwe
  walls        what still stands of the city walls
  roadtunnels  road tunnels
  railtunnels  railway tunnels: the North-South junction, Schuman-Josaphat
  metro        the metro and the trams where they run under the ground
  power        high-voltage lines and cables
  pipelines    pipelines for gas and fuel
Names are Dutch, the city's first language; their French and English are in city.json."""
import gzip, hashlib, json, os, sys, time, osmium
from senne import is_senne, estimate_gaps
import numpy as np, shapely
from geo import fwd, X0, N0, X1, N1

G, OUT = sys.argv[1:3]; os.makedirs(f'{OUT}/o', exist_ok=True); AREA = shapely.box(X0, N0, X1, N1)
TUNNEL = ('yes', 'building_passage', 'covered', 'culvert', 'flooded')
ROADS = ('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link')

def kind(t):
    """Which layer a way belongs to, by its tags, or None."""
    tun = t.get('tunnel') in TUNNEL
    if t.get('waterway') in ('river', 'stream', 'canal') and tun: return 'rivers'
    if t.get('historic') in ('citywalls', 'city_wall') or t.get('barrier') == 'city_wall': return 'walls'
    if t.get('highway') in ROADS and tun: return 'roadtunnels'
    if t.get('railway') == 'rail' and tun and t.get('service') not in ('yard', 'spur', 'siding'): return 'railtunnels'
    if t.get('railway') in ('subway', 'tram', 'light_rail') and tun and t.get('service') not in ('yard', 'spur'): return 'metro'
    if t.get('power') in ('line', 'cable'): return 'power'
    if t.get('man_made') == 'pipeline' and t.get('substance') in ('gas', 'fuel', 'hydrocarbons', 'ethylene', 'propylene', 'hydrogen'): return 'pipelines'

found = {}
for o in osmium.FileProcessor(f'{G}/osm/region.osm.pbf').with_locations().with_filter(osmium.filter.KeyFilter('waterway', 'historic', 'barrier', 'highway', 'railway', 'power', 'man_made')):
    k = kind(o.tags) if o.is_way() else None
    if not k: continue
    pts = [(nd.lon, nd.lat) for nd in o.nodes if nd.location.valid()]
    if len(pts) < 2: continue
    a = np.array(pts, 'f8'); g = shapely.linestrings(np.column_stack(fwd(a[:, 0], a[:, 1])))
    if not g.intersects(AREA): continue
    g = g.simplify(1.5)
    if g.length >= 8:
        line = [round(float(v), 1) for v in np.asarray(g.coords).ravel()]
        found.setdefault(k, []).append(line)
        if k == 'rivers' and is_senne(o.tags): found.setdefault('senne', []).append(line)

# id, name, colour: in the order they are listed in the panel
LAYERS = [
    ('senne', 'Senne / Zenne', '#5cc8ff'),
    ('rivers', 'Rivieren en beken onder de grond', '#5cc8ff'), ('walls', 'Resten van de stadsmuren', '#fff0c2'), ('roadtunnels', 'Wegtunnels', '#ff7f6e'),
    ('railtunnels', 'Spoortunnels', '#c9a0ff'), ('metro', 'Metro en tram onder de grond', '#ff9f43'), ('power', 'Hoogspanningslijnen', '#ffe066'), ('pipelines', 'Pijpleidingen voor gas en brandstof', '#9be37a'),
]
out = []
for id, name, color in LAYERS:
    ln = found.get(id)
    if not ln: print('skipped, empty:', id); continue
    data = {'lines': ln, 'points': []}
    if id == 'senne':
        data['estimatedLines'] = estimate_gaps(ln)
        print('senne:', len(data['estimatedLines']), 'estimated gap connections (not mapped river geometry)')
    body = gzip.compress(json.dumps(data, separators=(',', ':')).encode(), 9, mtime=0); open(f'{OUT}/o/{id}.json.gz', 'wb').write(body)
    out.append(dict(id=id, name=name, color=color, note='')); print(id, len(ln), 'lines,', round(sum(shapely.linestrings(np.array(l).reshape(-1, 2)).length for l in ln) / 1000, 1), 'km,', len(body) >> 10, 'kB')
H = hashlib.sha256()
for l in out: H.update(open(f"{OUT}/o/{l['id']}.json.gz", 'rb').read())
json.dump({'v': H.hexdigest()[:10], 'built': time.strftime('%Y-%m-%d'), 'overlays': out}, open(f'{OUT}/o/meta.json', 'w', encoding='utf8'), separators=(',', ':'), ensure_ascii=False)
print('overlays', [l['id'] for l in out], sum(os.path.getsize(f'{OUT}/o/' + f) for f in os.listdir(f'{OUT}/o')) >> 10, 'kB')

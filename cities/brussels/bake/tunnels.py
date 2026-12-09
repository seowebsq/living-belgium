"""Where the metro and the trams run underground, so the map can put those vehicles under the streets.
  tunnels.py <G> <OUT>   reads <G>/osm/region.osm.pbf and writes <OUT>/rail/under.json
Every railway=subway, tram or light_rail way in a tunnel with a point inside the map (and 2 km round it).
The feed that uses it is adapters/transit/mivb.ts. © OpenStreetMap contributors, ODbL.
  { subway: [[lat, lon, lat, lon, ...], ...], tram: [...] } one list per way, in 1e-5 degrees"""
import json, os, sys, osmium
from geo import S, W, N, E

G, OUT = sys.argv[1:3]; M = 0.02; out = {'subway': [], 'tram': []}
for o in osmium.FileProcessor(f'{G}/osm/region.osm.pbf').with_locations().with_filter(osmium.filter.KeyFilter('railway')):
    kind = {'subway': 'subway', 'tram': 'tram', 'light_rail': 'tram'}.get(o.tags.get('railway')) if o.is_way() else None
    if not kind or o.tags.get('tunnel') not in ('yes', 'building_passage', 'covered') or o.tags.get('service') in ('yard', 'spur'): continue
    pts = [(nd.lat, nd.lon) for nd in o.nodes if nd.location.valid()]
    if len(pts) > 1 and any(S - M < la < N + M and W - M < lo < E + M for la, lo in pts): out[kind].append([round(v * 1e5) for p in pts for v in p])
os.makedirs(f'{OUT}/rail', exist_ok=True)
with open(f'{OUT}/rail/under.json', 'w', encoding='utf8') as f: json.dump(out, f, separators=(',', ':'))
print('tunnels:', len(out['subway']), 'metro ways,', len(out['tram']), 'tram ways,', os.path.getsize(f'{OUT}/rail/under.json') >> 10, 'kB')

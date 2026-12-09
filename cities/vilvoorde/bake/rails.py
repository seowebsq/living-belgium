"""The railway around the city as a network, so trains can be placed on the rails between their stops.
  rails.py <G> <OUT>     reads <G>/osm/region.osm.pbf, keeps the result in <G>/osm/rails.json.gz (remove it to read again)
                         and writes <OUT>/rail/graph.json.gz
Every railway=rail way with a point within R metres of the centre, yards and spurs left out. The area is much wider than
the map: a train on the map is on its way between two stations that may both lie outside it (Mechelen, Brussel-Noord,
Leuven). The feed that uses it is adapters/transit/nmbs.ts. © OpenStreetMap contributors, ODbL.
  { n: [lat, lon, lat, lon, ...] in 1e-5 degrees, w: [[index of a point, ...], ...] one list per way,
    t: [1 where that way is a tunnel, 0 where not, ...] }
Ways that meet share a point, which is what makes it a network."""
import gzip, json, math, os, shutil, sys, osmium
from geo import LAT0, LON0, M_LAT, M_LON

G, OUT = sys.argv[1:3]; R = 30_000; kept = f'{G}/osm/rails.json.gz'
if not os.path.exists(kept):
    idx, n, w, t = {}, [], [], []
    for o in osmium.FileProcessor(f'{G}/osm/region.osm.pbf').with_locations().with_filter(osmium.filter.KeyFilter('railway')):
        if not o.is_way() or o.tags.get('railway') != 'rail' or o.tags.get('service') in ('yard', 'spur'): continue
        pts = [(nd.ref, nd.lat, nd.lon) for nd in o.nodes if nd.location.valid()]
        if len(pts) < 2 or not any(math.hypot((la - LAT0) * M_LAT, (lo - LON0) * M_LON) < R for _, la, lo in pts): continue
        way = []
        for ref, la, lo in pts:
            if ref not in idx: idx[ref] = len(n) // 2; n += [round(la * 1e5), round(lo * 1e5)]
            way.append(idx[ref])
        w.append(way); t.append(1 if o.tags.get('tunnel') in ('yes', 'building_passage') else 0)
    with gzip.open(kept + '.part', 'wt', encoding='utf8') as f: json.dump({'n': n, 'w': w, 't': t}, f, separators=(',', ':'))
    os.replace(kept + '.part', kept); print('rails:', len(w), 'ways,', sum(t), 'of them tunnels,', len(n) // 2, 'points,', os.path.getsize(kept) >> 10, 'kB')
os.makedirs(f'{OUT}/rail', exist_ok=True); shutil.copyfile(kept, f'{OUT}/rail/graph.json.gz'); print('rail network written')

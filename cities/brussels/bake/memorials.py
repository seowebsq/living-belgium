"""The memorial stones (Stolpersteine, pavés de mémoire) in the pavements of Brussels, as a list the city keeps itself.
  memorials.py <G>     reads <G>/osm/region.osm.pbf, writes cities/brussels/feeds/stolpersteine.geojson
Each stone lies before the last home of somebody deported or murdered under the Nazi occupation, and carries that
person's name. From OpenStreetMap (© OpenStreetMap contributors, ODbL): the stones its mappers have recorded, which is
not yet all of them. Kept: the name on the stone, the address it lies at, and the page OpenStreetMap gives as its source.
The engine reads the file as a feed (city.json `feeds`, server/src/adapters/feeds.ts)."""
import json, os, sys, osmium
from geo import CITY_DIR, S, W, N, E

def stone(t, lon, lat):
    """One stone as a GeoJSON point, or None when it has no name to show."""
    name = (t.get('name') or '').strip()
    if not name: return None
    p = {'name': name}
    if t.get('memorial:addr'): p['address'] = t['memorial:addr']
    if (t.get('source') or '').startswith('https://') and ' ' not in t['source'] and ';' not in t['source']: p['url'] = t['source']
    return {'type': 'Feature', 'properties': p, 'geometry': {'type': 'Point', 'coordinates': [round(lon, 6), round(lat, 6)]}}

def main():
    out = []
    for o in osmium.FileProcessor(f'{sys.argv[1]}/osm/region.osm.pbf', osmium.osm.NODE).with_filter(osmium.filter.TagFilter(('memorial', 'stolperstein'))):
        if S <= o.lat <= N and W <= o.lon <= E and (f := stone(dict(o.tags), o.lon, o.lat)): out.append(f)
    out.sort(key=lambda f: (f['properties']['name'], f['geometry']['coordinates']))
    # the stones of one family lie side by side and are often mapped on one spot, where a feed keeps one place: each is
    # moved a metre along, as they lie in the pavement, so every name keeps its own card
    seen = set()
    for f in out:
        c = f['geometry']['coordinates']
        while (round(c[0], 5), round(c[1], 5)) in seen: c[0] = round(c[0] + 0.000015, 6)
        seen.add((round(c[0], 5), round(c[1], 5)))
    os.makedirs(f'{CITY_DIR}/feeds', exist_ok=True)
    json.dump({'type': 'FeatureCollection', 'features': out}, open(f'{CITY_DIR}/feeds/stolpersteine.geojson', 'w', encoding='utf8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
    print(len(out), 'memorial stones')

assert stone({'name': ' A ', 'memorial:addr': 'X 1', 'source': 'https://a.example/b'}, 4.1234567, 50.5)['properties'] == {'name': 'A', 'address': 'X 1', 'url': 'https://a.example/b'}
assert stone({'memorial': 'stolperstein'}, 4, 50) is None and 'url' not in stone({'name': 'A', 'source': 'survey; https://x'}, 4, 50)['properties']
if __name__ == '__main__': main()

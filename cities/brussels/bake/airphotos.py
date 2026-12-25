"""The Brussels Region's own air photographs of earlier years, added to the list of maps of the past.
  airphotos.py <OUT>     adds to <OUT>/past/maps.json; run after pastmaps.py, which writes that list anew
Bruciel's orthophotoplans (urban.brussels, CC0 per the Region's catalogue, metadata.datastore.brussels): 1930-35, 1953,
1961, 1971, 1977, 1987 and 1996. Left out: 1944, flown by the RAF and held with restrictions. Nothing is copied but the
list: the pictures stay with the Region, which serves them by area (WMS), and the server relays one tile at a time
(server/src/main.ts, /city/past/..., {bbox})."""
import hashlib, json, sys

OUT = sys.argv[1]; P = f'{OUT}/past/maps.json'
URL = 'https://gis.urban.brussels/geoserver/ows?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=URBAN_DCC_ER:Orthophotoplans_{y}&STYLES=&SRS=EPSG:3857&BBOX={{bbox}}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=true'
# year in the layer's name, year shown, name, where it covers (west, south, east, north; from the service's own list)
LAYERS = [(1935, 1935, 'Luchtfoto 1930-1935 (Brussel)', [4.2966, 50.7772, 4.4531, 50.9390])] + [(y, y, f'Luchtfoto {y} (Brussel)', [4.2041, 50.7457, 4.5170, 50.9256]) for y in (1953, 1961, 1971, 1977, 1987, 1996)]

maps = [m for m in json.load(open(P, encoding='utf8'))['maps'] if not m['id'].startswith('bruciel-')]
maps += [dict(id=f'bruciel-{y}', year=year, name=name, credit='urban.brussels (Bruciel)', url=URL.format(y=y), b=b, z=[11, 19], photo=True) for y, year, name, b in LAYERS]
maps.sort(key=lambda m: m['year'])
v = hashlib.sha256(json.dumps(maps, sort_keys=True).encode()).hexdigest()[:10]
json.dump({'v': v, 'maps': maps}, open(P, 'w', encoding='utf8'), separators=(',', ':'), ensure_ascii=False)
print(len(maps), 'maps |', sum(m['id'].startswith('bruciel-') for m in maps), 'sets of the Region\'s air photographs | version', v)

"""Maps and air photographs of Vilvoorde in earlier years, as a list the engine can lay on the ground.
  pastmaps.py <OUT> [layer,layer]     writes <OUT>/past/maps.json; the layers named are left out
Another city in or beside Flanders uses it with its own bounds (Brussels does, without the two maps that are blank there).
Nothing is copied but the list: each map stays with Digitaal Vlaanderen, which serves them as tiles (WMTS, in the same
tile scheme the engine asks for), and the server relays a tile on request (server/src/main.ts, /city/past/...).
The historical maps were scanned and placed on today's map by the Flemish government with the Royal Library (KBR) and
the provinces; the air photographs are Digitaal Vlaanderen's own flights. All under the free open data licence of Flanders.
A year is the year of the map; for a map made over several years, the last of them."""
import hashlib, json, os, sys
from geo import S, W, N, E

OUT = sys.argv[1]; SKIP = set(sys.argv[2].split(',')) if len(sys.argv) > 2 else set()
TILE = 'https://geo.api.vlaanderen.be/{svc}/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&LAYER={layer}&STYLE=&FORMAT=image/png&TILEMATRIXSET=GoogleMapsVL&TILEMATRIX={{z}}&TILEROW={{y}}&TILECOL={{x}}'
# service, layer, year, name, greatest zoom worth asking for, air photograph?
LAYERS = [
    ('HISTCART', 'frickx', 1712, 'Fricx-kaart (1712)', 15, False),
    ('HISTCART', 'ferraris', 1777, 'Ferrariskaart (1777)', 18, False),
    ('HISTCART', 'abw', 1840, 'Atlas der Buurtwegen (ca. 1840)', 19, False),
    ('HISTCART', 'vandermaelen', 1854, 'Topografische kaart Vandermaelen (1846-1854)', 18, False),
    ('HISTCART', 'popp', 1879, 'Popp-kaart (1842-1879)', 19, False),
    ('OKZ', 'okzpan71vl', 1971, 'Luchtfoto 1971, zwart-wit', 17, True),
    ('OKZ', 'okzrgb79_90vl', 1990, 'Luchtfoto 1979-1990', 17, True),
    ('OMW', 'omwrgb00_03vl', 2003, 'Luchtfoto 2000-2003', 19, True),
    ('OMW', 'omwrgb05_07vl', 2007, 'Luchtfoto 2005-2007', 19, True),
    ('OMW', 'omwrgb08_11vl', 2011, 'Luchtfoto 2008-2011', 19, True),
] + [('OMW', f'omwrgb{y % 100}vl', y, f'Luchtfoto {y}', 20, True) for y in range(2012, 2027)]

maps = [dict(id=layer.replace('_', '-'), year=year, name=name, credit='Digitaal Vlaanderen', url=TILE.format(svc=svc, layer=layer), b=[W, S, E, N], z=[9, zmax], photo=photo) for svc, layer, year, name, zmax, photo in LAYERS if layer not in SKIP]
v = hashlib.sha256(json.dumps(maps, sort_keys=True).encode()).hexdigest()[:10]
os.makedirs(f'{OUT}/past', exist_ok=True); json.dump({'v': v, 'maps': maps}, open(f'{OUT}/past/maps.json', 'w', encoding='utf8'), separators=(',', ':'), ensure_ascii=False)
print(len(maps), 'maps,', maps[0]['year'], 'to', maps[-1]['year'], '|', sum(m['photo'] for m in maps), 'sets of air photographs | version', v)

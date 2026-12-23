"""Landmarks drawn by hand, where the measured model is too plain: cities/brussels/landmarks/<name>.stl takes the place
of the UrbIS solid that stands on its spot. The .stl is made with Bob (github.com/Bndrwe/bob) from the .pipe beside it:
  bob eval -q --out <name>.stl <name>.pipe
bake.json says where its origin goes: "models": {"<name>": [lon, lat]}, or [lon, lat, "what the building is called"] where
the map gives the building no name (the Town Hall): a name is what "landmarks" in bake.json goes by, and what lets it keep
its form from afar. In the file x is east, y north, z up, in metres, with z = 0 on the ground.
  landmarks.py <G>     run after urbis3d.py; rewrites <G>/model/<tx>_<ty>.pkl for the squares it touches
The solid keeps its measured footprint, so all the bake does by footprint (the ground it stands on, the map's building
it replaces, its name, its far form) stays as it was. A second run finds that footprint again and does the same."""
import json, os, pickle, sys
import numpy as np, shapely
from geo import fwd, TILE, CITY_DIR

G = sys.argv[1]
for name, (lon, lat, *called) in json.load(open(f'{CITY_DIR}/bake.json', encoding='utf8')).get('models', {}).items():
    x, n = (float(v) for v in fwd(lon, lat)); f = f'{G}/model/{int(x // TILE)}_{int(n // TILE)}.pkl'
    # ponytail: only the square the origin lies in is searched. A landmark whose solid is filed in the next square
    # (its middle across the line) stops here; search the squares round it when one does.
    m = pickle.load(open(f, 'rb')) if os.path.exists(f) else []
    j = min(range(len(m)), key=lambda k: m[k][0].distance(shapely.Point(x, n)), default=None)
    if j is None or m[j][0].distance(shapely.Point(x, n)) > 5: raise SystemExit(f'{name}: no solid of the model stands at {lon}, {lat}')
    # a binary STL: 80 bytes, a count, then a normal, three corners and two spare bytes for each triangle
    tri = np.fromfile(f'{CITY_DIR}/landmarks/{name}.stl', dtype=[('n', '<f4', 3), ('v', '<f4', (3, 3)), ('a', '<u2')], offset=84)['v'].reshape(-1, 3)
    v, i = np.unique(tri.round(2), axis=0, return_inverse=True)
    m[j] = (m[j][0], (v + [x, n, 0]).astype('f4'), i.reshape(-1, 3).astype('u4'), *called)
    pickle.dump(m, open(f, 'wb')); print(f'{name}: {len(v)} corners, {len(i) // 3} triangles into {os.path.basename(f)}')

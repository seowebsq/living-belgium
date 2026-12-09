"""The trees along the Region's roads as Brussels Mobility has them on record: where each stands, how high it is and
what it is. With it a lime turns yellow and a maple red in the autumn that the page shows, a pear blossoms white in
spring and a pine keeps its green, where the bake would otherwise give each tree a colour by chance.
  trees.py <G> [--check]     reads the register (once; 23 MB, kept as <G>/trees.json), writes <G>/trees.pkl: [(x east, n north, height, class), ...]
The worldwide bake reads <G>/trees.pkl where it exists (tools/bake/bake.py); the classes are the renderer's
(web/src/engine/trees.ts). Only trees that are alive are taken: a third of the register is trees since removed, stumps
and dead trees. Parks and the communes' own streets are not in this register; their trees stay as the map has them."""
import json, os, pickle, sys, time
import numpy as np, requests
from geo import fwd, X0, N0, X1, N1

G = sys.argv[1]; SRC, OUT = f'{G}/trees.json', f'{G}/trees.pkl'
URL = 'https://data.mobility.brussels/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&srsName=EPSG:4326&typeNames=bm_public_space:trees'
log = lambda *a: print(time.strftime('%H:%M:%S'), *a, flush=True)
# the renderer's classes, by genus. A genus not listed (3% of the trees) gets class 0: a tree coloured by chance, as before.
CLASS = {1: 'Tilia Carpinus Populus Betula Ginkgo Gleditsia Robinia Sophora Styphnolobium Ulmus Corylus Liriodendron Salix Fraxinus Celtis Koelreuteria Morus Juglans Pterocarya Ailanthus Paulownia Tetradium',
         2: 'Platanus', 3: 'Acer', 4: 'Aesculus Catalpa', 5: 'Quercus Castanea Alnus Zelkova Ostrya', 6: 'Fagus Metasequoia Taxodium Larix',
         7: 'Liquidambar Parrotia Sorbus Crataegus Amelanchier Nyssa Cercidiphyllum Rhus', 8: 'Pyrus Malus', 9: 'Prunus Magnolia Cercis',
         10: 'Pinus Picea Abies Taxus Cedrus Thuja Chamaecyparis Cupressus Cupressocyparis Sequoiadendron Sequoia Calocedrus Tsuga Pseudotsuga Juniperus Araucaria Ilex'}
GENUS = {g: c for c, gs in CLASS.items() for g in gs.split()}

def tall(p):
    """A tree's height in metres: as recorded, or (one in six has none) guessed from the width of its crown or the girth of its trunk."""
    num = lambda v: float(v) if str(v or '').replace('.', '', 1).isdigit() else 0.0
    h, crown, girth = num(p.get('hauteur')), num(p.get('crown_diam')), num(p.get('circumference'))
    return float(np.clip(h or (crown * 1.3 + 2 if crown else girth / 15 + 3 if girth else 8), 3, 30))

def convert(features):
    out = []; skipped = other = 0
    for f in features:
        p, g = f.get('properties') or {}, f.get('geometry') or {}
        if p.get('status') != 'en vie' or g.get('type') != 'Point': skipped += 1; continue
        x, n = fwd(np.array([g['coordinates'][0]]), np.array([g['coordinates'][1]])); x, n = float(x[0]), float(n[0])
        if not (X0 <= x <= X1 and N0 <= n <= N1): skipped += 1; continue
        c = GENUS.get(str(p.get('essence') or '').strip().split(' ')[0].capitalize(), 0); other += c == 0
        out.append((x, n, tall(p), c))
    return out, skipped, other

def check():
    assert tall({'hauteur': 12}) == 12 and tall({'hauteur': 0, 'crown_diam': '5'}) == 8.5 and tall({}) == 8 and tall({'hauteur': 99}) == 30
    at = lambda lon, lat: {'type': 'Point', 'coordinates': [lon, lat]}
    o, left, other = convert([{'properties': {'status': 'en vie', 'essence': 'Tilia cordata', 'hauteur': 10}, 'geometry': at(4.3517, 50.8466)},
                              {'properties': {'status': 'enlevé', 'essence': 'Acer'}, 'geometry': at(4.35, 50.84)},
                              {'properties': {'status': 'en vie', 'essence': 'Indéterminé'}, 'geometry': at(4.35, 50.84)}])
    assert [t[3] for t in o] == [1, 0] and o[0][2] == 10 and left == 1 and other == 1
    print('trees.py: checks pass')

if __name__ == '__main__':
    if '--check' in sys.argv: check(); sys.exit(0)
    if not os.path.exists(SRC):
        r = requests.get(URL, timeout=300, headers={'User-Agent': 'open-data-client/1.0'}); r.raise_for_status(); open(SRC, 'wb').write(r.content)
    out, skipped, other = convert(json.load(open(SRC, encoding='utf8'))['features'])
    if not out: raise SystemExit('the register gave no living tree inside the map: has the layer changed?')
    pickle.dump(out, open(OUT, 'wb'), protocol=4)
    log(f'{len(out)} living trees with their species; {skipped} left out (removed, stumps, dead or outside the map); {other} of a genus without a colour of its own')

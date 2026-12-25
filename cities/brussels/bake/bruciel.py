"""Brussels that is gone, as layers: the tram network of 1953, the two city walls with their gates, the Senne before it
was vaulted over, and the blocks taken for the North-South railway junction.
  bruciel.py <G> <OUT>     reads <G>/misc/bruciel/<layer>.json, adds the layers to <OUT>/o; run after overlays.py, which
                           writes that list anew. bake.sh fetches the files (the address is there) when they are missing.
The drawings are urban.brussels's (Bruciel; each layer CC BY 4.0 per the Region's catalogue, metadata.datastore.brussels),
made for the publications of its studies department: outlines of where things were, not surveys.
The trams get `moving`: lights that travel the old routes (web/src/live/overlays.ts). They stand for trams and are not
a timetable; nobody recorded where the trams of 1953 were."""
import json, os, sys
import numpy as np, shapely
import overlay_list
from geo import fwd, X0, N0, X1, N1

G, OUT = sys.argv[1:3]; AREA = shapely.box(X0, N0, X1, N1); NOTE = 'urban.brussels (Bruciel), CC BY 4.0'
# id, name (Dutch like the other layers'; French and English are in city.json), colour, group, the Region's layers, metres a second of its lights
LAYERS = [
    ('trams-1953', 'Tramnet van 1953', '#e8c15a', 'Streets', ['TramMetro_1953'], 9),
    ('wall-1', 'Eerste stadsmuur (13e eeuw), met poorten', '#fff0c2', 'Under the city', ['Historique_Premiere_enceinte', 'Historique_Portes_premiere_enceinte'], 0),
    ('wall-2', 'Tweede stadsmuur (14e eeuw), met poorten', '#f3c98b', 'Under the city', ['Historique_Deuxieme_enceinte', 'Historique_Portes_deuxieme_enceinte'], 0),
    ('senne-1860', 'De Zenne rond 1860, voor de overwelving', '#8fd8ff', 'Under the city', ['Historique_La_Senne_vers_1860'], 0),
    ('junction-1952', 'Onteigend voor de Noord-Zuidverbinding (1952)', '#ff7f6e', 'Under the city', ['Historique_Expropriation_Jonction_Nord_Midi'], 0),
]

def local(g):
    """A geometry of the Region's file (longitude, latitude) in the map's metres."""
    return shapely.transform(shapely.geometry.shape(g), lambda c: np.column_stack(fwd(c[:, 0], c[:, 1])))

def drawn(files):
    """The lines and points of some of the Region's layers: a polygon by its outline, pieces joined where they meet so
    a light runs a whole route, all cut to the map."""
    geoms = [local(f['geometry']) for p in files for f in json.load(open(p, encoding='utf8'))['features'] if f.get('geometry')]
    parts = [l for g in geoms for l in shapely.get_parts(shapely.boundary(g) if 'Polygon' in g.geom_type else g) if 'Line' in g.geom_type or 'Polygon' in g.geom_type]
    merged = shapely.line_merge(shapely.MultiLineString([l for p in parts for l in shapely.get_parts(p)])).intersection(AREA) if parts else shapely.LineString()
    lines = [[round(float(v), 1) for v in np.asarray(l.coords).ravel()] for l in shapely.get_parts(merged) if l.geom_type == 'LineString' and l.length > 5]
    points = [round(float(v), 1) for g in geoms if 'Point' in g.geom_type for p in shapely.get_parts(g) if AREA.contains(p) for v in (p.x, p.y)]
    return lines, points

def main():
    out = []
    for id, name, color, group, layers, moving in LAYERS:
        files = [f'{G}/misc/bruciel/{l}.json' for l in layers]
        if not all(os.path.exists(p) and os.path.getsize(p) for p in files): print('skipped, not fetched:', id); continue
        lines, points = drawn(files)
        if not lines and not points: print('skipped, empty:', id); continue
        out.append((dict(id=id, name=name, color=color, group=group, note=NOTE), {'lines': lines, 'points': points, **({'moving': moving} if moving else {})}))
        print(id, len(lines), 'lines,', round(sum(shapely.LineString(np.array(l).reshape(-1, 2)).length for l in lines) / 1000, 1), 'km,', len(points) // 2, 'points')
    overlay_list.add(OUT, out)

# two pieces that meet become one line; a square becomes its outline
_a = shapely.line_merge(shapely.MultiLineString([[(0, 0), (1, 0)], [(1, 0), (2, 0)]])); assert _a.geom_type == 'LineString' and _a.length == 2
assert shapely.boundary(shapely.box(0, 0, 1, 1)).length == 4
if __name__ == '__main__': main()

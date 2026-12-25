"""Café and restaurant terraces, each with how high the buildings around it stand in every direction, so the page can
say at any hour whether the sun reaches it. Any city may run it after its bake.
  terraces.py <G> <OUT>     reads <G>/osm/region.osm.pbf and <G>/overture/building.parquet, writes <OUT>/sun/terraces.json.gz
Terraces are the cafés, bars, pubs and restaurants that OpenStreetMap says have seating outside (outdoor_seating;
© OpenStreetMap contributors, ODbL), so one nobody has tagged is missing. Buildings are Overture's footprints with
their height, or a height guessed from the floors, or 10 m (Overture Maps Foundation, ODbL for buildings).
  terraces.json   { v, bins, places: [[name, kind, x, n, horizon], ...] }: metres east and north of the centre, and the
                  horizon as base64 of `bins` bytes, one for each slice of the compass clockwise from north: the angle
                  in degrees the sun must stand above to clear the roofs that way (web/src/live/terraces.ts).
ponytail: the ground is taken as flat, trees and awnings are not there, and a place mapped as a point inside its
building is moved 3 m out of the nearest outer wall, which is the street side only as a rule (it can be a courtyard). A height model of the surface
(as Vilvoorde's roofs step has) is the upgrade when a hill or a row of plane trees gets it wrong."""
import base64, gzip, hashlib, json, os, sys, duckdb, osmium
import numpy as np, shapely
from geo import fwd, X0, N0, X1, N1

BINS, REACH, EYE, OUT_M = 72, 250.0, 1.2, 3.0
KINDS = ('cafe', 'bar', 'pub', 'restaurant', 'biergarten', 'ice_cream', 'fast_food')

def horizon(points, polys, heights):
    """For each point, the angle in whole degrees (rounded up) to the highest roof edge in each of BINS directions.
    A ray is cast down the middle of each slice; of what it meets, the nearest edge of each building counts."""
    tree = shapely.STRtree(polys); az = (np.arange(BINS) + 0.5) * (2 * np.pi / BINS); out = np.zeros((len(points), BINS), 'u1')
    for i, (x, n) in enumerate(points):
        rays = shapely.linestrings(np.stack([np.tile([x, n], (BINS, 1)), np.column_stack([x + REACH * np.sin(az), n + REACH * np.cos(az)])], axis=1))
        r, b = tree.query(rays, predicate='intersects')
        if not len(r): continue
        d = shapely.distance(shapely.points(x, n), shapely.intersection(rays[r], polys[b]))
        np.maximum.at(out[i], r, np.ceil(np.degrees(np.arctan2(heights[b] - EYE, np.maximum(d, 0.5)))).clip(0, 90).astype('u1'))
    return out

def outside(points, polys):
    """A point under a roof, moved OUT_M past the nearest wall into the open: the terrace is in front of the door. The
    roofs within 40 m are taken as one shape first, since footprints overlap and a step out of one can land in the next."""
    tree = shapely.STRtree(polys); out = np.array(points, 'f8')
    for k in np.unique(tree.query(shapely.points(out), predicate='within')[0]):
        p = shapely.points(out[k]); U = shapely.union_all(polys[tree.query(shapely.buffer(p, 40), predicate='intersects')])
        w = shapely.get_coordinates(shapely.shortest_line(p, U.boundary))[1]; v = w - out[k]; L = float(np.hypot(*v))
        if L < 0.01: continue
        for step in (OUT_M, 1.0, 0.2):
            q = w + v / L * step
            if not shapely.contains_xy(U, *q): break
        out[k] = q
    return out

def main():
    G, OUT = sys.argv[1:3]; found = {}; PBF, KEPT = f'{G}/osm/region.osm.pbf', f'{G}/misc/terraces.json'
    # what the map file says is kept beside it, since reading it takes minutes: read again when the map file is newer
    if os.path.exists(KEPT) and os.path.getmtime(KEPT) > os.path.getmtime(PBF): found = {tuple(p): p for p in json.load(open(KEPT, encoding='utf8'))}
    else:
        for o in osmium.FileProcessor(PBF).with_locations().with_filter(osmium.filter.KeyFilter('outdoor_seating')):
            t = o.tags
            if t.get('outdoor_seating') == 'no' or t.get('amenity') not in KINDS or not t.get('name'): continue
            if o.is_node(): ll = [(o.lon, o.lat)]
            elif o.is_way(): ll = [(n.lon, n.lat) for n in o.nodes if n.location.valid()]
            else: continue
            if not ll: continue
            x, n = (float(np.mean(v)) for v in fwd(*np.array(ll).T))
            if X0 <= x <= X1 and N0 <= n <= N1: found[(t['name'], round(x), round(n))] = (t['name'][:80], t['amenity'], x, n)
        os.makedirs(f'{G}/misc', exist_ok=True); json.dump(sorted(found.values()), open(KEPT, 'w', encoding='utf8'), ensure_ascii=False)
    places = sorted(found.values())
    if not places: print('no terraces tagged inside the bounds'); return
    rows = duckdb.connect().execute(f"select height, num_floors, wkb from '{G}/overture/building.parquet'").fetchall()
    polys = shapely.transform(shapely.from_wkb([bytes(r[2]) for r in rows]), lambda c: np.column_stack(fwd(c[:, 0], c[:, 1])))
    heights = np.array([float(h) if h and h > 2 else float(f) * 3.2 + 1.2 if f else 10.0 for h, f, _ in rows]); ok = shapely.is_valid(polys); polys, heights = polys[ok], heights[ok]
    pts = outside([(p[2], p[3]) for p in places], polys); hz = horizon(pts, polys, heights)
    data = [[p[0], p[1], round(float(x), 1), round(float(n), 1), base64.b64encode(h.tobytes()).decode()] for p, (x, n), h in zip(places, pts, hz)]
    v = hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()[:10]
    os.makedirs(f'{OUT}/sun', exist_ok=True)
    open(f'{OUT}/sun/terraces.json.gz', 'wb').write(gzip.compress(json.dumps(dict(v=v, bins=BINS, places=data), separators=(',', ':'), ensure_ascii=False).encode(), 9, mtime=0))
    print(len(places), 'terraces |', len(polys), 'buildings | roofs stand', round(float(hz.mean()), 1), 'degrees high on average | version', v)

def demo():
    # a 10 m wall 10 m to the north: 42 degrees (rounded up) looking north, open sky to the south
    wall = np.array([shapely.box(-50, 10, 50, 20)]); h = horizon([(0.0, 0.0)], wall, np.array([10.0]))[0]
    assert h[0] == 42 and h[BINS // 2] == 0, h
    # a point inside a building comes out 3 m past its nearest wall
    assert np.allclose(outside([(0.0, 11.0)], wall)[0], [0.0, 7.0])
    # two footprints that overlap count as one roof: out of the first is not into the second
    assert np.allclose(outside([(0.0, 11.0)], np.array([shapely.box(-50, 10, 50, 20), shapely.box(-50, 5, 50, 12)]))[0], [0.0, 2.0])

demo()
if __name__ == '__main__': main()

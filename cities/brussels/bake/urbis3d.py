"""The buildings of the Brussels-Capital Region as they were measured: UrbIS 3D, the Region's own model of every
building with its walls and roofs (Paradigm, CC0: no conditions for reuse).
  urbis3d.py <G>     downloads one file for each commune into <G>/urbis (once; 470 MB in all), writes <G>/model/<tx>_<ty>.pkl
The worldwide bake reads <G>/model where it exists (tools/bake/bake.py) and builds these in place of the boxes it would
raise from the map; outside the Region, where there is no model, the map's buildings stay.

A file lists faces: a polygon in space, the solid (the building) it belongs to, and what it is (wall, roof, ground).
A building here is one solid: its ground face as footprint, and its walls and roofs as triangles. The heights are given
above its own ground, since the bake stands a building on its own terrain, which is another survey than UrbIS's.
  <tx>_<ty>.pkl: [(footprint, vertices [x east, n north, metres above the ground], triangles), ...] for the solids whose
  middle lies in that square kilometre of the bake, in the bake's own frame."""
import collections, glob, os, pickle, re, sqlite3, sys, time, zipfile
import numpy as np, shapely, requests, mapbox_earcut as earcut
from rasterio.warp import transform as reproject
from geo import fwd, TILE, X0, N0, X1, N1

G = sys.argv[1]; SRC, OUT = f'{G}/urbis', f'{G}/model'; os.makedirs(SRC, exist_ok=True); os.makedirs(OUT, exist_ok=True)
FEED = 'https://urbisdownload.datastore.brussels/atomfeed/e9ec2aa4-cffd-11ee-bccc-00090ffe0001-en.xml'
H = requests.Session(); H.headers['User-Agent'] = 'open-data-client/1.0'
log = lambda *a: print(time.strftime('%H:%M:%S'), *a, flush=True)

def fetch():
    """The newest file of each commune (their NIS codes, 21001 to 21019), kept once fetched. Remove <G>/urbis for a newer model."""
    have = glob.glob(f'{SRC}/*.gpkg')
    if have: return sorted(have)
    newest = {}
    for url, code, date in re.findall(r'href="(https://[^"]+_GPKG_(21\d{3})_(\d{8})\.zip)"', H.get(FEED, timeout=120).text):
        if date > newest.get(code, ('', ''))[0]: newest[code] = (date, url)
    if not newest: raise SystemExit('the feed of UrbIS 3D lists no file for a commune: has its address changed?')
    for code, (date, url) in sorted(newest.items()):
        z = f'{SRC}/{code}.zip'; log('downloading', code, date)
        with H.get(url, stream=True, timeout=600) as r:
            r.raise_for_status()
            with open(z + '.part', 'wb') as f:
                for chunk in r.iter_content(1 << 20): f.write(chunk)
        os.replace(z + '.part', z)
        with zipfile.ZipFile(z) as a:
            name = next(n for n in a.namelist() if n.endswith('.gpkg'))
            with a.open(name) as src, open(f'{SRC}/{code}.gpkg', 'wb') as dst: dst.write(src.read())
        os.remove(z); time.sleep(0.5)
    return sorted(glob.glob(f'{SRC}/*.gpkg'))

def geom(b):
    """A GeoPackage geometry: a short header of its own, then ordinary WKB."""
    b = bytes(b); return shapely.from_wkb(b[8 + [0, 32, 48, 48, 64][(b[3] >> 1) & 7]:], on_invalid='ignore')

def triangles(ring_sets):
    """Triangles of flat polygons in space, each given as its rings of [x, n, z]. A polygon is laid flat along its
    own two widest axes to be cut up: a wall is upright, a roof slopes."""
    V, T, n = [], [], 0
    for rings in ring_sets:
        pts = np.concatenate(rings)
        if len(pts) < 3: continue
        a = pts - pts.mean(0); nrm = np.zeros(3)
        r0 = rings[0]; j = np.roll(r0, -1, axis=0)
        nrm[0] = ((r0[:, 1] - j[:, 1]) * (r0[:, 2] + j[:, 2])).sum(); nrm[1] = ((r0[:, 2] - j[:, 2]) * (r0[:, 0] + j[:, 0])).sum(); nrm[2] = ((r0[:, 0] - j[:, 0]) * (r0[:, 1] + j[:, 1])).sum()
        drop = int(np.argmax(np.abs(nrm))); keep = [k for k in range(3) if k != drop]
        t = earcut.triangulate_float64(np.ascontiguousarray(a[:, keep]), np.cumsum([len(r) for r in rings]).astype('u4')).reshape(-1, 3)
        if len(t): V.append(pts); T.append(t + n); n += len(pts)
    if not V: return np.zeros((0, 3)), np.zeros((0, 3), int)
    # Faces that meet share their corners: one vertex for each corner, to the nearest 5 cm, not one for each face that
    # touches it. That is a third of the vertices, and the renderer shades by face whatever the vertices are.
    v, t = np.concatenate(V), np.concatenate(T)
    u, inv = np.unique(np.round(v / 0.05).astype('i8'), axis=0, return_inverse=True); t = inv.reshape(-1)[t]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    return u * 0.05, t

files = fetch()
# made before, from these same files: nothing to do (ten minutes saved on every bake)
done = glob.glob(f'{OUT}/*.pkl')
if done and min(map(os.path.getmtime, done)) > max(map(os.path.getmtime, files)): log('the model is ready:', len(done), 'square kilometres'); sys.exit(0)
by_tile = collections.defaultdict(list); solids = faces = left = broken = 0
for path in files:
    c = sqlite3.connect(path); table = c.execute("select table_name from gpkg_geometry_columns").fetchone()[0]
    rows = c.execute(f'select BUSOLID_ID, TYPE, geom from "{table}" where ENDLIFE is null').fetchall(); c.close()
    gs = [geom(r[2]) for r in rows]
    # a few faces are not polygons at all (a ring of one point): they are passed over
    ok = [k for k, g in enumerate(gs) if g is not None and not g.is_empty and g.geom_type in ('Polygon', 'MultiPolygon')]; broken += len(rows) - len(ok); rows = [rows[k] for k in ok]; gs = [gs[k] for k in ok]
    # every point of the commune at once from Lambert 72 to degrees to the bake's metres
    co = shapely.get_coordinates(gs, include_z=True); lon, lat = reproject('EPSG:31370', 'EPSG:4326', co[:, 0].tolist(), co[:, 1].tolist())
    x, n = fwd(np.array(lon), np.array(lat)); gs = shapely.set_coordinates(gs, np.column_stack([x, n, co[:, 2]]))
    group = collections.defaultdict(list)
    for (sid, kind, _), g in zip(rows, gs): group[sid].append((kind, g))
    for fs in group.values():
        ground = [g for k, g in fs if k == 'GROUNDSURFACE']
        foot = shapely.force_2d(shapely.union_all(ground)) if ground else None
        if foot is None or foot.is_empty or foot.geom_type not in ('Polygon', 'MultiPolygon') or foot.area < 6: left += 1; continue
        if not foot.is_valid: foot = foot.buffer(0)
        z0 = float(shapely.get_coordinates(ground, include_z=True)[:, 2].min())
        sets = [[np.asarray(r.coords)[:-1] for r in [p.exterior, *p.interiors]] for k, g in fs if k != 'GROUNDSURFACE' for p in shapely.get_parts(g) if p.geom_type == 'Polygon']
        v, t = triangles(sets)
        if not len(t): left += 1; continue
        v = v.copy(); v[:, 2] -= z0
        cx, cn = foot.centroid.x, foot.centroid.y
        if not (X0 <= cx <= X1 and N0 <= cn <= N1) or v[:, 2].max() < 2: left += 1; continue
        by_tile[(int(cx // TILE), int(cn // TILE))].append((foot, v.astype('f4'), t.astype('u4'))); solids += 1; faces += len(sets)
    log(os.path.basename(path), len(rows), 'faces,', len(group), 'solids')
for f in glob.glob(f'{OUT}/*.pkl'): os.remove(f)
for (tx, ty), l in by_tile.items(): pickle.dump(l, open(f'{OUT}/{tx}_{ty}.pkl', 'wb'), protocol=4)
log(f'{solids} buildings of {faces} faces in {len(by_tile)} square kilometres; {left} left out (no ground face, under 6 m2 or 2 m high, or outside the map), {broken} faces that could not be read;', sum(os.path.getsize(f) for f in glob.glob(f'{OUT}/*.pkl')) >> 20, 'MB')

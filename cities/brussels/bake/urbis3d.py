"""The buildings of the Brussels-Capital Region as they were measured: UrbIS 3D, the Region's own model of every
building with its walls and roofs (Paradigm, CC0: no conditions for reuse).
  urbis3d.py <G> [--force]     downloads one file for each commune into <G>/urbis (once; 470 MB in all), writes <G>/model/<tx>_<ty>.pkl
  A second run with the same files does nothing, unless --force says the recipe itself has changed.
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

# ---- walls nobody can see. Where two houses of a row stand against each other, the model has the wall of each, and
# neither is ever seen. A wall is left out when the building next door has a wall against it that is at least as high all
# along; where the neighbour is lower, the wall stays whole, since part of it shows above the neighbour's roof.
ALONG = (0.15, 0.5, 0.85)
def strip(c):
    """A wall seen from above: where it starts, which way it runs, how long it is, and its outline as (distance along, height).
    None for a face that is not an upright flat wall at least half a metre long."""
    xy = c[:, :2]; m = xy.mean(0); _, sv, vt = np.linalg.svd(xy - m, full_matrices=False); d = vt[0]
    if sv[1] / max(len(c), 1) ** 0.5 > 0.12: return None
    t = (xy - m) @ d; lo = float(t.min()); L = float(t.max()) - lo
    return (m + d * lo, d, L, t - lo, c[:, 2]) if L >= 0.5 else None
def reach(st, tq):
    """The lowest and highest point of a wall at a distance along it (None beyond its ends)."""
    t, z = st[3], st[4]; t2, z2 = np.roll(t, -1), np.roll(z, -1); lo, hi = np.minimum(t, t2), np.maximum(t, t2)
    on = (lo <= tq) & (tq <= hi)
    if not on.any(): return None
    span = np.where(hi[on] - lo[on] < 1e-6, 1.0, t2[on] - t[on]); f = np.clip((tq - t[on]) / span, 0, 1); zz = z[on] + (z2[on] - z[on]) * f
    flat = hi[on] - lo[on] < 1e-6
    return float(min(zz.min(), z[on][flat].min(), z2[on][flat].min()) if flat.any() else zz.min()), float(max(zz.max(), z[on][flat].max(), z2[on][flat].max()) if flat.any() else zz.max())
def covers(v, w, f):
    """Whether wall v stands against wall w at the place a fraction f along w, from as low to at least as high."""
    p = w[0] + w[1] * w[2] * f; rel = p - v[0]; tq = float(rel @ v[1])
    if abs(float(w[1] @ v[1])) < 0.95 or abs(float(rel @ np.array([-v[1][1], v[1][0]]))) > 0.5 or tq < -0.2 or tq > v[2] + 0.2: return False
    a, b = reach(w, w[2] * f), reach(v, min(max(tq, 0.0), v[2]))
    return a is not None and b is not None and b[1] >= a[1] - 0.3 and b[0] <= a[0] + 0.5

files = fetch()
# made before, from these same files: nothing to do (ten minutes saved on every bake)
done = glob.glob(f'{OUT}/*.pkl')
if '--force' not in sys.argv and done and min(map(os.path.getmtime, done)) > max(map(os.path.getmtime, files)): log('the model is ready:', len(done), 'square kilometres'); sys.exit(0)
by_tile = collections.defaultdict(list); solids = faces = left = broken = dropped = against = walls = 0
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
    # first every building's footprint, and each of its walls as a strip seen from above with its outline in height
    feet, parts = {}, {}
    for sid, fs in group.items():
        ground = [g for k, g in fs if k == 'GROUNDSURFACE']
        foot = shapely.force_2d(shapely.union_all(ground)) if ground else None
        if foot is None or foot.is_empty or foot.geom_type not in ('Polygon', 'MultiPolygon') or foot.area < 6: left += 1; continue
        if not foot.is_valid: foot = foot.buffer(0)
        feet[sid] = (foot, float(shapely.get_coordinates(ground, include_z=True)[:, 2].min()))
        parts[sid] = [(k, q, strip(np.asarray(q.exterior.coords)[:-1]) if k == 'WALLSURFACE' else None) for k, g in fs if k != 'GROUNDSURFACE' for q in shapely.get_parts(g) if q.geom_type == 'Polygon']
    order = list(feet); at = {sid: k for k, sid in enumerate(order)}; ftree = shapely.STRtree([feet[sid][0] for sid in order])
    # then, for each wall, three places along it and a step of 40 cm to either side: which other buildings stand there
    P, who = [], []
    for sid in order:
        for w, (_, _, st) in enumerate(parts[sid]):
            if st is None: continue
            o, d, L = st[0], st[1], st[2]; nrm = np.array([-d[1], d[0]])
            for side in (1, -1):
                for f in ALONG: P.append(o + d * L * f + nrm * 0.4 * side); who.append((sid, w, side))
    inside = collections.defaultdict(set)
    if P:
        pi, fi = ftree.query(shapely.points(np.array(P)), predicate='within')
        for a_, b_ in zip(pi.tolist(), fi.tolist()):
            if order[b_] != who[a_][0]: inside[a_].add(order[b_])
    hidden = set()
    for k0 in range(0, len(P), 3):
        sid, w, side = who[k0]
        if (sid, w) in hidden or not all(inside.get(k0 + j) for j in range(3)): continue
        st = parts[sid][w][2]; against += 1
        # hidden when, at each of the three places, a wall of the building next door stands against it at least as high
        if all(any(covers(v, st, f) for other in inside[k0 + j] for _, _, v in parts[other] if v is not None) for j, f in enumerate(ALONG)): hidden.add((sid, w))
    dropped += len(hidden); walls += sum(1 for sid in order for _, _, st in parts[sid] if st is not None)
    for sid, (foot, z0) in feet.items():
        sets = [[np.asarray(r.coords)[:-1] for r in [q.exterior, *q.interiors]] for w, (k, q, _) in enumerate(parts[sid]) if (sid, w) not in hidden]
        v, t = triangles(sets)
        if not len(t): left += 1; continue
        v = v.copy(); v[:, 2] -= z0
        cx, cn = foot.centroid.x, foot.centroid.y
        if not (X0 <= cx <= X1 and N0 <= cn <= N1) or v[:, 2].max() < 2: left += 1; continue
        by_tile[(int(cx // TILE), int(cn // TILE))].append((foot, v.astype('f4'), t.astype('u4'))); solids += 1; faces += len(sets)
    log(os.path.basename(path), len(rows), 'faces,', len(group), 'solids')
for f in glob.glob(f'{OUT}/*.pkl'): os.remove(f)
for (tx, ty), l in by_tile.items(): pickle.dump(l, open(f'{OUT}/{tx}_{ty}.pkl', 'wb'), protocol=4)
log(f'{solids} buildings of {faces} faces in {len(by_tile)} square kilometres; {left} left out (no ground face, under 6 m2 or 2 m high, or outside the map), {broken} faces that could not be read; of {walls} walls {against} stand against a neighbour, and {dropped} of those are hidden all along and left out;', sum(os.path.getsize(f) for f in glob.glob(f'{OUT}/*.pkl')) >> 20, 'MB')

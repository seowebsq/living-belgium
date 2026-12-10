"""The roofs of Flanders as they were measured from the air: the Digitaal Hoogtemodel Vlaanderen II, a height for every
square metre of the surface, roofs included (Digitaal Vlaanderen, free reuse: "Bron: Digitaal Vlaanderen").
  roofs.py <G> [--force]     fetches the square kilometres that have buildings into <G>/dhm (once; about 2 MB each),
                             writes <G>/model/<tx>_<ty>.pkl
  roofs.py --check           tries the fitting on roofs made up for the purpose, and touches no file
The worldwide bake reads <G>/model where it exists (tools/bake/bake.py) and builds these in place of the boxes it would
raise from the map. The footprints are the map's own (Overture); only the form above them is measured here.

For each footprint the heights inside it are compared with a few simple roofs laid over its bounding rectangle: flat,
one slope, a ridge along the length or across it, and a hipped roof. The one that fits best is built, with its eaves
and ridge at the heights that were measured. A footprint with no heights (the Brussels Region, a house newer than the
flight of 2013-2015) is left out, and the map's box stays.
  <tx>_<ty>.pkl: [(footprint, vertices [x east, n north, metres above the ground], triangles), ...]"""
import collections, glob, os, pickle, sys, time
import numpy as np, shapely, mapbox_earcut as earcut
from shapely.geometry import Polygon

log = lambda *a: print(time.strftime('%H:%M:%S'), *a, flush=True)
KINDS = ('flat', 'shed-across', 'shed-along', 'gable-along', 'gable-across', 'hip')

def basis(kind, u, v, l, w):
    """How far up the roof a point is, 0 at the eaves and 1 at the top; u runs along the rectangle's length l, v across its width w, from its middle."""
    if kind == 'gable-along': return 1 - np.abs(v) / (w / 2)
    if kind == 'gable-across': return 1 - np.abs(u) / (l / 2)
    if kind == 'hip': return np.minimum(w / 2 - np.abs(v), l / 2 - np.abs(u)) / (min(w, l) / 2)
    if kind == 'shed-across': return v / w + .5
    if kind == 'shed-along': return u / l + .5
    return np.zeros_like(u)

def fit(u, v, h, l, w, simple=True):
    """The roof that fits the measured heights h at (u, v): (kind, height at basis 0, rise to basis 1, squared error summed).
    A sloping roof is taken only where it is clearly nearer the heights than a flat one and rises at least a metre."""
    if len(h) > 8: lo, hi = np.percentile(h, [3, 97]); keep = (h >= lo) & (h <= hi); u, v, h = u[keep], v[keep], h[keep]
    sse0 = float(((h - np.median(h)) ** 2).sum()); best = ('flat', float(np.percentile(h, 70)), 0.0, sse0); bar = sse0 * 0.52
    if not simple or len(h) < 12: return best
    for kind in KINDS[1:]:
        b = basis(kind, u, v, l, w); A = np.column_stack([np.ones_like(b), b]); (a, s), *_ = np.linalg.lstsq(A, h, rcond=None)
        e = float(((A @ [a, s] - h) ** 2).sum())
        if (abs(s) if kind.startswith('shed') else s) < 1.0 or min(a, a + s) < 1.8: continue
        # a hip has to be clearly better than a plain ridge to be chosen: most roofs here are plain
        if e * (1.15 if kind == 'hip' else 1.0) < bar: bar = e * (1.15 if kind == 'hip' else 1.0); best = (kind, float(a), float(s), e)
    return best

def pieces(kind, foot, c, l, w):
    """The footprint cut where the roof folds, so that each piece is one flat plane. c is the rectangle's middle, with its two axes."""
    if kind in ('flat', 'shed-across', 'shed-along'): return [foot]
    o, du, dv = c; P = lambda uu, vv: o + du * uu + dv * vv; L, W = l / 2 + 1, w / 2 + 1
    if kind == 'gable-along': cut = [[P(-L, 0), P(L, 0), P(L, W), P(-L, W)], [P(-L, 0), P(L, 0), P(L, -W), P(-L, -W)]]
    elif kind == 'gable-across': cut = [[P(0, -W), P(0, W), P(L, W), P(L, -W)], [P(0, -W), P(0, W), P(-L, W), P(-L, -W)]]
    elif kind == 'hip':
        r = max(l / 2 - w / 2, 0); a, b = P(-r, 0), P(r, 0); k = [P(-l / 2, -w / 2), P(l / 2, -w / 2), P(l / 2, w / 2), P(-l / 2, w / 2)]
        # the corners are pushed out a metre along the folds, so the pieces cover a footprint that fills its rectangle
        k = [q + (q - m) / max(np.hypot(*(q - m)), 1e-6) * 1.5 for q, m in zip(k, (a, b, b, a))]
        cut = [[k[0], k[1], b, a], [k[2], k[3], a, b], [k[1], k[2], b], [k[3], k[0], a]]
    else: return [foot]
    out = []
    for q in cut:
        g = shapely.intersection(foot, Polygon(q))
        out += [p for p in shapely.get_parts(g) if p.geom_type == 'Polygon' and p.area > 0.05]
    return out

def mesh(foot, parts, zf):
    """Walls from the ground up to the roof all round the footprint, and the roof itself: each piece lifted to zf(x, n)."""
    V, T, n = [], [], 0; edge = foot.boundary
    for p in parts:
        p = shapely.geometry.polygon.orient(p); rings = [np.asarray(r.coords)[:-1, :2] for r in [p.exterior, *p.interiors]]; xy = np.concatenate(rings)
        t = earcut.triangulate_float64(np.ascontiguousarray(xy), np.cumsum([len(r) for r in rings]).astype('u4')).reshape(-1, 3)
        if not len(t): continue
        z = zf(xy[:, 0], xy[:, 1]); V.append(np.column_stack([xy, z])); T.append(t + n); n += len(xy)
        for r in rings:
            j = np.roll(r, -1, axis=0); mid = (r + j) / 2; on = shapely.distance(shapely.points(mid), edge) < 1e-3
            for a, b in zip(r[on], j[on]):
                za, zb = float(zf(a[:1], a[1:])[0]), float(zf(b[:1], b[1:])[0])
                V.append(np.array([[*a, 0], [*b, 0], [*b, zb], [*a, za]])); T.append(np.array([[0, 1, 2], [0, 2, 3]]) + n); n += 4
    if not V: return np.zeros((0, 3)), np.zeros((0, 3), int)
    # one vertex for each corner, to the nearest 5 cm, as the model of Brussels has them
    v, t = np.concatenate(V), np.concatenate(T); q, back = np.unique(np.round(v / 0.05).astype('i8'), axis=0, return_inverse=True); t = back.reshape(-1)[t]
    return q * 0.05, t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]

def frame(foot):
    """The footprint's bounding rectangle: (middle, unit vector along its length, unit vector across), length, width, and how much of it the footprint fills."""
    r = shapely.minimum_rotated_rectangle(foot)
    if r.geom_type != 'Polygon': return None
    k = np.asarray(r.exterior.coords)[:4, :2]; a, b = k[1] - k[0], k[2] - k[1]; la, lb = np.hypot(*a), np.hypot(*b)
    if la < 0.5 or lb < 0.5: return None
    if la < lb: a, b, la, lb = b, a, lb, la
    return (k.mean(0), a / la, b / lb), float(la), float(lb), foot.area / r.area

def part(c, l, w, ua, ub):
    """The stretch of a rectangle between ua and ub along its first side, as a rectangle of its own with its longer side first."""
    o, du, dv = c; o = o + du * (ua + ub) / 2; l = ub - ua
    return ((o, du, dv), l, w) if l >= w else ((o, dv, -du), w, l)
def local(c, x, n): return (x - c[0][0]) * c[1][0] + (n - c[0][1]) * c[1][1], (x - c[0][0]) * c[2][0] + (n - c[0][1]) * c[2][1]

def split(foot, x, n, h, depth, level):
    """The footprint as the parts that each carry one simple roof: [(part, its rectangle, length, width, (kind, height, rise, error))].
    A house and the extension behind it, two halls side by side, the wings of a school: on the map each is one footprint.
    It is cut straight across, along either side of its rectangle, where two roofs fit the heights much better than one,
    and each part is looked at again in the same way. level is the height for a part too small to have heights of its own."""
    f = frame(foot)
    if f is None or len(h) < 4: return [(foot, None, 0, 0, ('flat', level, 0.0, 0.0))] if f is not None else []
    c, l, w, fill = f; u, v = local(c, x, n); one = fit(u, v, h, l, w, fill > 0.6 and w > 3.5)
    if depth and len(h) >= 24 and l > 7 and one[3] / len(h) > 0.2:
        best, bar = None, one[3] * 0.55
        for axis, (q, ext, cr, cl, cw) in enumerate(((u, l, c, l, w), (v, w, (c[0], c[2], -c[1]), w, l))):
            if ext <= 7: continue
            for cut in np.arange(-ext / 2 + 3, ext / 2 - 2.99, max(1.0, ext / 24)):
                m = q < cut
                if m.sum() < 8 or (~m).sum() < 8: continue
                e = 0.0
                for mm, ua, ub in ((m, -ext / 2, cut), (~m, cut, ext / 2)):
                    cc, ll, ww = part(cr, cl, cw, ua, ub); e += fit(*local(cc, x[mm], n[mm]), h[mm], ll, ww, ww > 3.5)[3]
                if e < bar: bar, best = e, (q, cut, cr)
        if best:
            q, cut, (o, da, db) = best; P = lambda a, b: o + da * a + db * b; B = l + w + 10; out = []
            for mm, a0, a1 in ((q < cut, -B, cut), (q >= cut, cut, B)):
                for p in shapely.get_parts(shapely.intersection(foot, Polygon([P(a0, -B), P(a1, -B), P(a1, B), P(a0, B)]))):
                    if p.geom_type != 'Polygon' or p.area < 1: continue
                    k = mm & shapely.contains_xy(p.buffer(0.05), x, n); out += split(p, x[k], n[k], h[k], depth - 1, one[1] if one[0] == 'flat' else float(np.percentile(h, 70)))
            if out: return out
    return [(foot, c, l, w, one)]

def roof(foot, x, n, h):
    """The building on this footprint, from the heights h above its ground measured at the points (x, n) inside it: (vertices, triangles, what was built), or None."""
    g = foot.simplify(0.3); g = g if g.geom_type == 'Polygon' and g.is_valid and not g.is_empty else foot
    # ponytail: straight cuts and simple roofs. A round tower, a dormer or a roof that meets another at an angle (a valley)
    # is not made; the measured surface itself as a mesh would be the next step, at many times the triangles.
    plan = split(g, x, n, h, 3, float(np.percentile(h, 70)))
    V, T, n0 = [], [], 0
    for p, c, l, w, (kind, a, s, _) in plan:
        def zf(xx, nn, c=c, l=l, w=w, kind=kind, a=a, s=s): return np.maximum(a + (s * np.clip(basis(kind, *local(c, xx, nn), l, w), 0, 1) if s else 0 * xx), 1.8)
        vt, tt = mesh(p, pieces(kind, p, c, l, w), zf)
        if len(tt): V.append(vt); T.append(tt + n0); n0 += len(vt)
    kinds = [q[4][0] for q in plan]
    return (np.concatenate(V), np.concatenate(T), '+'.join(kinds) if len(kinds) < 3 else f'{len(kinds)} parts') if V else None

if '--check' in sys.argv:
    R = np.random.default_rng(1); foot = Polygon([(0, 0), (12, 0), (12, 7), (0, 7)]); gx, gn = [a.ravel() + .5 for a in np.meshgrid(np.arange(12.), np.arange(7.))]
    made = {'flat': lambda x, n: 6 + 0 * x, 'gable-along': lambda x, n: 5 + 4 * (1 - np.abs(n - 3.5) / 3.5), 'gable-across': lambda x, n: 5 + 4 * (1 - np.abs(x - 6) / 6),
            'shed-across': lambda x, n: 3 + 3 * n / 7, 'hip': lambda x, n: 5 + 4 * np.minimum(3.5 - np.abs(n - 3.5), 6 - np.abs(x - 6)) / 3.5}
    for want, f in made.items():
        v, t, kind = roof(foot, gx, gn, f(gx, gn) + R.normal(0, .12, len(gx)))
        assert kind == want, (want, kind)
        top = float(f(gx, gn).max()); assert abs(v[:, 2].max() - top) < 0.6, (want, v[:, 2].max(), top)
        assert v[:, 2].min() == 0 and len(t) >= 6, want
        # the roof covers the whole footprint: the faces that are not upright add up to its area seen from above
        A = v[t]; up = np.abs(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0])[:, 2]) / 2; assert abs(up.sum() - foot.area) < 0.5, (want, up.sum())
    L = Polygon([(0, 0), (14, 0), (14, 4), (4, 4), (4, 14), (0, 14)]); x, n = [a.ravel() + .5 for a in np.meshgrid(np.arange(14.), np.arange(14.))]; m = shapely.contains_xy(L, x, n)
    kind = roof(L, x[m], n[m], 5 + 3 * (1 - np.abs(n[m] - 2) / 2).clip(0) * (x[m] > 4) + R.normal(0, .1, int(m.sum())))[2]; assert '+' in kind and 'gable' in kind and 'flat' in kind, kind
    D = Polygon([(0, 0), (6, 0), (6, 16), (0, 16)]); x, n = [a.ravel() + .5 for a in np.meshgrid(np.arange(6.), np.arange(16.))]
    v, t, kind = roof(D, x, n, np.where(n < 9, 6 + 3.5 * (1 - np.abs(n - 4.5) / 4.5), 3.2) + R.normal(0, .12, len(x)))
    assert kind in ('gable-across+flat', 'flat+gable-across', 'gable-along+flat', 'flat+gable-along'), kind
    assert abs(v[:, 2].max() - 9.5) < 0.7, v[:, 2].max()
    print('roofs: the made-up roofs are all recognised and built whole'); sys.exit(0)

import duckdb, requests
from rasterio.io import MemoryFile
from rasterio.warp import transform as reproject
from geo import fwd, inv, TILE, X0, N0, X1, N1

G = sys.argv[1]; SRC, OUT = f'{G}/dhm', f'{G}/model'; os.makedirs(SRC, exist_ok=True)
WCS = 'https://geo.api.vlaanderen.be/DHMV/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId=DHMVII_DSM_1m&format=image/tiff'
H = requests.Session(); H.headers['User-Agent'] = 'open-data-client/1.0'
src = f'{G}/overture/building.parquet'; done = glob.glob(f'{OUT}/*.pkl')
if '--force' not in sys.argv and done and min(map(os.path.getmtime, done)) > max(os.path.getmtime(src), os.path.getmtime(__file__)): log('the roofs are ready:', len(done), 'square kilometres'); sys.exit(0)

_km = {}
def km(kx, ky):
    """The surface heights of one square kilometre of Lambert 72 (kx, ky in km), row 0 in the north; kept in <G>/dhm once fetched."""
    if (kx, ky) not in _km:
        f = f'{SRC}/{kx}_{ky}.npy'
        if not os.path.exists(f):
            for go in range(4):
                try:
                    r = H.get(f'{WCS}&subset=x({kx * 1000},{kx * 1000 + 1000})&subset=y({ky * 1000},{ky * 1000 + 1000})', timeout=120); r.raise_for_status()
                    b = r.content; at = b.find(b'II*\x00')
                    with MemoryFile(b[at:]) as m, m.open() as d: a = d.read(1)
                    if a.shape != (1000, 1000): raise ValueError(f'a square of {a.shape}')
                    break
                except Exception as e:
                    if go == 3: raise SystemExit(f'the height model could not be fetched for square {kx}, {ky}: {e}')
                    time.sleep(3 * (go + 1))
            np.save(f, np.where(a < -1000, np.nan, a).astype('f2')); time.sleep(0.15)
        if len(_km) > 12: _km.pop(next(iter(_km)))
        _km[(kx, ky)] = np.load(f).astype('f4')
    return _km[(kx, ky)]
def surface(x, n):
    """The measured height of the surface at points of the bake's own frame (NaN where there is none)."""
    lon, lat = inv(x, n); e, y = (np.asarray(q) for q in reproject('EPSG:4326', 'EPSG:31370', lon.tolist(), lat.tolist()))
    kx, ky = np.floor(e / 1000).astype(int), np.floor(y / 1000).astype(int); z = np.full(len(e), np.nan, 'f4')
    for a, b in set(zip(kx.tolist(), ky.tolist())):
        m = (kx == a) & (ky == b); z[m] = km(a, b)[np.clip((b * 1000 + 1000 - y[m]).astype(int), 0, 999), np.clip((e[m] - a * 1000).astype(int), 0, 999)]
    return z

rows = duckdb.connect().execute(f"select wkb from '{src}'").fetchall()
bg = shapely.transform(shapely.from_wkb([bytes(r[0]) for r in rows]), lambda c: np.column_stack(fwd(c[:, 0], c[:, 1])))
feet = [p if p.is_valid else p.buffer(0) for g in bg for p in shapely.get_parts(g) if p.geom_type == 'Polygon' and p.area >= 12]
feet = [p for p in feet if p.geom_type == 'Polygon' and X0 <= p.centroid.x <= X1 and N0 <= p.centroid.y <= N1]
# square by square, so the heights of one square kilometre are read while its buildings are made
feet.sort(key=lambda p: (int(p.centroid.x // 500), int(p.centroid.y // 500)))
log(len(feet), 'footprints')
by_tile = collections.defaultdict(list); count = collections.Counter()
for k, foot in enumerate(feet):
    if k % 5000 == 0 and k: log(k, dict(count))
    x0, n0, x1, n1 = foot.bounds; gx, gn = [a.ravel() for a in np.meshgrid(np.arange(x0 - 5.5, x1 + 6, 1.0), np.arange(n0 - 5.5, n1 + 6, 1.0))]
    # the roof well inside the walls, where a square metre is all roof; the ground from the lowest of what lies round the house
    core = foot.buffer(-0.7); core = foot if core.is_empty or core.area < 8 else core
    inside = shapely.contains_xy(core, gx, gn); around = shapely.contains_xy(foot.buffer(5), gx, gn) & ~shapely.contains_xy(foot.buffer(1.5), gx, gn)
    if inside.sum() < 6 or around.sum() < 6: count['too small'] += 1; continue
    z = surface(gx, gn); zi, za = z[inside], z[around]; ok = ~np.isnan(zi)
    if ok.sum() < 6 or (~np.isnan(za)).sum() < 6: count['no heights'] += 1; continue
    # ponytail: the ground is the tenth lowest part of the surface round the house, which a street or a garden gives.
    # The terrain model (DHMVII_DTM_1m) would be surer for a house closed in on every side, at twice the download.
    h = zi[ok] - float(np.nanpercentile(za, 10))
    if np.percentile(h, 90) < 2.2: count['nothing standing'] += 1; continue
    made = roof(foot, gx[inside][ok], gn[inside][ok], h)
    if made is None: count['no form'] += 1; continue
    v, t, kind = made; count[kind] += 1; c = foot.centroid
    by_tile[(int(c.x // TILE), int(c.y // TILE))].append((foot, v.astype('f4'), t.astype('u4')))
os.makedirs(OUT, exist_ok=True)
for f in glob.glob(f'{OUT}/*.pkl'): os.remove(f)
for (tx, ty), l in by_tile.items(): pickle.dump(l, open(f'{OUT}/{tx}_{ty}.pkl', 'wb'), protocol=4)
log(f'{sum(len(l) for l in by_tile.values())} buildings in {len(by_tile)} square kilometres:', dict(count))

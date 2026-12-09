"""Suggested running loops, laid over real streets and paths.
  loops.py <G> <OUT>     reads <G>/osm/layers.pkl (the bake's street extract) and cities/<CITY>/loops.json,
                         and writes <OUT>/routes/routes.json
A loop is a few places someone local would name, in order; between each two the way is the shortest over the streets
and paths of OpenStreetMap, counting a footpath or cycle path as shorter than it is and a main road as longer, so the
way keeps to the quiet side. Motorways and trunk roads are never used. The length given is the real length of the line.
Nobody has run these to check them: a path can be closed, muddy or private. © OpenStreetMap contributors, ODbL.
  { v, routes: [{ id, name, km, line: [x, n, x, n, ...] in metres east and north of the centre }] }"""
import hashlib, heapq, json, math, os, pickle, sys
import shapely

G, OUT = sys.argv[1:3]
# the loops of the city in use, from its loops.json: places by name as [metres east, metres north] of the centre (read from
# the same extract: squares, bridges and parks), the place every loop is reached from, and each loop as [id, name, [places]]
from geo import CITY_DIR
SPEC = json.load(open(os.path.join(CITY_DIR, 'loops.json'), encoding='utf8')); PLACES = {k: tuple(v) for k, v in SPEC['places'].items()}
START = PLACES[SPEC['start']]; LOOPS = [(id, name, [PLACES[p] for p in via]) for id, name, via in SPEC['loops']]
# how long a metre counts by the kind of way (tools/bake/osm_extract.py ROAD): 0 and 1 are motorways and trunk roads
COST = {2: 2.0, 3: 1.5, 4: 1.25, 5: 1.0, 6: 1.1, 7: 0.9, 8: 0.8, 9: 0.9}
REACH = SPEC.get('reach', 6000)          # how far from the centre streets are taken in, metres

key = lambda x, y: (round(x * 10), round(y * 10)); nodes, nxt = {}, {}
for g, cls, *_ in pickle.load(open(f'{G}/osm/layers.pkl', 'rb'))['road']:
    if cls not in COST: continue
    c = shapely.get_coordinates(g)
    if abs(c[0][0]) > REACH or abs(c[0][1]) > REACH: continue
    for (ax, ay), (bx, by) in zip(c[:-1], c[1:]):
        a, b = key(ax, ay), key(bx, by); d = math.hypot(bx - ax, by - ay)
        if a == b: continue
        nodes[a] = (ax, ay); nodes[b] = (bx, by); nxt.setdefault(a, []).append((b, d, d * COST[cls])); nxt.setdefault(b, []).append((a, d, d * COST[cls]))

def joined(start):
    seen, todo = {start}, [start]
    while todo:
        for b, *_ in nxt[todo.pop()]:
            if b not in seen: seen.add(b); todo.append(b)
    return seen
near = lambda p, among: min(among, key=lambda k: math.hypot(nodes[k][0] - p[0], nodes[k][1] - p[1]))
# only what can be reached on foot from the place the loops start from
MAIN = joined(near(START, nodes))

def way(a, b):
    cost, back, heap = {a: 0.0}, {}, [(0.0, a)]
    while heap:
        c, k = heapq.heappop(heap)
        if k == b: break
        if c > cost[k]: continue
        for j, _, w in nxt[k]:
            if c + w < cost.get(j, 1e18): cost[j] = c + w; back[j] = k; heapq.heappush(heap, (c + w, j))
    out = [b]
    while out[-1] != a: out.append(back[out[-1]])
    return out[::-1]

routes = []
for id, name, places in LOOPS:
    stops = [near(p, MAIN) for p in places]; off = max(math.hypot(nodes[k][0] - p[0], nodes[k][1] - p[1]) for k, p in zip(stops, places))
    ks = [stops[0]]
    for a, b in zip(stops[:-1], stops[1:]):
        for k in way(a, b)[1:]:
            # a place a little off the way makes a there-and-back: it is left out
            if len(ks) > 1 and ks[-2] == k: ks.pop()
            else: ks.append(k)
    line = shapely.LineString([nodes[k] for k in ks]); flat = [round(float(v), 1) for v in shapely.get_coordinates(line.simplify(1.5)).ravel()]
    routes.append({'id': id, 'name': name, 'km': round(line.length / 1000, 1), 'line': flat})
    print(f'{id}: {line.length / 1000:.1f} km, {len(flat) // 2} points, places up to {off:.0f} m from a way')
os.makedirs(f'{OUT}/routes', exist_ok=True); body = json.dumps(routes, ensure_ascii=False, separators=(',', ':'))
open(f'{OUT}/routes/routes.json', 'w', encoding='utf8').write(json.dumps({'v': hashlib.sha256(body.encode()).hexdigest()[:10], 'routes': routes}, ensure_ascii=False, separators=(',', ':')))

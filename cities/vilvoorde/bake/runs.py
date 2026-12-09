"""Your own runs as a layer on the map, from GPX files.
  runs.py <OUT>     reads cities/vilvoorde/runs/*.gpx (and *.gpx.gz, as Strava's export packs them),
                    writes <OUT>/o/runs.json.gz and <OUT>/o/meta.json
  runs.py test      checks the trimming
The engine draws what is listed (web/src/live/overlays.ts). The first and last TRIM metres of every run are left out,
so the line does not point at a front door: the tiles are public once the city is online.
ponytail: this writes o/meta.json whole, as the city's only overlay. A second overlay script means merging the lists."""
import glob, gzip, hashlib, json, os, sys, time
import xml.etree.ElementTree as ET
import numpy as np, shapely
from geo import fwd, CITY_DIR, X0, N0, X1, N1

TRIM = 300          # metres left out at each end
NAME, COLOR = 'Mijn looproutes', '#ff5a3c'

def trim(xy, m=TRIM):
    """The middle of a path: what lies more than m metres along it from either end."""
    if len(xy) < 2: return xy[:0]
    d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(xy, axis=0).T))])
    return xy[(d >= m) & (d <= d[-1] - m)]

def tracks(path):
    """Each track segment of a GPX file as an array of [x, n] in metres from the city's centre."""
    root = ET.parse(gzip.open(path) if path.endswith('.gz') else path).getroot()
    for seg in root.iter():
        if not seg.tag.endswith('}trkseg') and seg.tag != 'trkseg': continue
        ll = np.array([(float(p.get('lon')), float(p.get('lat'))) for p in seg if p.tag.endswith('trkpt')], 'f8')
        if len(ll) >= 2: yield np.column_stack(fwd(ll[:, 0], ll[:, 1]))

def main(out):
    area, lines, files = shapely.box(X0, N0, X1, N1), [], sorted(glob.glob(os.path.join(CITY_DIR, 'runs', '*.gpx')) + glob.glob(os.path.join(CITY_DIR, 'runs', '*.gpx.gz')))
    for f in files:
        try:
            for xy in tracks(f):
                xy = trim(xy)
                if len(xy) < 2: continue
                g = shapely.linestrings(xy)
                if g.intersects(area) and g.length >= 50: lines.append([round(float(v), 1) for v in np.asarray(g.simplify(2).coords).ravel()])
        except Exception as e: print(f'skipped {os.path.basename(f)}: {e}')
    if not lines: print(f'no runs: put .gpx files in {os.path.join(CITY_DIR, "runs")}'); return
    os.makedirs(f'{out}/o', exist_ok=True)
    body = gzip.compress(json.dumps({'lines': lines, 'points': []}, separators=(',', ':')).encode(), 9, mtime=0); open(f'{out}/o/runs.json.gz', 'wb').write(body)
    meta = {'v': hashlib.sha256(body).hexdigest()[:10], 'built': time.strftime('%Y-%m-%d'), 'overlays': [{'id': 'runs', 'name': NAME, 'color': COLOR, 'group': 'Streets'}]}
    json.dump(meta, open(f'{out}/o/meta.json', 'w'), separators=(',', ':'))
    print(f'runs: {len(lines)} lines from {len(files)} files, {sum(len(l) for l in lines) // 2} points, {len(body) >> 10} kB')

def test():
    line = np.column_stack([np.arange(0, 1001, 100.0), np.zeros(11)])          # 1 km, a point every 100 m
    assert trim(line, 300)[:, 0].tolist() == [300, 400, 500, 600, 700], trim(line, 300)
    assert len(trim(line[:5], 300)) == 0                                       # a 400 m run is all ends
    print('ok')

if __name__ == '__main__': test() if sys.argv[1:] == ['test'] else main(sys.argv[1])

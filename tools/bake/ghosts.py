"""Buildings that are gone, as forms the page draws where they stood. Any city that keeps such a list may run it.
  ghosts.py <G> <OUT>     reads cities/<CITY>/ghosts.json and ghosts/<id>.stl, writes <OUT>/ghosts/meta.json and
                          mesh.bin.gz, and a layer with their outlines on the ground in <OUT>/o (run after a city's own
                          overlays step, which writes that list anew)
ghosts.json: { langs, note (how the forms were made, in each language), models: [{ id, at: [lon, lat] of the model's
origin, years: [finished, gone], names, texts, pages (in the order of langs), picture: a file name on Wikimedia Commons
or null }] }. A form is made by hand with Bob (github.com/Bndrwe/bob) from the .pipe beside it:
  bob eval -q --out <id>.stl <id>.pipe        x east, y north, z up, in metres, with z = 0 on the ground
A picture is shown only with its maker and licence, which Wikimedia Commons is asked for here (kept in
<G>/misc/ghost-pictures.json; delete it to ask again). Where that cannot be read the building gets no picture.

mesh.bin: "LBG1", corner count, index count (uint32 each), then corners (float32 x east, y up from the building's own
ground, z south, x and z in metres from the city's centre) and indices (uint32, each building's counted from its own
first corner). meta.json says where each building's part lies (r) and gives its box on the plan and its height (b);
the page stands each on today's ground (web/src/live/ghosts.ts)."""
import gzip, hashlib, html, json, os, re, struct, sys, requests
import numpy as np, shapely
import overlay_list
from geo import CITY_DIR, fwd

def stl(path):
    """The corners and triangles of a binary STL: 80 bytes, a count, then a normal, three corners and two spare bytes each."""
    tri = np.fromfile(path, dtype=[('n', '<f4', 3), ('v', '<f4', (3, 3)), ('a', '<u2')], offset=84)['v'].reshape(-1, 3)
    v, i = np.unique(tri.round(2), axis=0, return_inverse=True); return v.astype('f8'), i.reshape(-1, 3).astype('u4')

def plain(s):
    """A credit as plain words: Commons gives it as a scrap of a web page."""
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', str(s or '')))).strip()[:120]

def credit(file, kept):
    """Who made a picture on Wikimedia Commons and under which licence, or None when that cannot be read."""
    if file not in kept:
        try:
            r = requests.get('https://commons.wikimedia.org/w/api.php', timeout=40, headers={'User-Agent': 'open-data-client/1.0'}, params=dict(action='query', format='json', prop='imageinfo', iiprop='extmetadata', titles='File:' + file))
            e = next(iter(r.json()['query']['pages'].values()))['imageinfo'][0]['extmetadata']; who, lic = plain(e.get('Artist', {}).get('value')), plain(e.get('LicenseShortName', {}).get('value'))
            if not who or re.search(r'unknown|anonym', who, re.I): who = 'maker unknown'   # Commons writes this in several ways, sometimes twice
            kept[file] = f"{who}, {lic} (Wikimedia Commons)" if lic else None
        except Exception: return None
    return kept[file]

def main():
    G, OUT = sys.argv[1:3]; src = f'{CITY_DIR}/ghosts.json'
    if not os.path.exists(src): print('no ghosts.json: this city keeps no list of buildings that are gone'); return
    L = json.load(open(src, encoding='utf8')); K = f'{G}/misc/ghost-pictures.json'; os.makedirs(f'{G}/misc', exist_ok=True); kept = json.load(open(K, encoding='utf8')) if os.path.exists(K) else {}
    P, I, models, outlines = [], [], [], []; nv = ni = 0
    for m in L['models']:
        v, i = stl(f"{CITY_DIR}/ghosts/{m['id']}.stl"); x0, n0 = (float(a) for a in fwd(*m['at']))
        p = np.column_stack([v[:, 0] + x0, v[:, 2], -(v[:, 1] + n0)]).astype('f4'); P.append(p); I.append(i.ravel())
        hull = shapely.MultiPoint(np.column_stack([v[:, 0] + x0, v[:, 1] + n0])).convex_hull; outlines.append([round(float(a), 1) for a in np.asarray(hull.exterior.coords).ravel()])
        pic = m.get('picture') or None; who = credit(pic, kept) if pic else None
        models.append(dict(id=m['id'], n=m['names'], t=m['texts'], u=m.get('pages') or [], y=m['years'], x=round(x0, 1), z=round(-n0, 1),
            b=[round(float(a), 1) for a in (p[:, 0].min(), p[:, 2].min(), p[:, 0].max(), p[:, 2].max(), p[:, 1].max())], r=[nv, len(p), ni, i.size], f=pic if who else None, p=who))
        print(m['id'], len(p), 'corners,', len(i), 'triangles,', round(float(p[:, 1].max()), 1), 'm tall,', 'picture: ' + who if who else 'no picture'); nv += len(p); ni += i.size
    json.dump(kept, open(K, 'w', encoding='utf8'), ensure_ascii=False)
    body = struct.pack('<4sII', b'LBG1', nv, ni) + np.concatenate(P).tobytes() + np.concatenate(I).astype('<u4').tobytes()
    v = hashlib.sha256(body + json.dumps(models, sort_keys=True).encode()).hexdigest()[:10]
    os.makedirs(f'{OUT}/ghosts', exist_ok=True); open(f'{OUT}/ghosts/mesh.bin.gz', 'wb').write(gzip.compress(body, 9, mtime=0))
    json.dump(dict(v=v, langs=L['langs'], note=L.get('note') or [], models=models), open(f'{OUT}/ghosts/meta.json', 'w', encoding='utf8'), separators=(',', ':'), ensure_ascii=False)
    # their outlines on the ground are a layer like any other; the page draws the forms while that layer is on
    overlay_list.add(OUT, [(dict(id='ghosts', name=L.get('layer') or 'Buildings that are gone', color='#cfe6ff', group='Under the city', note=L.get('credit') or ''), {'lines': outlines, 'points': []})])
    print(len(models), 'buildings that are gone,', len(body) >> 10, 'kB | version', v)

assert plain('<a href="x">Jean  Dupont</a> &amp; fils') == 'Jean Dupont & fils'
if __name__ == '__main__': main()

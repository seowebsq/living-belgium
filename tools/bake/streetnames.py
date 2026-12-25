"""Who or what the streets are named after, baked beside the tiles. Any city may run it after its bake.
  streetnames.py <G> <OUT>     reads <G>/osm/region.osm.pbf, writes <OUT>/names/streets.json.gz and three layers in <OUT>/o
OpenStreetMap says which Wikidata item a street's name honours (name:etymology:wikidata, on the street or on the
relation that gathers its stretches; © OpenStreetMap contributors, ODbL), so a street nobody has tagged says nothing
here. Wikidata (CC0) gives the item's name, a line about it, the years of a life and its Wikipedia articles, in the
city's languages and English. What Wikidata answered is kept in <G>/misc/etymology.json; delete it to ask again.
  streets.json   { v, streets: { street name: [Q, ...] }, items: { Q: { n: {lang: name}, d: {lang: line}, g: 'f'|'m'|'',
                 y: [born, died], w: {lang: article address} } } }, read by the street's card (web/src/ui/app.ts)
  o/named-f, named-m, named-x   the same streets as lines: named after a woman, a man, anything else (overlays.ts).
                 Run after a city's own overlays step, which writes o/meta.json anew."""
import gzip, hashlib, json, os, sys, time, osmium, requests
import overlay_list
import numpy as np, shapely
from geo import CITY, fwd, X0, N0, X1, N1

G, OUT = sys.argv[1:3]; AREA = shapely.box(X0, N0, X1, N1)
LANGS = list(dict.fromkeys([*CITY.get('languages', {}), 'en']))
FEMALE, MALE = {'Q6581072', 'Q1052281'}, {'Q6581097', 'Q2449503'}

def ids(v):
    """The Wikidata ids in a tag's value: one, or several between semicolons."""
    return [q for q in (s.strip() for s in (v or '').split(';')) if q[:1] == 'Q' and q[1:].isdigit()]

def year(claims, p):
    """The year of a date claim, or None. Wikidata writes +1850-00-00T00:00:00Z, and -0044-... before our era."""
    try: t = claims[p][0]['mainsnak']['datavalue']['value']['time']; return int(t[0] + t[1:].split('-')[0])
    except (KeyError, IndexError, ValueError): return None

def item(e):
    """What is kept of one Wikidata entity."""
    c = e.get('claims', {}); q = lambda p: {s['mainsnak'].get('datavalue', {}).get('value', {}).get('id') for s in c.get(p, [])}
    g = 'f' if q('P21') & FEMALE else 'm' if q('P21') & MALE else ''
    out = {'n': {l: e['labels'][l]['value'] for l in LANGS if l in e.get('labels', {})}, 'd': {l: e['descriptions'][l]['value'] for l in LANGS if l in e.get('descriptions', {})}, 'g': g if 'Q5' in q('P31') else '',
           'w': {l: e['sitelinks'][l + 'wiki']['url'] for l in LANGS if l + 'wiki' in e.get('sitelinks', {})}}
    y = [year(c, 'P569'), year(c, 'P570')]
    if y[0] is not None or y[1] is not None: out['y'] = y
    return out

def main():
    streets, lines = {}, {}
    # a street is often mapped as a relation of its stretches, and the tag is then on the relation (Brussels does this):
    # those are read first, so each stretch knows what its street says
    rel = {}
    for o in osmium.FileProcessor(f'{G}/osm/region.osm.pbf', osmium.osm.RELATION).with_filter(osmium.filter.KeyFilter('name:etymology:wikidata')):
        qs = ids(o.tags.get('name:etymology:wikidata'))
        for m in o.members if qs else []:
            if m.type == 'w': rel[m.ref] = (o.tags.get('name'), qs)
    for o in osmium.FileProcessor(f'{G}/osm/region.osm.pbf').with_locations().with_filter(osmium.filter.KeyFilter('highway')):
        if not o.is_way(): continue
        t = o.tags; r = rel.get(o.id, (None, None)); name, qs = t.get('name') or r[0], ids(t.get('name:etymology:wikidata')) or r[1]
        if not name or not qs: continue
        pts = [(n.lon, n.lat) for n in o.nodes if n.location.valid()]
        if len(pts) < 2: continue
        a = np.array(pts, 'f8'); g = shapely.linestrings(np.column_stack(fwd(a[:, 0], a[:, 1]))).intersection(AREA)
        if g.is_empty: continue
        streets.setdefault(name, qs)
        for part in getattr(g, 'geoms', [g]):
            if part.geom_type == 'LineString': lines.setdefault(name, []).append([round(float(v), 1) for v in np.asarray(part.coords).ravel()])

    P = f'{G}/misc/etymology.json'; os.makedirs(f'{G}/misc', exist_ok=True)
    kept = json.load(open(P, encoding='utf8')) if os.path.exists(P) else {}
    want = sorted({q for qs in streets.values() for q in qs} - kept.keys()); H = requests.Session(); H.headers['User-Agent'] = 'open-data-client/1.0'
    for i in range(0, len(want), 50):
        for tries in range(6):  # Wikidata asks a busy client to wait, and says how long
            r = H.get('https://www.wikidata.org/w/api.php', timeout=60, params=dict(action='wbgetentities', format='json', ids='|'.join(want[i:i + 50]), props='labels|descriptions|claims|sitelinks/urls', languages='|'.join(LANGS), sitefilter='|'.join(l + 'wiki' for l in LANGS)))
            if r.status_code != 429: break
            time.sleep(min(120, int(r.headers.get('Retry-After') or 0) or 20 * (tries + 1)))
        r.raise_for_status()
        for q, e in r.json().get('entities', {}).items():
            if 'missing' not in e: kept[q] = item(e)
        json.dump(kept, open(P, 'w', encoding='utf8'), ensure_ascii=False); time.sleep(1)

    # a street is kept when at least one of its items has a name; a redirected or deleted item is dropped
    streets = {n: [q for q in qs if kept.get(q, {}).get('n')] for n, qs in streets.items()}; streets = {n: qs for n, qs in sorted(streets.items()) if qs}
    items = {q: kept[q] for q in sorted({q for qs in streets.values() for q in qs})}
    v = hashlib.sha256(json.dumps([streets, items], sort_keys=True).encode()).hexdigest()[:10]
    os.makedirs(f'{OUT}/names', exist_ok=True)
    open(f'{OUT}/names/streets.json.gz', 'wb').write(gzip.compress(json.dumps(dict(v=v, streets=streets, items=items), separators=(',', ':'), ensure_ascii=False).encode(), 9, mtime=0))

    # the layers: a street goes by its first item. Names are Dutch like the other layers'; other languages are in city.json.
    LAYERS = [('named-f', 'Straten genoemd naar een vrouw', '#d58cff', 'f'), ('named-m', 'Straten genoemd naar een man', '#f2c14e', 'm'), ('named-x', 'Straten genoemd naar iets anders', '#7fd1ae', '')]
    out = []
    for id, name, color, g in LAYERS:
        ln = [l for n, qs in streets.items() if items[qs[0]]['g'] == g for l in lines[n]]
        if ln: out.append((dict(id=id, name=name, color=color, group='Streets', note='OpenStreetMap, Wikidata'), {'lines': ln, 'points': []})); print(id, len(ln), 'lines')
    overlay_list.add(OUT, out)
    print(len(streets), 'streets named after', len(items), 'things |', sum(1 for i in items.values() if i['g'] == 'f'), 'women,', sum(1 for i in items.values() if i['g'] == 'm'), 'men | version', v)

def demo():
    assert ids('Q42; Q5;x;Qab') == ['Q42', 'Q5'] and ids(None) == []
    assert year({'P569': [{'mainsnak': {'datavalue': {'value': {'time': '+1850-00-00T00:00:00Z'}}}}]}, 'P569') == 1850
    assert year({'P569': [{'mainsnak': {'datavalue': {'value': {'time': '-0044-03-15T00:00:00Z'}}}}]}, 'P569') == -44 and year({}, 'P569') is None

demo()
if __name__ == '__main__': main()

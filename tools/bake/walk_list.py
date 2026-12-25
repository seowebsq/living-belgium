"""The buildings a heritage walk may call at, <OUT>/walk/heritage.json.gz, for a city's step that has such a list
(web/src/live/walk.ts lays a loop past the ones round a spot the visitor picks).
  { v, credit, langs, places: [[x, n, names, lines, pages, picture], ...] }: metres east and north of the centre; a name,
  a line about the building and a page to read on, each as a list in the order of `langs`; the address of a picture or null."""
import gzip, hashlib, json, os

def write(OUT, credit, langs, places):
    places = sorted(places, key=lambda p: (p[0], p[1])); v = hashlib.sha256(json.dumps(places, sort_keys=True).encode()).hexdigest()[:10]
    os.makedirs(f'{OUT}/walk', exist_ok=True); body = gzip.compress(json.dumps(dict(v=v, credit=credit, langs=langs, places=places), separators=(',', ':'), ensure_ascii=False).encode(), 9, mtime=0)
    open(f'{OUT}/walk/heritage.json.gz', 'wb').write(body); print(len(places), 'buildings for a heritage walk,', len(body) >> 10, 'kB | version', v)

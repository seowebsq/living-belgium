"""The protected monuments and the established architectural heritage round Vilvoorde, for the heritage walk.
  heritage.py <G> <OUT>     reads <G>/misc/erfgoed-bes_monument.json and erfgoed-vast_be.json, writes <OUT>/walk/heritage.json.gz
Onroerend Erfgoed's designations (agentschap Onroerend Erfgoed, through MercatorNet; free open data licence of Flanders),
the same the building cards read: each by its name, what kind of designation it is, where it stands and its page in
the inventory. A building that is both a monument and established heritage is kept once, as the monument. No pictures:
the inventory's photographs are under mixed licences, asked one by one when a card is opened, not here.
bake.sh fetches the two files (the address is there) when they are missing."""
import json, os, sys
import numpy as np, shapely
import walk_list
from geo import fwd, X0, N0, X1, N1

G, OUT = sys.argv[1:3]

def main():
    out, seen = [], set()
    for layer in ('bes_monument', 'vast_be'):  # monuments first, so they win where both name a building
        p = f'{G}/misc/erfgoed-{layer}.json'
        if not os.path.exists(p): print('not fetched:', layer); continue
        for f in json.load(open(p, encoding='utf8'))['features']:
            q, g = f['properties'], f.get('geometry'); name = str(q.get('naam') or '').strip()
            if not g or not name or q.get('geld_einde'): continue
            c = shapely.geometry.shape(g).representative_point(); x, n = (float(v) for v in fwd(c.x, c.y)); key = (name, round(x / 30), round(n / 30))
            if key in seen or not (X0 <= x <= X1 and N0 <= n <= N1): continue
            seen.add(key); kind = str(q.get('type_naam') or '').strip(); where = str(q.get('locatie') or '').strip(); url = str(q.get('url') or '')
            out.append([round(x, 1), round(n, 1), [name], [' '.join(s.rstrip('.') + '.' for s in (kind[:1].upper() + kind[1:], where) if s)], [url if url.startswith('https://inventaris.onroerenderfgoed.be/') else ''], None])
    walk_list.write(OUT, 'agentschap Onroerend Erfgoed (gratis open data licentie Vlaanderen)', ['nl'], out)

if __name__ == '__main__': main()

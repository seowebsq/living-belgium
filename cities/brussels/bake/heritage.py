"""The named buildings of the Region's inventory of the architectural heritage, for the heritage walk.
  heritage.py <G> <OUT>     reads <G>/misc/irismonument.json, writes <OUT>/walk/heritage.json.gz (tools/bake/walk_list.py)
urban.brussels's inventory (Irismonument; CC BY per the Region's catalogue, metadata.datastore.brussels): of its 40,000
buildings the quarter that has a name of its own, a church, a school, a house people call something. Kept of each: the
name, its kind, style and year, who built it, the street, its page in the inventory and the address of its first picture.
bake.sh fetches the file (the address is there) when it is missing."""
import json, sys
import numpy as np
import walk_list
from geo import fwd, X0, N0, X1, N1

G, OUT = sys.argv[1:3]; PICS = 'https://monument.heritage.brussels/medias/buildings/'

def line(p, l):
    """One sentence about a building in a language: "Kantoorgebouw, neobarok, 1958. Jean ROMBAUX. Magdalenasteenweg 63." """
    L = l.upper(); s = lambda k: str(p.get(k) or '').strip()
    what = ', '.join(x for x in (s('TYPO_' + L), s('STYLE_' + L).lower(), s('BULT')) if x)
    return ' '.join(x.rstrip('.') + '.' for x in (what[:1].upper() + what[1:], s('INTERVENANTS'), f"{s('STREET_' + L)} {s('NUMBER')}".strip()) if x.strip('. '))

def main():
    out = []
    for f in json.load(open(f'{G}/misc/irismonument.json', encoding='utf8'))['features']:
        p, g = f['properties'], f.get('geometry'); names = [str(p.get('NOM_NL') or '').strip(), str(p.get('NOM_FR') or '').strip()]
        if not g or g['type'] != 'Point' or not any(names): continue
        x, n = (float(v) for v in fwd(*g['coordinates'][:2]))
        if not (X0 <= x <= X1 and N0 <= n <= N1): continue
        pic = str(p.get('FIRSTIMAGE') or '')
        out.append([round(x, 1), round(n, 1), [names[0] or names[1], names[1] or names[0]], [line(p, 'nl'), line(p, 'fr')], [str(p.get('URL_NL') or ''), str(p.get('URL_FR') or '')], pic if pic.startswith(PICS) and '..' not in pic else None])
    walk_list.write(OUT, 'urban.brussels, Inventaris van het bouwkundig erfgoed (CC BY 4.0)', ['nl', 'fr'], out)

assert line({'TYPO_NL': 'kantoorgebouw', 'STYLE_NL': 'Neobarok', 'BULT': '1958', 'INTERVENANTS': 'Jean ROMBAUX (1958-1959)', 'STREET_NL': 'Magdalenasteenweg', 'NUMBER': '63'}, 'nl') == 'Kantoorgebouw, neobarok, 1958. Jean ROMBAUX (1958-1959). Magdalenasteenweg 63.'
assert line({'STREET_FR': 'Rue Haute'}, 'fr') == 'Rue Haute.' and line({}, 'nl') == ''
if __name__ == '__main__': main()

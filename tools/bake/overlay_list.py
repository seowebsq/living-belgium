"""A city's list of overlays, <OUT>/o/meta.json, for a step that adds layers of its own to it (web/src/live/overlays.ts).
A city's own overlays step writes the list anew, so such a step runs after it."""
import gzip, hashlib, json, os, time

def add(OUT, layers):
    """Write each layer's data and put it in the list, in place of an earlier one of the same id.
    layers: [(info, data)], info as the list holds it (id, name, color, group, note), data what the engine draws."""
    os.makedirs(f'{OUT}/o', exist_ok=True); M = f'{OUT}/o/meta.json'; mine = {i['id'] for i, _ in layers}
    meta = [l for l in (json.load(open(M, encoding='utf8'))['overlays'] if os.path.exists(M) else []) if l['id'] not in mine]
    for info, data in layers:
        open(f"{OUT}/o/{info['id']}.json.gz", 'wb').write(gzip.compress(json.dumps(data, separators=(',', ':')).encode(), 9, mtime=0)); meta.append(info)
    H = hashlib.sha256()
    for l in meta: H.update(open(f"{OUT}/o/{l['id']}.json.gz", 'rb').read())
    json.dump({'v': H.hexdigest()[:10], 'built': time.strftime('%Y-%m-%d'), 'overlays': meta}, open(M, 'w', encoding='utf8'), separators=(',', ':'), ensure_ascii=False)

"""Rebuild the building tiles round a few squares only, without a whole bake: every square of the far tiles (4 km) that
the named squares are part of, and those far tiles.
  rebake.py <G> <OUT> <tx>_<ty> ...     with CITY set and tools/bake on PYTHONPATH
Then pack and date them as the city's bake.sh does: tools/bake/codec.py <OUT>, and its years step if it has one."""
import sys, time
t0 = time.time(); far = sorted({(int(a.split('_')[0]) // 4, int(a.split('_')[1]) // 4) for a in sys.argv[3:]}); sys.argv = sys.argv[:3]
import bake
print('loaded in %.0f s' % (time.time() - t0), flush=True)
for fx, fy in far:
    B = bake.BMesh(); ox, on = fx * 4000 + 2000, fy * 4000 + 2000
    for tx in range(max(fx * 4, bake.TX0), min(fx * 4 + 3, bake.TX1) + 1):
        for ty in range(max(fy * 4, bake.TY0), min(fy * 4 + 3, bake.TY1) + 1):
            for v, z0, sty, r, i, top, a, tint in bake.building_tile(tx, ty)[6]: B.add(v, z0, sty, r, i, top, ox, on, tint)
    if B.n: bake.write(f'{bake.OUT}/l/{fx}_{fy}.bin', {}, B.secs())
    print('far tile', fx, fy, B.n, 'corners, %.0f s' % (time.time() - t0), flush=True)

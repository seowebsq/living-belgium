#!/bin/sh
# The worldwide recipe: any place from OpenStreetMap, Overture Maps and open elevation tiles.
# Run through `npm run bake` (tools/bake.sh), which sets CITY, ROOT, G (downloads) and OUT (tiles).
# Needs: uv (or python3.12 + pip), curl, 1 to 2 GB of disk, about 4 GB of memory, 5 to 15 minutes.
# cities/<CITY>/bake.json must name an OpenStreetMap extract that covers the place:
#   { "osm": "https://download.geofabrik.de/north-america/us/washington-latest.osm.pbf", "gtfs": ["https://.../gtfs.zip"] }
set -e
: "${ROOT:?run this with: npm run bake}"; cd "$ROOT"; B=tools/bake; C=cities/$CITY
mkdir -p "$G/osm" "$G/overture" "$G/ras" "$G/misc" "$OUT" "$ROOT/data"
V=$ROOT/.geo/venv-world
# on Windows a virtual environment keeps python in Scripts, not in bin
pybin() { if [ -d "$V/Scripts" ]; then echo "$V/Scripts/python"; else echo "$V/bin/python"; fi; }
[ -x "$(pybin)" ] || { uv venv -q --python 3.12 "$V"; uv pip install -q --python "$V" -r $B/requirements.txt; }
PY=$(pybin)
[ -f "$C/bake.json" ] || { echo "$C/bake.json is missing: it names the OpenStreetMap extract to build from (see docs/NEW_CITY.md)"; exit 1; }
# python on Windows ends its lines with a carriage return, which curl will not take in an address
cfg() { "$PY" -c "import json,sys; v=json.load(open('$C/bake.json')).get(sys.argv[1]); print('\n'.join(v) if isinstance(v,list) else (v or ''))" "$1" | tr -d '\r'; }
get() { [ -s "$2" ] || { echo "downloading $1"; curl -fSL --retry 3 -o "$2.part" "$1" && mv "$2.part" "$2"; }; }
OSM=$(cfg osm); [ -n "$OSM" ] || { echo "$C/bake.json needs \"osm\": the address of an .osm.pbf extract that covers the place (download.geofabrik.de lists them)"; exit 1; }
get "$OSM" "$G/osm/region.osm.pbf"
i=0; cfg gtfs | while read -r u; do [ -n "$u" ] || continue; get "$u" "$G/misc/gtfs_$i.zip" || echo "could not fetch $u; its lines will be missing"; i=$((i + 1)); done
[ -s "$G/overture/water.parquet" ] || "$PY" $B/fetch_overture.py "$G/overture"
[ -s "$G/osm/layers.pkl" ] || "$PY" $B/osm_extract.py "$G/osm/region.osm.pbf" "$G/osm/layers.pkl"
[ -s "$G/ras/dtm10f.npy" ] || "$PY" $B/fill_dtm.py "$G/ras"
# a city may have a step of its own before the tiles are made, such as fetching a measured model of its buildings into
# $G/model (bake.py builds from one where it finds it): PREBAKE names the scripts, each run with $G
for p in $PREBAKE; do "$PY" "$p" "$G"; done
"$PY" $B/bake.py "$G" "$OUT"
"$PY" $B/shore.py "$G" "$OUT"
"$PY" $B/shapes.py "$G" "$OUT"
"$PY" $B/codec.py "$OUT"
echo "$CITY baked into $OUT"

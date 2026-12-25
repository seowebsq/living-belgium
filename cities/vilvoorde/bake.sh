#!/bin/sh
# Vilvoorde's recipe: the worldwide bake, then the city's own layers. Run through `npm run bake`.
set -e
# De Lijn's timetable, so its bus lines are drawn and buses keep to them. It wants a key the worldwide bake cannot send,
# so it is fetched here to where that bake looks for it. The key (DELIJN_STATIC_KEY, from the environment or .env) is
# given to curl on its standard input, not on its command line. Remove the file to fetch a newer timetable.
Z="$G/misc/gtfs_0.zip"; mkdir -p "$G/misc"
if [ ! -s "$Z" ]; then
  KEY=${DELIJN_STATIC_KEY:-$(sed -n 's/^DELIJN_STATIC_KEY=//p' "$ROOT/.env" 2>/dev/null | tr -d "\r\"'")}
  if [ -n "$KEY" ]; then
    echo "downloading De Lijn's timetable (about 180 MB)"
    printf 'header = "Ocp-Apim-Subscription-Key: %s"\n' "$KEY" | curl -fSL --retry 3 -K - -o "$Z.part" https://api.delijn.be/gtfs/static/v3/gtfs_transit.zip && mv "$Z.part" "$Z" || { rm -f "$Z.part"; echo "De Lijn's timetable could not be fetched: bus lines will be missing"; }
  else echo "no DELIJN_STATIC_KEY: bus lines are not drawn"; fi
fi
# the roofs as they were measured from the air (Digitaal Hoogtemodel Vlaanderen II), fitted to the map's footprints just
# before the tiles are built: about 350 MB the first time, kept in $G/dhm. Where there are no heights the map's boxes stay.
PREBAKE="cities/vilvoorde/bake/roofs.py" sh tools/bake/world.sh
# the python the worldwide bake set up: in Scripts on Windows, in bin elsewhere
PY=$ROOT/.geo/venv-world/bin/python; [ -d "$ROOT/.geo/venv-world/Scripts" ] && PY=$ROOT/.geo/venv-world/Scripts/python
"$PY" "cities/$CITY/bake/runs.py" "$OUT"
# the railway as a network, so trains are placed on the rails (adapters/transit/nmbs.ts)
"$PY" "cities/$CITY/bake/rails.py" "$G" "$OUT"
# running loops laid over the streets and paths (listed under Plaatsen)
"$PY" "cities/$CITY/bake/loops.py" "$G" "$OUT"
# maps and air photographs of earlier years, laid under the city from the time panel
"$PY" "cities/$CITY/bake/pastmaps.py" "$OUT"
# who or what the streets are named after, for a street's card and as three layers
"$PY" tools/bake/streetnames.py "$G" "$OUT"
# café terraces and how high the roofs stand round each, for "terraces in the sun"
"$PY" tools/bake/terraces.py "$G" "$OUT"
# the protected monuments and established heritage inside the bounds (Onroerend Erfgoed), for the heritage walk
B=$("$PY" -c "from geo import S, W, N, E; print(f'{W},{S},{E},{N}')")
for L in bes_monument vast_be; do
  [ -s "$G/misc/erfgoed-$L.json" ] || curl -fsSL --retry 3 -o "$G/misc/erfgoed-$L.json" "https://www.mercator.vlaanderen.be/raadpleegdienstenmercatorpubliek/wfs?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&typeNames=ps:ps_$L&srsName=EPSG:4326&CQL_FILTER=BBOX(geom,$B,'EPSG:4326')" || echo "could not fetch $L"
done
"$PY" "cities/$CITY/bake/heritage.py" "$G" "$OUT"

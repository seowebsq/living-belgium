#!/bin/sh
# Brussels's recipe: the worldwide bake, then the city's own layers. Run through `npm run bake`.
set -e
# De Lijn's timetable, for the bus lines that run into Brussels. It wants a key the worldwide bake cannot send, so it is
# fetched here to where that bake looks for it (DELIJN_STATIC_KEY, from the environment or .env, given to curl on its
# standard input), under a name the worldwide bake does not use: that one fetches the MIVB's timetable from bake.json,
# for the metro, tram and bus lines. Remove a file to fetch a newer timetable.
Z="$G/misc/gtfs_9.zip"; mkdir -p "$G/misc"
if [ ! -s "$Z" ]; then
  KEY=${DELIJN_STATIC_KEY:-$(sed -n 's/^DELIJN_STATIC_KEY=//p' "$ROOT/.env" 2>/dev/null | tr -d "\r\"'")}
  if [ -n "$KEY" ]; then
    echo "downloading De Lijn's timetable (about 180 MB)"
    printf 'header = "Ocp-Apim-Subscription-Key: %s"\n' "$KEY" | curl -fSL --retry 3 -K - -o "$Z.part" https://api.delijn.be/gtfs/static/v3/gtfs_transit.zip && mv "$Z.part" "$Z" || { rm -f "$Z.part"; echo "De Lijn's timetable could not be fetched: its bus lines will be missing"; }
  else echo "no DELIJN_STATIC_KEY: De Lijn's bus lines are not drawn"; fi
fi
# the Region's own model of every building, walls and roofs (UrbIS 3D, CC0), fetched and made ready just before the
# tiles are built: 470 MB the first time, kept in $G/urbis. Outside the Region the map's buildings stay. Then the
# landmarks drawn by hand (cities/brussels/landmarks), each in place of its solid in that model.
PREBAKE="cities/brussels/bake/urbis3d.py cities/brussels/bake/landmarks.py cities/brussels/bake/trees.py" sh tools/bake/world.sh
# the python the worldwide bake set up: in Scripts on Windows, in bin elsewhere
PY=$ROOT/.geo/venv-world/bin/python; [ -d "$ROOT/.geo/venv-world/Scripts" ] && PY=$ROOT/.geo/venv-world/Scripts/python
# the railway as a network, so trains are placed on the rails: the same step Vilvoorde uses, round this city's centre
"$PY" cities/vilvoorde/bake/rails.py "$G" "$OUT"
# where the metro and the trams run underground, so those vehicles go under the streets
"$PY" cities/brussels/bake/tunnels.py "$G" "$OUT"
# running loops laid over the streets and paths, between the places in loops.json
"$PY" cities/vilvoorde/bake/loops.py "$G" "$OUT"
# maps and air photographs of earlier years, to lay under today's buildings: Vilvoorde's list, served by Digitaal Vlaanderen,
# which covers Brussels too. Left out: the Atlas der Buurtwegen and the Popp map, which are blank over the Region.
"$PY" cities/vilvoorde/bake/pastmaps.py "$OUT" abw,popp
# what lies under the city: covered rivers, the walls, tunnels, power lines and pipelines, as layers that are off until asked for
"$PY" cities/brussels/bake/overlays.py "$G" "$OUT"
# the year each building was built, from Brussel Vroeger's public files, and then a year for every vertex of the tiles
# (Boston's step, with these records): the slider "the city in a year". The files are kept in $G/years once fetched.
npx tsx cities/brussels/bake/building_years.ts "$G" "$OUT"
npx tsx cities/boston/bake/years.ts "$OUT" --records "$G/years/r"

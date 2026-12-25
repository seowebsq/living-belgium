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
# The Region's own air photographs, 1930 to 1996 (Bruciel), would join that list with the line below. It is left out
# until they have been seen working: on 25 December 2026 the Region's picture server answered 503 to every request.
# "$PY" cities/brussels/bake/airphotos.py "$OUT"
# what lies under the city: covered rivers, the walls, tunnels, power lines and pipelines, as layers that are off until asked for
"$PY" cities/brussels/bake/overlays.py "$G" "$OUT"
# Brussels that is gone, from the Region's own drawings (Bruciel, CC BY 4.0): the trams of 1953 with lights along the old
# routes, the two city walls and their gates, the Senne before it was vaulted over, the blocks taken for the Junction
mkdir -p "$G/misc/bruciel"
for L in TramMetro_1953 Historique_Premiere_enceinte Historique_Portes_premiere_enceinte Historique_Deuxieme_enceinte Historique_Portes_deuxieme_enceinte Historique_La_Senne_vers_1860 Historique_Expropriation_Jonction_Nord_Midi; do
  [ -s "$G/misc/bruciel/$L.json" ] || curl -fsSL --retry 3 -o "$G/misc/bruciel/$L.json" "https://gis.urban.brussels/geoserver/BRUCIEL/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=BRUCIEL:$L&outputFormat=application/json&srsName=EPSG:4326" || echo "could not fetch $L: its layer will be missing"
done
"$PY" cities/brussels/bake/bruciel.py "$G" "$OUT"
# the named buildings of the Region's inventory of the architectural heritage (Irismonument, CC BY), for the heritage walk
I="$G/misc/irismonument.json"
[ -s "$I" ] || curl -fsSL --retry 3 -o "$I" "https://gis.urban.brussels/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=URBAN_DCH_IBH:Irismonument_inventory&outputFormat=application/json&srsName=EPSG:4326&propertyName=NOM_NL,NOM_FR,URL_NL,URL_FR,STREET_NL,STREET_FR,NUMBER,TYPO_NL,TYPO_FR,STYLE_NL,STYLE_FR,BULT,INTERVENANTS,FIRSTIMAGE,GEOMETRY" || echo "the inventory could not be fetched: no heritage walk"
[ -s "$I" ] && "$PY" cities/brussels/bake/heritage.py "$G" "$OUT"
# café terraces and how high the roofs stand round each, for "terraces in the sun"
"$PY" tools/bake/terraces.py "$G" "$OUT"
# buildings that are gone, drawn by hand (cities/brussels/ghosts.json and ghosts/): their forms, and their outlines as a layer
"$PY" tools/bake/ghosts.py "$G" "$OUT"
# who or what the streets are named after, for a street's card and as three layers; after the overlays, whose list it adds to
"$PY" tools/bake/streetnames.py "$G" "$OUT"
# the memorial stones in the pavements, as a list in the city's own folder (city.json feeds)
"$PY" cities/brussels/bake/memorials.py "$G"
# the year each building was built, from Brussel Vroeger's public files, and then a year for every vertex of the tiles
# (Boston's step, with these records): the slider "the city in a year". The files are kept in $G/years once fetched.
npx tsx cities/brussels/bake/building_years.ts "$G" "$OUT"
npx tsx cities/boston/bake/years.ts "$OUT" --records "$G/years/r"

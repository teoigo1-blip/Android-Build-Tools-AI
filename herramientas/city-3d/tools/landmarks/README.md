# Landmarks

There are two kinds of landmarks. Both end up in the database that `bun run landmarks` makes for the app.

- **Chosen by hand**, in `public/projects/landmarks`: an index and one `.bin` file per model. [LANDMARKS.md](../../LANDMARKS.md) names them all.
- **Found in map extracts**, in `data/extracts`: for each extract, a list with one place per line and a `.bin` file with all its models, one after the other. Large countries go on in `france-2`, `france-3` and so on, every 20 MB. That keeps the repository manageable however many models there are.

The tools in this folder write those files, never by hand.

## Discover and generate landmarks in bulk

Set up the local Python environment once, from the project root. The generator also accepts a Python interpreter path in `PYTHON`.

```sh
python3.12 -m venv .tmp/landmark-env
.tmp/landmark-env/bin/python -m pip install osmium==4.4.0 shapely==2.2.0
bun run landmark expand Barcelona Madrid
bun run landmark expand Barcelona Madrid --apply
```

The first command downloads the extracts and counts what it would add. The second one uses the same downloads, writes the new places and models, updates LANDMARKS.md and checks the result. If a check fails, the previous files come back.

A plain name is a city of [BBBike](https://download.bbbike.org/osm/bbbike/), and one with a slash, such as `europe/spain`, a region of [Geofabrik](https://download.geofabrik.de/). Two lists cover what the app has now:

- `--europe` goes through [europe.txt](europe.txt): every country, with the Canary Islands and the European part of Russia. It downloads some 32 GB, one country at a time, and needs 8 GB of memory.
- `--batch` goes through [extracts.txt](extracts.txt): the cities of BBBike on the other continents, several GB.

Everything goes to `.tmp/extracts/`. Files download one at a time and are deleted once read. Only the `.jsonl` ones stay, and they are enough to repeat a run. Both servers are free and shared, so [download responsibly](https://blog.geofabrik.de/index.php/2025/09/10/download-responsibly/): a failed download is not tried again until you run the command again, which only asks for what is missing. `--refresh` downloads the current maps.

- It looks for named buildings, squares, parks, museums, castles, ruins, stadiums, stations, bridges and similar places with a Wikipedia article, a Wikidata entry or a heritage listing. Places drawn as a single point need the article. Names in English and Spanish are used when the map has them, and the local ones otherwise. The city comes from the address, the administrative boundary or the nearest town, so check it near borders.
- The places with names in more languages go first, here and in the search. `--limit` keeps only the first ones of each extract.
- It only adds. Places that are already there keep their ID and their model, and those with a known OpenStreetMap or Wikidata ID, the same name in the same city or almost the same position are skipped. Running it twice adds nothing.
- A building needs enough detail in the map for a model of at least 32 triangles. The other places only have a view. The checks cover sizes, colours and geometry, but not whether a model is a good likeness, so look at some of them before publishing.

`bun run landmarks:million` checks that the app would cope with far more. It needs 5 GB of disk for a while.

## Add a place without a model

The catalogue includes parks, squares, markets and streets. Use step 1 below and stop there when the regular 3D map is enough. Pick a point that frames the scene well. For a wider view, set the place's `size` in `views.json` before adding it. For open spaces, an empty array under the new place number in `sites.json` prevents a future rebuild from selecting a nearby building.

## Choose a landmark

`bun run landmark audit` lists the ones that most need work and writes the whole list to `.tmp/landmark-audit.md`. It compares each shape with its height in Wikidata and with how well known the place is. Treat it as a hint: Wikidata has mistakes, and a plain shape is right for a plain building.

## Add or improve a model

You only need Bun and the dependencies of the project. Run these commands from the root of the repository.

1. Find the ID of the landmark. If it isn't there, add the place, with its name in English and Spanish and its city in Spanish:

   ```sh
   bun run landmark find "eiffel"
   bun run landmark add "Eiffel Tower" "Torre Eiffel" "París" 48.85826 2.2945
   ```

2. Start the model. This writes a simple house in `tools/landmarks/models/<id>.ts`. A place found in a map extract moves to the list of those chosen by hand. Skip this step if the landmark is already modelled by us.

   ```sh
   bun run landmark new <id>
   ```

3. Edit that file and draw it from four sides in `.tmp/<id>.png`. Faces in magenta are turned the wrong way round. Repeat until you like it.

   ```sh
   bun run landmark preview <id>
   ```

4. Write the files that the app loads, then open the link that the command prints while `bun run dev` is running.

   ```sh
   bun run landmark bake <id>
   ```

5. Run `bun test` and commit the model together with the files that changed. A test checks that each `.bin` matches its code.

### Writing a model

- Units are metres. x goes east, y goes up and z goes south, from the `lat` and `lon` of the model.
- [`model.ts`](model.ts) has the shapes, such as boxes, domes, arcades and beams. [`landmark.ts`](landmark.ts) explains the settings of a model.
- `mask` is the outline on the ground where the buildings of the map are taken away.
- A place with several buildings can have `more` pieces. Each one stands at its own height on a slope, and `long` ones, such as walls, follow the ground. See [`alhambra.ts`](models/alhambra.ts).
- Outlines taken from OpenStreetMap go in `outlines/<id>.json`, apart from the code, because they have another license. [`plan.ts`](plan.ts) helps to build on them.
- The colour `"glass"` makes panes that follow the style of the scene and shine at night.
- [`washington-monument.ts`](models/washington-monument.ts) is a short example to start from.
- A file can take up to 150 kB. Most need much less.

Use only measurements and references that you have the right to use, and write the shape yourself. Don't convert models from Google Earth, Sketchfab or other sites.

## Improve a landmark built from map data

Fix it in [OpenStreetMap](https://www.openstreetmap.org/): add its height, roof shape, colours or [building parts](https://wiki.openstreetmap.org/wiki/Simple_3D_Buildings). The change arrives here the next time a maintainer rebuilds the files.

## Rebuild the Overture models

This is a job for maintainers. It can change hundreds of files. It does not touch `data/extracts`.

Use Python 3.12 with `numpy`, `pyarrow`, `requests` and `shapely`. Build into a separate directory first and compare it with the published files:

```sh
work=$(mktemp -d)
python3 tools/landmarks/fetch.py "$work"
python3 tools/landmarks/fetch.py "$work" --convert
bun tools/landmarks/bake.ts "$work/input" "$work/output"
```

Without the last argument, the build replaces `public/projects/landmarks`.

The download uses the December 16, 2026 release of Overture and takes 250 m either side of each pin. Releases expire. For a newer [available release](https://stac.overturemaps.org/catalog.json), put its ID after the directory in both Python commands. Use a fresh directory when the list of places changes. Only OpenStreetMap features are converted, and heights supplied by other datasets are discarded.

The published files of places 1–120 also used extra OpenStreetMap tags, such as Wikidata IDs, from local extracts that are not in this repository. Without them, the same commands work but some of those landmarks may lose detail.

- `places.json` is the list of places. `n` never changes, because `sites.json` points to it.
- `sites.json` maps places to selected OSM features (`w` for ways, `r` for relations). Use it where a pin is in a square or where several buildings form one monument. An empty list excludes a misleading match. Without an entry, the build uses Wikidata IDs, names and the position of the pin.
- `views.json` sets the front and the size of the square when the build guesses them wrong.

## License

The models in `models/`, the files made from them and the tools are under the [MIT License](../../LICENSE), except for the outlines that some of them take from `outlines/`.

The geometry built from map data uses © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and [Overture Maps Foundation](https://docs.overturemaps.org/attribution/). That landmark database, the feature selections in `sites.json` and the outlines in `outlines/` are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

# City 3D

Turn a place on the map into a 3D model in your browser. [Try the live demo](https://projects.danimarin.dev/city).

![The Eiffel Tower and the Seine in Snow mode](public/projects/city.jpg)

- Search for any city or landmark on Earth, or pick a spot on the map.
- Explore real terrain with level water, hillside buildings and a solid cutaway base.
- Switch between Snow, Day, Sunset, Night and Blueprint.
- In Night, red light trails follow moving cars around corners.
- Press Play (24h) to see a full day in ten seconds. Stop at any time to restore your style. The light is illustrative.
- Hide the controls with the Cinema button or press `C`. Drag to turn the model or pinch to zoom. Tap, click or press `Esc` to bring the controls back.
- Adjust the area from 250 m to 1.6 km across.
- Choose Share → 3D print · STL to preview and download a solid relief at 80, 120 or 160 mm wide.
- Save a PNG image or download the 3D model as a GLB file.
- Choose Share → Save 24h video to record ten seconds without controls or audio. Keep the tab visible until export finishes. Browsers with WebCodecs save 240 frames as MP4 or WebM, preserving the canvas aspect ratio. Press Stop to cancel.
- Share a link that opens the same place, area and style.

## Print a city

Pick the square on the map, then choose the print width. The preview shows the faces of the actual STL, its dimensions and the approximate map scale. Open the file in your slicer in **millimetres**, with the flat base on the bed. Check the layer preview for thin towers and narrow gaps before printing. For more detail, select a smaller map area or a larger print.

The print has a 2.4 mm base. The exporter samples the terrain, buildings, landmarks and bridge decks on a 0.25 mm grid and engraves roads and water. It fills space below overhangs, including arches and bridges, so everything joins the base. Very fine details can merge or disappear. The highest spires may be thickened. Colours, labels, trees, boats and cars are left out. Changing the light or turning the view leaves the print unchanged.

## Run locally

Use Node.js 22.13 or later and Bun 1.3. From the repository root, run

```sh
bun install --frozen-lockfile
bun run dev
```

Open [localhost:3000/city](http://localhost:3000/city). No API keys or environment variables are required. Search uses [Photon](https://photon.komoot.io/) and map tiles come from OpenFreeMap, so you'll need an internet connection to explore new places.

Run `bun test` for offline regression tests and `bun run lint` to check the code. For a production build, run `bun run build` followed by `bun run start`.

## Deployment

The app runs under `/city`. Forward both `/city` and `/city/*` to the Next.js server on port 3000. Preserve the path and query string, including for `/city/_next/*` and `/city/projects/*`. Use `/city` for health checks. Other paths on the same host can stay with the existing site.

The footer links to `/privacidad` on the same host, outside this app. Serve your privacy policy there, or change the link in [`maker.tsx`](src/components/city-maker/maker.tsx).

### Docker

The [Dockerfile](Dockerfile) builds the app and serves it on port 3000, with a health check on `/city`.

```sh
docker build -t city-3d .
docker run --rm -p 3000:3000 city-3d
```

To enable analytics, add `--build-arg NEXT_PUBLIC_GTM_ID=GTM-...` to the build.

In Coolify, choose the Dockerfile build pack and port 3000. If the domain includes the path, as in `https://example.com/city`, set **Advanced > Proxy > Path prefixes** to **Keep paths as-is**. Coolify removes `/city` by default, and the app would answer 404.

### Security

Every page has a Content Security Policy with a nonce of its own, so do not cache its HTML in a proxy or CDN. The allowed outside services are in [`src/lib/security.ts`](src/lib/security.ts). Set `Strict-Transport-Security` where TLS ends, since it covers the whole host.

Link previews use the CPU: the server draws one at a time and keeps up to 30 waiting. A preview that takes over 8 seconds or fails is replaced by a plain picture with the name and coordinates of the same place, which is not cached. Limit requests per visitor to `/city/projects/card/*` in your proxy or CDN. To report a vulnerability, read the [security policy](SECURITY.md).

### Optional analytics

Leave `NEXT_PUBLIC_GTM_ID` empty to disable analytics and the consent prompt. To enable them, set your public Google Tag Manager container ID in the build environment and rebuild. For local testing, copy [.env.example](.env.example) to `.env.local` and restart the dev server.

The app loads GTM after consent and remembers the choice on this origin. Visitors can change it in the footer. The events `city_build`, `city_picture`, `city_glb` and `city_share` include the place name as `city`. Serve your cookie policy at `/cookies` on the same host when enabling analytics.

## How it works

Next.js, React and TypeScript power the app. MapLibre GL handles map selection. A worker decodes vector tiles with @mapbox/vector-tile and pbf, and Three.js renders the scene and exports GLB files. The browser downloads elevation from [Mapterhorn](https://mapterhorn.com/attribution) alongside the vector data, or [Mapzen Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) from AWS where Mapterhorn has no detailed survey. It smooths the joined elevation pixels and builds a grid of 96 segments per side on touch devices or 128 on desktop. Roads, paths and parks use the ground texture, so they follow the same triangles as the buildings and trees. If elevation is unavailable, the whole square falls back to flat ground.

The interactive scene, saved PNG, GLB and link previews use the same terrain. A software renderer draws the previews on the server, with Sharp decoding the elevation tiles and encoding the JPEG. A preview drawn without elevation is cached for only a minute, so a later visit can pick up the terrain.

### Landmarks

Search for a city such as Madrid or Barcelona to discover nearby places, or type a place name in English or Spanish. A cube marks a dedicated 3D model. A map pin marks a place such as Plaza Mayor or La Rambla that opens directly in the ordinary 3D city scene.

Some of the most famous landmarks, such as the Eiffel Tower, the Colosseum and the Sydney Opera House, are modelled in code by this project. The other landmark models are built from OpenStreetMap data. [LANDMARKS.md](LANDMARKS.md) says which is which.

`bun run dev` and `bun run build` put all of them in `build/landmarks.sqlite`, a read-only database that the server opens with the SQLite of Node.js. The browser never downloads the whole list: it asks for the landmarks of a square or of a search, and then for the models that it needs. `bun run landmarks:million` repeats the real models up to a million and measures those queries.

To discover and generate models in bulk, see [automated landmark generation](tools/landmarks/README.md#discover-and-generate-landmarks-in-bulk). The same guide explains how to add or improve a single model.

## Contributing

Bug reports and pull requests are welcome. Read the [contributing guide](CONTRIBUTING.md) first.

## Data and license

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and [Overture Maps Foundation](https://docs.overturemaps.org/attribution/). Tiles use the [OpenMapTiles](https://openmaptiles.org/) schema and are served by [OpenFreeMap](https://openfreemap.org/). In much of the European Union and in Switzerland, heights missing from OpenStreetMap come from [EUBUCCO](https://source.coop/abry-tudelft/eubucco) v0.1, a collection of land registries under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). The rest are estimated.

The code is licensed under [MIT](LICENSE), and so are the landmarks modelled in code by this project, both their source in `tools/landmarks/models` and the files made from it. The map-derived landmark database is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Bundled fonts include their [SIL Open Font Licenses](fonts/).

By [Dani Marín](https://danimarin.dev) · [@danimarindev](https://x.com/danimarindev)

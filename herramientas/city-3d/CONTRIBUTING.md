# Contributing to City 3D

Bug reports, fixes and ideas are welcome. You can write in English or Spanish.

## Before you start

- **Vulnerabilities:** report them in private, as the [security policy](SECURITY.md) explains.
- **Bugs:** [open an issue](https://github.com/danimarindev/city-3d/issues) with the link to the place (it includes the area and style), what you expected, what you saw, and your browser and device. A screenshot helps.
- **Small fixes:** open a pull request directly.
- **New features, visual changes or new dependencies:** open an issue first, so we can agree on the approach before you spend time on it.
- **Wrong or missing map data:** if a building or street is wrong in [OpenStreetMap](https://www.openstreetmap.org/), fix it there. Map tiles take some time to pick up the change.
- **Landmarks:** you can model a new one or improve one of ours. Follow the [landmark guide](tools/landmarks/README.md), and don't edit the `.bin` files, [`data`](data) or [LANDMARKS.md](LANDMARKS.md) by hand: the commands write them.

## Set up

Fork the repository, clone your fork and follow [Run locally](README.md#run-locally). Then create a branch from an up-to-date `main`. Prefix its name with the kind of change: `feat/`, `fix/`, `perf/`, `docs/` or `chore/`, as in `fix/bridge-shadows`.

## Find your way around

| Path | Contents |
| --- | --- |
| `src/app` | Page, styles, and the routes for link previews and landmarks |
| `src/components/city-maker` | Interface: map picker, search, sharing and exports |
| `src/lib/city-maker` | Map decoding, geometry, 3D scene and link previews |
| `public/projects` | Models of the landmarks chosen by hand, bundled map tiles and images |
| `data/extracts` | Landmarks and models found in map extracts, two files for each one |
| `tools/landmarks` | Landmark models and the tools that build them |
| `tests` | Offline regression tests |

Two parts of the code have to stay in step:

- Link previews are drawn on the server by `card.ts`, which repeats values from `scene.ts` and `facade.ts`. If you change how the scene looks, check the preview too.
- Models are built in a worker, with a fallback on the main thread for browsers that don't allow workers. Both must give the same result.

## Check your change

```sh
bun run lint
bun test
bun run build
bun run smoke
```

The build also checks types, and `smoke` checks the security headers of the built app. GitHub Actions runs these four commands on every pull request, and they must pass before merging.

Browsers block any outside service missing from `src/lib/security.ts`. Install scripts of dependencies are off, and versions published less than three days ago are ignored.

Add a regression test when you fix a bug in the geometry, map decoding or links. Tests must run without a network connection, using the tiles in `public/projects/tiles`.

### Visual evidence

For changes to the interface, the 3D scene or link previews, capture the affected view on the base branch and again with your changes. Keep the same link, camera angle, style, viewport and interaction state so reviewers can compare them. For search, use the same query and let the results settle.

Try more than one place and style. Include a phone-sized comparison when the interface adapts to screen width. For motion or timing, add a short recording. Save review files locally in `captures/` and drag them into the GitHub pull request description. Keep them out of commits.

The screenshot check runs on PRs ready for review that touch the app, components, city engine, project assets, landmark data or fonts. It looks for two different HTTPS images in a single row of the template. Reviewers check what the images show.

If nothing visible changes, replace the table with a line like `No visual change — only the cache expiry changed.` or `Sin cambios visuales — solo cambia la caché.`

## Open a pull request

1. Keep it to one change. Send unrelated fixes separately.
2. Write a title that says what the change does, starting with a verb: `Join matching building fragments across tile edges`. It becomes the commit message on `main`.
3. Fill in the template, with before and after screenshots for visual changes. Open it as a draft if you want early feedback.
4. Push further commits to the same branch during review. There's no need to tidy them up.

Every change reaches `main` through a pull request and is **squash merged**, so each pull request becomes one commit. After the merge, start your next change from the updated `main`.

You can use AI tools, but you should understand the code you submit, have tested it and be able to answer questions about it.

## Releases

Each version is a [GitHub release](https://github.com/danimarindev/city-3d/releases), and its notes list the titles of the pull requests merged since the last one. That's why a title should make sense to someone reading the list. Pull requests labeled `bug` appear under Fixes, and dependency updates under Dependencies.

Versions follow [semantic versioning](https://semver.org/) as it applies to a web app. The patch number goes up for fixes only, as in 1.0.1. The minor number goes up for anything new that visitors can see or use, as in 1.1.0. The major number goes up when old shared links or exported files stop working. The live demo always runs the latest `main`, which can be ahead of the last release.

## License

By contributing, you agree that your code is released under the [MIT License](LICENSE). That includes landmark models written in code. Changes to the map-derived landmark database are released under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Only submit code, data and images that you have the right to share under those terms.

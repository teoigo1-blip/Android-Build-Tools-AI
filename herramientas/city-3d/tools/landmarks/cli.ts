/** Commands to add and change the models made by hand. Run them from the root of the project: bun run landmark. */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { areaQuery, onMap } from "../../src/lib/city-maker/area";
import { audit } from "./audit";
import { writeList } from "./list";
import { preview } from "./preview";
import { packNames, packRows, takeOut } from "./packs";
import { build, loadModel, modelled, MODELS, placeId, readPlaces, readRows, save, slug, writePlaces, writeRows, type Place } from "./places";

const HELP = `bun run landmark expand [--apply] [--refresh] [--limit N] [--batch] [--europe] [Barcelona europe/spain ...]
    Discover and model named places from OSM extracts. Dry run unless --apply is given.
bun run landmark find <text>
    Shows the places with that text in their name or city, and their IDs.
bun run landmark add <English name> <Spanish name> <city in Spanish> <lat> <lon>
    Adds a place that LANDMARKS.md does not have.
bun run landmark new <id>
    Starts a model for a place. One found in a map extract joins the list of LANDMARKS.md.
bun run landmark preview <id> [zoom]
    Draws the model from four sides in .tmp/<id>.png.
bun run landmark bake <id>
    Writes the file that the app loads, its row of the index and LANDMARKS.md.
bun run landmark list
    Writes LANDMARKS.md again.
bun run landmark audit [how many]
    Asks Wikidata which landmarks most need a model and writes them to .tmp/landmark-audit.md.`;

const fail = (text: string): never => {
  console.error(text);
  process.exit(1);
};
const [command, ...args] = process.argv.slice(2), [id = ""] = args;
const places = readPlaces();

function place() {
  return places.get(id) ?? fail(`"${id}" is not an ID of LANDMARKS.md. Look for it with bun run landmark find.`);
}
function model() {
  place();
  return modelled().includes(id) ? loadModel(id) : fail(`${id} has no model yet. Start it with bun run landmark new ${id}.`);
}

/** Those of the map extracts. */
const found = () => packNames().flatMap((name) => packRows(name));

/** Adds a place to the list. It can be searched for from now on, even without a model. */
function list(place: Omit<Place, "n">, from?: string) {
  const added = { n: Math.max(...[...places.values()].map((p) => p.n)) + 1, ...place };
  const key = placeId(added, places);
  // The map extracts have IDs of their own.
  if (key !== from && found().some((r) => r[0] === key)) fail(`The map extracts already have ${key}. Start its model with bun run landmark new ${key}.`);
  writePlaces([...places.values(), added]);
  writeRows([...readRows(), save(key, added, []).row]);
  if (from) takeOut(from);
  writeList();
  return key;
}

if (command === "expand") {
  const { expand } = await import("./expand");
  expand(args);
} else if (command === "find") {
  const text = slug(args.join(" "));
  if (!text) fail(HELP);
  const hits = [...places].map(([key, p]) => [key, p.en, p.name, p.city]).concat(found().map((r) => r.slice(0, 4) as string[]))
    .filter((r) => slug(r.join(" ")).includes(text));
  console.log(hits.slice(0, 40).map(([key, en, name, city]) => `${key}  ${[...new Set([en, name])].join(" / ")}, ${city}`).join("\n") || "Nothing found.");
  if (hits.length > 40) console.log(`And ${hits.length - 40} more.`);
} else if (command === "add") {
  const [en, name, city] = args.map((v) => v.trim()), [lat, lon] = args.slice(3).map((v) => (v.trim() ? Number(v) : NaN));
  // Negative longitudes start with a dash, so these are plain arguments and not options.
  if (args.length !== 5 || !en || !name || !city || !onMap(lat, lon)) fail(HELP);
  if ([...places.values()].some((p) => p.en.toLowerCase() === en.toLowerCase() && p.city === city)) fail(`${en}, in ${city}, is already in the list.`);
  const key = list({ name, city, lon, lat, en });
  console.log(`Added as ${key}. Start its model with bun run landmark new ${key}.`);
} else if (command === "new") {
  let key = id;
  if (!places.has(id)) {
    const row = found().find((r) => r[0] === id) ?? fail(`"${id}" is not the ID of any place. Look for it with bun run landmark find.`);
    const [, en, name, city, lat, lon, , , , , , q] = row;
    key = list({ name, city, lon, lat, en, ...(q && { q }) }, id);
    console.log(`${en} is now in the list of LANDMARKS.md, as ${key}.`);
  }
  const { lat, lon } = readPlaces().get(key)!, file = join(MODELS, `${key}.ts`);
  if (modelled().includes(key)) fail(`${file} already exists.`);
  // "wx" never replaces a file.
  writeFileSync(file, `import { monument } from "../landmark";
import { rect } from "../model";

export default monument({
  lat: ${lat}, lon: ${lon}, size: 400,
  // The buildings of the map under this outline are taken away.
  mask: [rect(20, 20)],
  build(m) {
    // Metres: x goes east, y up and z south. See model.ts for all the shapes.
    m.color("#d9d3c6").box(0, 0, 0, 20, 12, 20);
    m.color("#a85f45").pyramid(0, 12, 0, 20, 20, 8);
  },
});
`, { flag: "wx" });
  console.log(`Edit ${file} and look at it with bun run landmark preview ${key}.`);
} else if (command === "preview") {
  await model();
  const zoom = Number(args[1] ?? 1), out = join(".tmp", `${id}.png`);
  if (!(zoom > 0)) fail(HELP);
  await preview(id, out, zoom);
  console.log(out);
} else if (command === "bake") {
  const it = await model(), { row, triangles, bytes } = save(id, place(), build(id, it), it);
  if (!triangles) fail(`${id} is empty.`);
  writeRows(readRows().map((r) => (r[0] === id ? row : r)));
  writeList();
  console.log(`${id}: ${triangles} triangles, ${(bytes / 1000).toFixed(1)} kB. With bun run dev, see it at
http://localhost:3000/city?${areaQuery({ name: row[1], lat: row[4], lon: row[5], size: row[6], look: "day" })}`);
} else if (command === "list") writeList();
else if (command === "audit") {
  const show = Number(args[0] ?? 25);
  if (!Number.isInteger(show) || show < 1) fail(HELP);
  await audit(join(".tmp", "landmark-audit.md"), show);
}
else fail(HELP);

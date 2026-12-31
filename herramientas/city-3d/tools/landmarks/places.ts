/** The list of places and what is made of them: shared by the full build (bake.ts) and by the commands for one model (cli.ts). */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { pack, type Part } from "./file";
import type { Row } from "../../src/lib/city-maker/landmarks";
import type { Monument } from "./landmark";
import { Model } from "./model";

/** `n` never changes: sites.json points to it. `name` and `city` are in Spanish and `en` is the English name. */
export type Place = { n: number; name: string; city: string; country?: string; q?: string; lat: number; lon: number; en: string };

export const OUT = "public/projects/landmarks";
export const MODELS = join(import.meta.dirname, "models");
const PLACES = join(import.meta.dirname, "places.json");
const json = (file: string) => JSON.parse(readFileSync(file, "utf8"));

export const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function placeId(place: Place, places: Map<string, Place>) {
  let id = slug(place.en) || `n${place.n}`;
  if (places.has(id)) id += `-${slug(place.city) || place.n}`;
  if (places.has(id)) id += `-${place.n}`;
  return id;
}

/** Every place under its ID, in the order of the list. */
export function readPlaces() {
  const places = new Map<string, Place>();
  for (const place of json(PLACES) as Place[]) {
    places.set(placeId(place, places), place);
  }
  return places;
}
const lines = (rows: unknown[]) => `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`;
export const writePlaces = (places: Place[]) => writeFileSync(PLACES, lines(places));
export const readRows = (out = OUT): Row[] => json(join(out, "index.json"));
export const writeRows = (rows: Row[], out = OUT) => writeFileSync(join(out, "index.json"), lines(rows));

/** The landmarks modelled in code: the name of the file is the ID. */
export const modelled = () => readdirSync(MODELS).filter((f) => f.endsWith(".ts")).map((f) => f.slice(0, -3)).sort();
export const loadModel = async (id: string) => ((await import(`./models/${id}.ts`)) as { default: Monument }).default;

/** Where the front of a monument from the map looks, and the square that suits it, when the guesses below fail. */
const views: Record<string, { face?: number; size?: number }> = json(join(import.meta.dirname, "views.json"));

/** The pieces of a model. Only the first one says where the front is. */
export function build(id: string, it: Monument): Part[] {
  return [it, ...(it.more ?? [])].map(({ mask, long, build }, i) => {
    const model = new Model();
    build(model);
    return { model, mask, long, face: i ? undefined : views[id]?.face ?? it.face };
  });
}

/** The plain bytes of a file, or nothing if it is not there yet. */
function unzipped(file: string) {
  try {
    return gunzipSync(readFileSync(file));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

/** Writes the file of a place, if it has a shape, and gives its row of the index. */
export function save(id: string, place: Place, parts: Part[], it?: Monument, out = OUT) {
  if (!it && parts[0] && views[id]?.face !== undefined) parts[0].face = views[id].face;
  const { data, triangles } = parts.length ? pack(parts) : { data: Buffer.alloc(0), triangles: 0 };
  if (data.length > 150_000) throw new Error(`${id} is too large: ${(data.length / 1000).toFixed(0)} kB, and the limit is 150`);
  if (triangles) {
    // Compression changes from one computer to another: the same shape keeps its file.
    const file = join(out, `${id}.bin`);
    if (!unzipped(file)?.equals(gunzipSync(data))) writeFileSync(file, data);
  }
  const reach = 2 * parts.slice(0, it ? 1 : undefined).flatMap((p) => p.mask.flat(2)).reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  // Towers need room too: twice their height would leave them small, once would cut them.
  const high = parts.reduce((most, p) => p.model.triangles.reduce((m, t) => Math.max(m, t.at[0][1], t.at[1][1], t.at[2][1]), most), 0);
  const room = Math.max(reach, high * 1.15);
  const size = it?.size ?? views[id]?.size ?? (reach > 900 ? 1600 : room > 560 ? 1000 : room > 220 || !room ? 600 : room > 120 ? 400 : 250);
  // A model knows better where it stands than the list does.
  const { lat, lon } = it ?? place;
  const row: Row = [id, place.en, place.name, place.city, +lat.toFixed(5), +lon.toFixed(5), size, triangles ? 1 : 0];
  return { row, triangles, bytes: data.length };
}

/** Adds the places and models of OSM extracts, and never changes or replaces those that are there. */
import { execFileSync } from "node:child_process";
import { closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { onMap, SIZES } from "../../src/lib/city-maker/area";
import { reachOf } from "./database";
import { pack } from "./file";
import { fromMap } from "./from-map";
import { writeList } from "./list";
import type { Element } from "./osm";
import { packLines, packModels, packNames, packRows, PACKS, type PackRow } from "./packs";
import { readPlaces, slug, type Place } from "./places";

type Spot = Omit<Place, "n"> & { osm?: string };

export type Candidate = Spot & { osm: string; score: number; elements: Element[];
  /** In metres, for a place that is worth a view even without a model. */
  width?: number;
  /** It is no building: the parts in it stand on their own. */
  site?: boolean;
};

function validText(value: string) {
  return value.length <= 90 && /\p{L}/u.test(value) && !/[<>\p{C}\[\]`|]|https?:/iu.test(value);
}

/** Many are only known by their name. Palaces, such as a Schloss or a château, do have windows. */
const FORTRESS = /(?<!\p{L})(?:castle|fort|fortress|citadel|castillo|alcazaba|fortaleza|ciudadela|castell|castelo|castello|rocca|citadelle|donjon|burg|burgruine|festung|kasteel|zamek|hrad|kale|kalesi|крепость)(?!\p{L})/iu;

/** "Church" says what a place is and not which one, and a search for churches would find it first. */
const KIND = /^(?:the |la |el |old |parish )?(?:abbey|basilica|bridge|building|castle|cathedral|chapel|church|city hall|fort|fortress|fountain|garden|lighthouse|manor|monastery|monument|mosque|museum|palace|park|ruins?|school|square|stadium|station|synagogue|temple|theat(?:re|er)|tower|town hall|windmill|abadía|ayuntamiento|basílica|capilla|castillo|catedral|convento|ermita|estación|estadio|fuente|iglesia|jardín|mezquita|monasterio|monumento|museo|palacio|parque|plaza|puente|ruinas|sinagoga|teatro|templo|torre)$/i;

/** The names in English and Spanish, or nothing if the map has none that tells the place apart. */
export function namesOf({ en, name }: Pick<Candidate, "en" | "name">) {
  const own = [en, name].filter((text) => !KIND.test(text.trim()));
  return own.length ? { en: own[0], name: own.at(-1)! } : undefined;
}

/** OSM and Wikidata IDs catch aliases. Older pins sometimes have only coordinates. */
export function knownPlaces(places: Iterable<Spot>, sites: string[]) {
  const sources = new Set(sites), wikidata = new Set<string>(), names = new Set<string>();
  const byLatitude = new Map<number, Spot[]>();
  const key = (name: string, city: string) => (city + "|" + name).normalize("NFC").toLowerCase();
  function remember(place: Spot) {
    if (place.q) wikidata.add(place.q);
    if (place.osm) sources.add(place.osm);
    names.add(key(place.name, place.city));
    names.add(key(place.en, place.city));
    const band = Math.floor(place.lat * 1000);
    if (!byLatitude.has(band)) byLatitude.set(band, []);
    byLatitude.get(band)!.push(place);
  }
  for (const p of places) remember(p);
  function duplicate(p: Candidate) {
    if (sources.has(p.osm) || (p.q && wikidata.has(p.q))) return true;
    if (names.has(key(p.name, p.city)) || names.has(key(p.en, p.city))) return true;
    const band = Math.floor(p.lat * 1000), scale = Math.cos(p.lat * Math.PI / 180);
    for (let b = band - 1; b <= band + 1; b++) {
      for (const other of byLatitude.get(b) ?? []) {
        const metres = Math.hypot((other.lon - p.lon) * scale, other.lat - p.lat) * 111320;
        if (metres < (other.osm ? 45 : 85)) return true;
      }
    }
    return false;
  }
  return { duplicate, remember };
}

/** A name for the links and files that no other place has. It never changes afterwards. */
export function freeId({ en, city, osm }: Candidate, taken: { has(id: string): boolean }) {
  let id = slug(en);
  if (!id || taken.has(id)) id = [id, slug(city)].filter(Boolean).join("-");
  if (!id || taken.has(id)) id = [id, osm].filter(Boolean).join("-");
  return id;
}

/** The size of its view and, if the map has enough detail, its model. Nothing if it is not worth a view without one. */
export function generate(candidate: Candidate) {
  const { width } = candidate;
  return modelOf(candidate) ?? (width && width > 0 ? { size: SIZES.find((s) => s >= width * 1.2) ?? 1600, data: Buffer.alloc(0), reach: 0, triangles: 0 } : undefined);
}

function modelOf(candidate: Candidate) {
  const { elements, site, osm } = candidate, idOf = (e: Element) => e.type[0] + e.id;
  if (!elements.length) return;
  // discover.py has already given the parts to this outline.
  if (!site) for (const e of elements) e.group = osm;
  // Without this, a fortress gets the rows of windows of an office.
  if (FORTRESS.test(`${candidate.en} ${candidate.name}`)) for (const { tags } of elements) {
    if (!tags.building || /^(?:yes|castle|fort|tower)$/.test(tags.building)) tags.historic ??= "castle";
  }
  const parts = fromMap({ ...candidate, n: 0 }, elements, site ? elements.map(idOf) : [osm]);
  if (!parts.length || parts.some(({ mask }) => mask.some((ring) => ring.length < 3))) return;
  const high = parts.reduce((most, { model }) => model.triangles.reduce((m, { at }) => Math.max(m, at[0][1], at[1][1], at[2][1]), most), 0);
  if (!(high >= 3 && high < 900)) return;
  const { data, triangles } = pack(parts);
  // A plain box adds little to the building of the map.
  if (triangles < 32) return;
  // A few stadiums have every beam of their roof in the map.
  if (data.length > 250_000) throw new Error(`${(data.length / 1000).toFixed(0)} kB, and the limit is 250`);
  const reach = reachOf(data);
  // It would be cut in every view.
  if (reach >= 750) return;
  return { size: SIZES.find((s) => s >= Math.max(2.15 * reach, high * 1.15)) ?? 1600, data, reach, triangles };
}

/** One line of discover.py after another: the file of a country does not fit in a string. */
export function* candidates(file: string): Generator<Candidate> {
  const input = openSync(file, "r"), chunk = Buffer.alloc(1 << 20);
  try {
    let rest: Buffer[] = [];
    for (let length = readSync(input, chunk); length; length = readSync(input, chunk)) {
      let from = 0;
      for (let end = chunk.indexOf(10); end >= 0 && end < length; end = chunk.indexOf(10, from)) {
        yield JSON.parse(Buffer.concat([...rest, chunk.subarray(from, end)]).toString());
        rest = [];
        from = end + 1;
      }
      rest.push(Buffer.from(chunk.subarray(from, length)));
    }
  } finally {
    closeSync(input);
  }
}

/** GitHub warns about files over 50 MB, so a country goes on in a second pair of files. */
const FULL = 20_000_000;

/** Adds places at the end of the last files of an extract. */
export function appender(extract: string, stage: string, folder = PACKS, full = FULL) {
  const nameOf = (part: number) => part > 1 ? `${extract}-${part}` : extract;
  let part = 1, bytes = 0, fresh = false;
  while (existsSync(join(folder, `${nameOf(part + 1)}.json`))) part++;
  let rows: PackRow[] = [], models: Buffer[] = [];
  if (existsSync(join(folder, `${nameOf(part)}.json`))) {
    rows = packRows(nameOf(part), folder);
    models = [packModels(nameOf(part), folder)];
    bytes = models[0].length;
  }
  const done: string[] = [];
  function flush() {
    if (!fresh) return;
    writeFileSync(join(stage, `${nameOf(part)}.json`), packLines(rows));
    writeFileSync(join(stage, `${nameOf(part)}.bin`), Buffer.concat(models));
    done.push(nameOf(part));
  }
  return {
    add(row: PackRow, data: Buffer) {
      if (bytes + data.length > full) {
        flush();
        part++;
        [rows, models, bytes] = [[], [], 0];
      }
      rows.push(row);
      models.push(data);
      bytes += data.length;
      fresh = true;
    },
    finish() {
      flush();
      return done;
    },
  };
}

export function expand(args: string[]) {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: {
    batch: { type: "boolean" }, europe: { type: "boolean" }, refresh: { type: "boolean" }, apply: { type: "boolean" }, cache: { type: "string", default: ".tmp/extracts" },
    limit: { type: "string", default: "Infinity" },
  } });
  const listed = (on: boolean | undefined, file: string) => on ? readFileSync(join(import.meta.dirname, file), "utf8").trim().split(/\s+/) : [];
  const sources = [...new Set([...listed(values.batch, "extracts.txt"), ...listed(values.europe, "europe.txt"), ...positionals])];
  const limit = Number(values.limit), cache = values.cache;
  if (!sources.length || !sources.every((c) => /^[A-Za-z0-9_-]+(\/[a-z0-9-]+)*$/.test(c)) || !(limit >= 1))
    throw new Error("Usage: bun run landmark expand [--apply] [--limit N] [--batch] [--europe] Barcelona europe/spain ...");
  const extracts = sources.map((source) => source.split("/").at(-1)!);
  // Some disks take Malta and malta for the same file.
  if (new Set(extracts.map((name) => name.toLowerCase())).size < extracts.length) throw new Error("Two extracts have the same name");
  const localPython = ".tmp/landmark-env/bin/python";
  const python = process.env.PYTHON || (existsSync(localPython) ? localPython : "python3.12");
  execFileSync(python, [join(import.meta.dirname, "discover.py"), ...(values.refresh ? ["--refresh"] : []), "--", cache, ...sources], { stdio: "inherit" });

  const chosen = readPlaces(), ids = new Set(chosen.keys());
  const sites: Record<string, string[]> = JSON.parse(readFileSync(join(import.meta.dirname, "sites.json"), "utf8"));
  const seen = knownPlaces(chosen.values(), Object.values(sites).flat());
  for (const name of packNames()) {
    for (const [id, en, local, city, lat, lon, , , , , osm, q] of packRows(name)) {
      ids.add(id);
      seen.remember({ en, name: local, city, lat, lon, osm, q });
    }
  }

  const stage = mkdtempSync(join(cache, "batch-")), changed: string[] = [], errors: string[] = [];
  let places = 0, models = 0, bytes = 0;
  try {
    for (const extract of extracts) {
      let drawn = 0, viewed = 0, tried = 0;
      const out = appender(extract, stage);
      // The best known come first. The same extract adds nothing the second time.
      for (const found of candidates(join(cache, `${extract}.jsonl`))) {
        if (++tried > limit) break;
        const own = namesOf(found), c = { ...found, ...own };
        if (!own) continue;
        const { name, city, en, lat, lon, q, osm, score } = c;
        if (![name, city, en].every(validText) || !onMap(lat, lon) || !/^[nwr]\d+$/.test(osm) || seen.duplicate(c)) continue;
        const id = freeId(c, ids);
        if (ids.has(id)) continue;
        try {
          const made = generate(c);
          if (!made) continue;
          ids.add(id);
          seen.remember({ en, name, city, lat, lon, osm, q });
          const row: PackRow = [id, en, name, city, lat, lon, made.size, made.data.length, made.reach, score, osm];
          if (q) row.push(q);
          out.add(row, made.data);
          bytes += made.data.length;
          if (made.triangles) drawn++;
          else viewed++;
        } catch (error) {
          errors.push(`${osm} ${id}: ${error}`);
        }
      }
      changed.push(...out.finish());
      if (drawn + viewed) console.log(`${extract}: ${drawn} models, ${viewed} other places`);
      places += drawn + viewed;
      models += drawn;
    }
    console.log(`${places} new places, ${models} models, ${(bytes / 1e6).toFixed(2)} MB`);
    if (errors.length) {
      writeFileSync(join(cache, "errors.log"), errors.join("\n"));
      console.warn(`${errors.length} rejected models. See ${cache}/errors.log`);
    }
    if (!values.apply) console.log("Nothing has been written. Repeat with --apply to add these places.");
    else if (changed.length) publish(stage, changed);
  } finally {
    rmSync(stage, { recursive: true });
  }
}

/** Puts the new files in their place and checks them all. If something is wrong, the old ones come back. */
function publish(stage: string, changed: string[]) {
  mkdirSync(PACKS, { recursive: true });
  const files = changed.flatMap((name) => [`${name}.json`, `${name}.bin`]), saved = join(stage, "old");
  mkdirSync(saved);
  for (const file of files) if (existsSync(join(PACKS, file))) copyFileSync(join(PACKS, file), join(saved, file));
  try {
    for (const file of files) renameSync(join(stage, file), join(PACKS, file));
    writeList();
    execFileSync("bun", ["test", "tests/landmarks.test.ts", "tests/extracts.test.ts"], { stdio: ["ignore", "ignore", "inherit"] });
  } catch (error) {
    for (const file of files) {
      if (existsSync(join(saved, file))) copyFileSync(join(saved, file), join(PACKS, file));
      else rmSync(join(PACKS, file), { force: true });
    }
    writeList();
    throw error;
  }
}

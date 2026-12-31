/**
 * Makes all of public/projects/landmarks: the monuments that replace the plain blocks of the map.
 * Shapes come from the building parts of OpenStreetMap (osm.ts) and, for the most famous ones, from models/.
 *   bun tools/landmarks/bake.ts <input directory from fetch.py> [output directory]
 * To make a single model, without any download, use cli.ts.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Row } from "../../src/lib/city-maker/landmarks";
import { fromMap, matches } from "./from-map";
import type { Monument } from "./landmark";
import { writeList } from "./list";
import type { Element } from "./osm";
import { build, loadModel, modelled, OUT, readPlaces, save, writeRows, type Place } from "./places";

const [source, out = OUT] = process.argv.slice(2);
// Without map data every landmark that comes from it would be deleted.
if (!source || !readdirSync(source).some((f) => f.endsWith(".json"))) throw new Error("Give the input directory that fetch.py makes. For a single model, use bun run landmark bake <id>.");
mkdirSync(out, { recursive: true });

const ids = readPlaces(), places = [...ids.values()];
const made = new Map<string, Monument>();
for (const id of modelled()) {
  const it = await loadModel(id), place = ids.get(id);
  if (!place) throw new Error(`models/${id}.ts is not in places.json`);
  made.set(id, it);
  // A model knows better where it stands than the list does.
  Object.assign(place, { lat: it.lat, lon: it.lon });
}

// A pin in a square may be metres away from the building, or on another one.
// These are OSM way/relation IDs, including the individual halls of large complexes.
const sites: Record<number, string[]> = JSON.parse(readFileSync(join(import.meta.dirname, "sites.json"), "utf8"));
const preferred = new Map(places.flatMap((p) => (sites[p.n] ?? []).map((id) => [id, p] as const)));
const elements = new Map<string, Element>();
for (const file of readdirSync(source).filter((f) => f.endsWith(".json")).sort().reverse()) {
  for (const e of JSON.parse(readFileSync(join(source, file), "utf8")) as Element[]) {
    const id = e.type[0] + e.id;
    // Keep Overture's parent link even when we have the original OSM tags and geometry.
    elements.set(id, { ...elements.get(id), ...e });
  }
}

// Pick an owner once per building, never per spire. The first node can be
// hundreds of metres away, on the opposite side of the complex.
const own = new Map<Place, Element[]>(), owners = new Map<string, Place>();
function assign(id: string, e: Element) {
  const ring = e.geometry ?? e.members?.find((m) => m.geometry && m.role !== "inner")?.geometry;
  if (!ring?.length) return;
  const lat = ring.reduce((s, p) => s + p.lat, 0) / ring.length, lon = ring.reduce((s, p) => s + p.lon, 0) / ring.length;
  const scale = Math.cos(lat * Math.PI / 180);
  let best = preferred.get(id) ?? (e.group ? owners.get(e.group) : undefined), least = 1200;
  if (!best) for (const place of places) {
    if (Math.abs(place.lat - lat) > 0.011) continue;
    const far = Math.hypot((place.lon - lon) * scale, place.lat - lat) * 111320;
    if (far < 300 && matches(place, e.tags)) { best = place; break; }
    if (far < least) [best, least] = [place, far];
  }
  if (!best) return;
  if (e.group && !e.tags["building:part"]) owners.set(e.group, best);
  if (!own.has(best)) own.set(best, []);
  own.get(best)!.push(e);
}
for (const [id, e] of elements) if (e.tags?.building && !e.tags["building:part"]) assign(id, e);
for (const [id, e] of elements) if (e.tags?.["building:part"]) assign(id, e);

const rows: Row[] = [];
let bytes = 0, most = 0;
for (const [id, place] of ids) {
  const it = made.get(id);
  const parts = it ? build(id, it) : fromMap(place, own.get(place) ?? [], sites[place.n]);
  const saved = save(id, place, parts, it, out);
  rows.push(saved.row);
  bytes += saved.bytes;
  most = Math.max(most, saved.bytes);
  if (saved.bytes > 60_000) console.log(`${id}: ${(saved.bytes / 1000).toFixed(0)} kB, ${saved.triangles} triangles`);
}
// Files of monuments that changed their name.
const kept = new Set(rows.filter((r) => r[7]).map((r) => `${r[0]}.bin`));
for (const file of readdirSync(out)) if (file.endsWith(".bin") && !kept.has(file)) rmSync(join(out, file));
writeRows(rows, out);
if (out === OUT) writeList();
console.log(`${rows.length} monuments, ${kept.size} with a shape (${made.size} by hand), ${(bytes / 1e6).toFixed(1)} MB, the biggest ${(most / 1000).toFixed(0)} kB`);

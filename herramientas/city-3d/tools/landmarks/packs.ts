/**
 * The landmarks that expand.ts finds. Each map extract has two files in data/extracts: a list with one place
 * per line, and the models of those places one after the other. So the repository grows by two files per extract
 * instead of one per model, and no list has to hold the whole world.
 */
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Row } from "../../src/lib/city-maker/landmarks";

export const PACKS = "data/extracts";
/** `bytes` is the length of its model, 0 without one, and `reach` how far it goes from its place in metres. The best known places have the highest `score`. */
export type PackRow = [id: string, en: string, name: string, city: string, lat: number, lon: number, size: number, bytes: number, reach: number, score: number, osm: string, q?: string];

export const packNames = (folder = PACKS) => (existsSync(folder) ? readdirSync(folder) : []).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();
export const packRows = (name: string, folder = PACKS): PackRow[] => JSON.parse(readFileSync(join(folder, `${name}.json`), "utf8"));
export const packLines = (rows: PackRow[]) => `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`;
export const packModels = (name: string, folder = PACKS) => readFileSync(join(folder, `${name}.bin`));

/** The row that the app uses. */
export const appRow = ([id, en, name, city, lat, lon, size, bytes]: PackRow): Row => [id, en, name, city, lat, lon, size, bytes ? 1 : 0];

/** Reads single models of a file without loading the others. */
export function modelReader(name: string, folder = PACKS) {
  const file = openSync(join(folder, `${name}.bin`), "r");
  return {
    read(at: number, length: number) {
      const data = Buffer.alloc(length);
      if (readSync(file, data, 0, length, at) !== length) throw new Error(`${name}.bin is too short`);
      return data;
    },
    close: () => closeSync(file),
  };
}

/** Takes a place out of its extract, for the list of places chosen by hand. */
export function takeOut(id: string, folder = PACKS) {
  for (const name of packNames(folder)) {
    const rows = packRows(name, folder), i = rows.findIndex((r) => r[0] === id);
    if (i < 0) continue;
    const at = rows.slice(0, i).reduce((n, r) => n + r[7], 0), models = packModels(name, folder), [row] = rows.splice(i, 1);
    writeFileSync(join(folder, `${name}.bin`), Buffer.concat([models.subarray(0, at), models.subarray(at + row[7])]));
    writeFileSync(join(folder, `${name}.json`), packLines(rows));
    return;
  }
}

/** Measures the catalogue with a million models, by repeating the real ones over the map: bun run landmarks:million. It needs 5 GB of disk for a while. */
import assert from "node:assert/strict";
import { mkdirSync, rmSync, statSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { catalogue, type Db } from "../../src/lib/city-maker/catalogue";
import type { Row } from "../../src/lib/city-maker/landmarks";
import { writer } from "./database";
import { appRow, packModels, packNames, packRows } from "./packs";

const MANY = 1_000_000, file = "build/million.sqlite";
const real = packNames().flatMap((name) => {
  const models = packModels(name);
  let at = 0;
  return packRows(name).map((row) => ({ row: appRow(row), data: models.subarray(at, (at += row[7])), reach: row[8] }));
}).filter(({ data }) => data.length);

function measure(name: string, times: number, job: (i: number) => unknown) {
  const spent = Array.from({ length: times }, (_, i) => {
    const start = performance.now();
    job(i);
    return performance.now() - start;
  }).sort((a, b) => a - b);
  console.log(`${name}: ${spent[times >> 1].toFixed(2)} ms, ${spent[Math.floor(times * 0.95)].toFixed(2)} ms for the slowest 5%, ${spent[times - 1].toFixed(2)} ms at most`);
}

mkdirSync("build", { recursive: true });
rmSync(file, { force: true });
const db = new DatabaseSync(file);
try {
  for (const many of [real.length, MANY]) {
    if (many === MANY) for (const table of ["places", "models", "titles", "cells", "words"]) db.exec(`DROP TABLE ${table}`);
    const { add, finish } = writer(db as unknown as Db), start = performance.now();
    const places: Row[] = [];
    for (let i = 0; i < many; i++) {
      const { row: [id, en, es, city, lat, lon, size], data, reach } = real[i % real.length], copy = Math.floor(i / real.length);
      // Each copy of the world is a few kilometres away, so the cities are as crowded as the real ones.
      const row: Row = [copy ? `${id}-copy-${copy}` : id, en, es, copy ? `${city} ${copy}` : city, Math.max(-85, Math.min(85, lat + copy * 0.05)), ((lon + copy * 0.05 + 540) % 360) - 180, size, 1];
      add(row, data, reach);
      if (i % 997 === 0) places.push(row);
    }
    finish();
    assert.equal(db.prepare("SELECT count(*) AS n FROM models").get()?.n, many);
    console.log(`\n${many} models, made in ${((performance.now() - start) / 1000).toFixed(0)} s, ${(statSync(file).size / 1e9).toFixed(2)} GB`);
    const app = catalogue(db as unknown as Db), pick = (i: number) => places[(i * 7919) % places.length];
    for (const [id, , , , lat, lon] of places.slice(0, 200)) assert.ok(app.near({ lat, lon, size: 250 }).some(([other]) => other === id), id);
    measure("Models of a 600 m square", 500, (i) => app.near({ lat: pick(i)[4], lon: pick(i)[5], size: 600 }));
    measure("Models of a 1.6 km square", 500, (i) => app.near({ lat: pick(i)[4], lon: pick(i)[5], size: 1600 }));
    measure("One model", 500, (i) => app.model(pick(i)[0]));
    measure("Search by full name", 500, (i) => app.search(pick(i)[1]));
    measure("Search by name and city", 500, (i) => app.search(`${pick(i)[1]} ${pick(i)[3]}`));
    const common = ["ch", "mu", "museum", "church", "saint", "theatre", "palace of", "church of saint", "museum of modern art", "castle b"];
    measure("Search of common words", 200, (i) => app.search(common[i % common.length]));
  }
} finally {
  db.close();
  rmSync(file, { force: true });
}

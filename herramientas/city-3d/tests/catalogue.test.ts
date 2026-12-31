import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { catalogue, type Db } from "../src/lib/city-maker/catalogue";
import type { Row } from "../src/lib/city-maker/landmarks";
import { reachOf, shelter, writer } from "../tools/landmarks/database";

// The server uses the SQLite of Node.js, which Bun does not have yet. Its own has the same methods.
const { Database } = createRequire(import.meta.url)("bun:sqlite") as { Database: new (file: string) => Db };
const data = readFileSync("public/projects/landmarks/washington-monument.bin"), reach = reachOf(data);

function made(rows: Row[]) {
  const db = new Database(":memory:"), { add, finish } = writer(db);
  for (const row of rows) add(row, row[7] ? data : undefined, row[7] ? reach : 0);
  finish();
  return catalogue(db);
}
const tower = (id: string, lat: number, lon: number, city = "Paris", name = id): Row => [id, name, name, city, lat, lon, 600, 1];

test("a square gets the models that it touches, the closest first", () => {
  // At this latitude a degree north is 111 km, so the last one is 1.1 km away.
  const { near } = made([tower("far", 48.87, 2.3), tower("edge", 48.8627, 2.3), tower("middle", 48.86, 2.3), ["park", "Park", "Park", "Paris", 48.86, 2.3, 600, 0]]);
  assert.deepEqual(near({ lat: 48.86, lon: 2.3, size: 600 }).map(([id]) => id), ["middle", "edge"]);
  assert.deepEqual(near({ lat: 48.86, lon: 2.3, size: 250 }).map(([id]) => id), ["middle"]);
  assert.deepEqual(near({ lat: -48.86, lon: 2.3, size: 1600 }), []);
});

test("models are found over the 180° meridian and close to the end of the map", () => {
  const { near } = made([tower("west", 0, -179.999), tower("north", 85.05, 10)]);
  assert.deepEqual(near({ lat: 0, lon: 179.999, size: 600 }).map(([id]) => id), ["west"]);
  assert.deepEqual(near({ lat: 85.05113, lon: 10, size: 1600 }).map(([id]) => id), ["north"]);
});

test("searches find names in any order, by their beginning and with their city", () => {
  const { search } = made([
    tower("market", 41.38, 2.17, "Barcelona", "Mercat de la Boqueria"), tower("other", 40, -3, "Madrid", "Mercado de San Miguel"),
    ["park", "Güell Park", "Parque Güell", "Barcelona", 41.41, 2.15, 600, 0],
  ]);
  for (const [query, id] of [["boqueria mercat", "market"], ["merc barcelona", "market"], ["guell", "park"], ["PARQUE GÜ", "park"], ["madrid mercado", "other"]]) {
    assert.equal(search(query)[0]?.[0], id, query);
  }
  assert.deepEqual(search("Barcelona").map(([id]) => id), ["market", "park"]);
});

test("a search is never read as an expression of the database", () => {
  const { search } = made([tower("tower", 48, 2, "Paris", "Tower")]);
  for (const query of ['"', "tower\" OR name:x", "NEAR(tower)", "*", "tower' --", "name : tower", "-", "(", "AND", "a ".repeat(90)]) assert.ok(Array.isArray(search(query)), query);
  assert.equal(search("tower*")[0][0], "tower");
});

test("answers have a limit in a crowded place", () => {
  const { near, search } = made(Array.from({ length: 400 }, (_, i) => tower(`tower-${i}`, 48.86 + i * 1e-6, 2.3, "Paris", `Tower ${i}`)));
  assert.equal(near({ lat: 48.86, lon: 2.3, size: 600 }).length, 128);
  assert.ok(search("tower").length <= 4);
  assert.equal(search("tower 399")[0][0], "tower-399");
  assert.equal(search("paris").length, 24);
});

test("what is inside a landmark chosen by hand does not bring a second model", () => {
  const under = shelter([{ row: tower("alhambra", 37.17661, -3.58945), data: readFileSync("public/projects/landmarks/alhambra.bin") }]);
  // The Alcazaba and the church of Santa María are part of the model of the Alhambra. A hotel down the hill is not.
  assert.ok(under({ lat: 37.17711, lon: -3.59181 }));
  assert.ok(under({ lat: 37.1764, lon: -3.58924 }));
  assert.ok(!under({ lat: 37.17398, lon: -3.59015 }));
});

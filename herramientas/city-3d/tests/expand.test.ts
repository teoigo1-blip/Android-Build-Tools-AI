import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { unpack } from "../src/lib/city-maker/landmarks";
import { appender, candidates, freeId, generate, knownPlaces, namesOf, type Candidate } from "../tools/landmarks/expand";
import { packLines, packModels, packRows, takeOut } from "../tools/landmarks/packs";

const place = { name: "Mercado", en: "Market", city: "Madrid", lat: 40, lon: -3, osm: "w123", q: "Q1" };
const candidate: Candidate = { ...place, score: 9, elements: [] };

test("expansion recognises old pins, selected OSM features and aliases across extracts", () => {
  const seen = knownPlaces([place], ["r5"]);
  const other = { ...candidate, city: "Lisboa", lat: 38, lon: -9, q: "Q2", osm: "r6" };
  for (const same of [{ osm: "w123" }, { osm: "r5" }, { q: "Q1" }, { lat: 39.99999, lon: -3 }]) assert.ok(seen.duplicate({ ...other, ...same }));
  assert.ok(!seen.duplicate(other));
  seen.remember(other);
  assert.ok(seen.duplicate(other));
});

test("each place gets an ID of its own, even without Latin letters", () => {
  assert.equal(freeId(candidate, new Set()), "market");
  assert.equal(freeId(candidate, new Set(["market"])), "market-madrid");
  assert.equal(freeId(candidate, new Set(["market", "market-madrid"])), "market-madrid-w123");
  assert.equal(freeId({ ...candidate, en: "東京駅", city: "東京" }, new Set()), "w123");
});

test("open spaces get a view only, and real building outlines produce packed geometry", () => {
  const park = generate({ ...candidate, width: 650 });
  assert.deepEqual([park?.size, park?.data.length], [1000, 0]);
  const geometry = Array.from({ length: 20 }, (_, i) => {
    const angle = 2 * Math.PI * i / 20;
    return { lat: place.lat + Math.sin(angle) * 0.0002, lon: place.lon + Math.cos(angle) * 0.0002 };
  });
  const data: Candidate = { ...candidate, elements: [{ type: "way", id: 123, tags: { building: "yes", height: "18" }, geometry }] };
  assert.equal(generate(data), undefined);
  geometry.push(geometry[0]);
  // Rows of windows are painted over 128.
  const windows = (name: string) => unpack(new Uint8Array(gunzipSync(generate({ ...structuredClone(data), en: name, name })!.data)))[0].paint.some((c) => c > 127);
  assert.ok(windows("Market") && windows("Schloss Market") && windows("Newcastle Market"));
  assert.ok(!windows("Castelo de Leiria"));
  const market = generate(data)!;
  const [piece] = unpack(new Uint8Array(gunzipSync(market.data)));
  assert.equal(piece.paint.length, market.triangles);
  assert.ok(piece.mask[0].length > 3);
  assert.ok(market.reach >= 22 && market.reach <= 24);
});

test("taking a place out of its extract leaves the other models whole", () => {
  const folder = mkdtempSync(join(tmpdir(), "city-extracts-"));
  try {
    const row = (id: string, bytes: number) => [id, id, id, "Madrid", 40, -3, 600, bytes, 1, 1, `w${bytes}`] as Parameters<typeof packLines>[0][number];
    writeFileSync(join(folder, "Madrid.json"), packLines([row("a", 1), row("b", 2), row("c", 3)]));
    writeFileSync(join(folder, "Madrid.bin"), "abbccc");
    takeOut("b", folder);
    assert.deepEqual(packRows("Madrid", folder).map(([id]) => id), ["a", "c"]);
    assert.equal(packModels("Madrid", folder).toString(), "accc");
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test("a large extract goes on in other files, and new places follow the last ones", () => {
  const folder = mkdtempSync(join(tmpdir(), "city-extracts-"));
  const add = (...ids: string[]) => {
    const out = appender("spain", folder, folder, 5);
    for (const id of ids) out.add([id, id, id, "Madrid", 40, -3, 600, 2, 1, 1, "w1"], Buffer.from(id));
    return out.finish();
  };
  try {
    assert.deepEqual(add("aa", "bb", "cc"), ["spain", "spain-2"]);
    assert.deepEqual(add("dd", "ee"), ["spain-2", "spain-3"]);
    assert.deepEqual(add(), []);
    assert.deepEqual(["spain", "spain-2", "spain-3"].map((name) => packModels(name, folder).toString()), ["aabb", "ccdd", "ee"]);
    assert.deepEqual(packRows("spain-2", folder).map(([id]) => id), ["cc", "dd"]);
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test("the places of a country are read one by one, however long they are", () => {
  const folder = mkdtempSync(join(tmpdir(), "city-extracts-")), file = join(folder, "spain.jsonl");
  try {
    // The second one spans several reads, with letters of two bytes.
    const names = ["a", "ñ".repeat(1_500_000), "c"];
    writeFileSync(file, names.map((name) => `${JSON.stringify({ name })}\n`).join(""));
    assert.deepEqual([...candidates(file)].map(({ name }) => name), names);
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test("a name that only says what the place is gives way to another one", () => {
  assert.deepEqual(namesOf({ en: "Cathedral", name: "Catedral de Lübeck" }), { en: "Catedral de Lübeck", name: "Catedral de Lübeck" });
  assert.deepEqual(namesOf({ en: "Louvre Museum", name: "Museo" }), { en: "Louvre Museum", name: "Louvre Museum" });
  assert.deepEqual(namesOf({ en: "Louvre Museum", name: "Museo del Louvre" }), { en: "Louvre Museum", name: "Museo del Louvre" });
  assert.equal(namesOf({ en: "church", name: "Iglesia" }), undefined);
});

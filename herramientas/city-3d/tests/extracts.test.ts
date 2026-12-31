import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { onMap, SIZES } from "../src/lib/city-maker/area";
import { GLASS, UNIT, unpack } from "../src/lib/city-maker/landmarks";
import { packModels, packNames, packRows, PACKS } from "../tools/landmarks/packs";
import { readPlaces } from "../tools/landmarks/places";

// Nobody can review these files in a pull request either: see landmarks.test.ts.
const names = packNames(), ids = new Set(readPlaces().keys()), sources = new Set<string>();

test("each extract has its list and its models, and nothing else", () => {
  assert.ok(names.length > 0 && existsSync(PACKS));
  assert.deepEqual(readdirSync(PACKS).sort(), names.flatMap((name) => [`${name}.bin`, `${name}.json`]).sort());
});

for (const name of names) {
  test(`the places and models of ${name} are safe to use`, () => {
    const models = packModels(name);
    let at = 0;
    for (const [id, en, local, city, lat, lon, size, bytes, reach, score, osm, q] of packRows(name)) {
      assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
      assert.ok(!ids.has(id) && !sources.has(osm), `${id} is there twice`);
      ids.add(id);
      sources.add(osm);
      for (const text of [en, local, city]) {
        assert.equal(typeof text, "string", id);
        assert.doesNotMatch(text, /[<>\p{Cc}\u202a-\u202e\u2066-\u2069]|https?:/u, id);
      }
      assert.ok(onMap(lat, lon) && (SIZES as readonly number[]).includes(size) && Number.isInteger(score), id);
      assert.match(osm, /^[nwr]\d+$/);
      if (q !== undefined) assert.match(q, /^Q\d+$/);
      if (!bytes) {
        assert.equal(reach, 0, id);
        continue;
      }
      const data = new Uint8Array(gunzipSync(models.subarray(at, (at += bytes))));
      const pieces = unpack(data);
      const body = pieces.reduce((sum, p) => sum + p.points.byteLength + p.index.byteLength + p.paint.byteLength, 0);
      assert.equal(4 + new Uint32Array(data.buffer, 0, 1)[0] + body, data.length, `${id} has other data`);
      assert.ok(pieces.length > 0, id);
      for (const { points, index, paint, colors, mask } of pieces) {
        assert.ok(colors.every((c) => c === GLASS || /^#[0-9a-f]{6}$/i.test(c)), id);
        assert.ok(points.length % 3 === 0 && index.length === paint.length * 3, id);
        assert.ok(points.every((v, i) => i % 3 === 1 || Math.abs(v * UNIT) <= reach), id);
        assert.ok(index.every((i) => i < points.length / 3) && paint.every((c) => (c & 127) < colors.length), id);
        assert.ok(mask.length > 0 && mask.every((ring) => ring.length > 2) && mask.flat(2).every(Number.isFinite), id);
      }
    }
    assert.equal(at, models.length, `${name}.bin has other data`);
  });
}

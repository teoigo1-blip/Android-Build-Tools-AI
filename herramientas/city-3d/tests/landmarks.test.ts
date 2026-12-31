import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { onMap, SIZES } from "../src/lib/city-maker/area";
import { fromRows, GLASS, UNIT, unpack } from "../src/lib/city-maker/landmarks";
import { pack } from "../tools/landmarks/file";
import { landmarkList } from "../tools/landmarks/list";
import { build, loadModel, modelled, readPlaces, readRows } from "../tools/landmarks/places";

// Nobody can review these binary files in a pull request, so everything that the app trusts is checked here.
const index = fromRows(readRows());
const model = async (id: string) => new Uint8Array(gunzipSync(await readFile(`public/projects/landmarks/${id}.bin`)));

test("the index has safe, unique names and places on the map", () => {
  assert.equal(new Set(index.map(({ id }) => id)).size, index.length);
  for (const { id, name, spanish, city, lat, lon, size } of index) {
    assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    for (const text of [name, spanish, city]) {
      assert.equal(typeof text, "string", id);
      assert.doesNotMatch(text, /[<>\p{Cc}\u202a-\u202e\u2066-\u2069]|https?:/u, id);
    }
    assert.ok(onMap(lat, lon), id);
    assert.ok((SIZES as readonly number[]).includes(size), id);
  }
});

test("the folder holds the models of the index and nothing else", async () => {
  const expected = ["index.json", ...index.filter(({ drawn }) => drawn).map(({ id }) => `${id}.bin`)];
  assert.deepEqual((await readdir("public/projects/landmarks")).sort(), expected.sort());
});

test("LANDMARKS.md is up to date: run bun run landmark list", async () => {
  assert.equal(await readFile("LANDMARKS.md", "utf8"), landmarkList(index));
});

test("the list of places and the index hold the same landmarks", () => {
  const places = [...readPlaces()].map(([id, { en, name, city }]) => [id, en, name, city]);
  assert.deepEqual(index.map(({ id, name, spanish, city }) => [id, name, spanish, city]), places);
});

test("the files of our models match their code: run bun run landmark bake <id>", async () => {
  for (const id of modelled()) {
    const it = await loadModel(id), row = index.find((l) => l.id === id);
    assert.ok(row?.drawn, `${id} is not in the index`);
    assert.deepEqual([row.lat, row.lon], [+it.lat.toFixed(5), +it.lon.toFixed(5)], id);
    if (it.size) assert.equal(row.size, it.size, id);
    const { data } = pack(build(id, it));
    assert.ok(gunzipSync(data).equals(await model(id)), `${id}.bin is not what its model makes`);
  }
});

test("every model has the declared numbers, valid colours and triangles inside its points", async () => {
  for (const { id, size } of index.filter(({ drawn }) => drawn)) {
    const bytes = await model(id);
    const pieces = unpack(bytes);
    assert.ok(pieces.length > 0, id);
    const header = new Uint32Array(bytes.buffer, 0, 1)[0];
    const body = pieces.reduce((sum, p) => sum + p.points.byteLength + p.index.byteLength + p.paint.byteLength, 0);
    assert.equal(4 + header + body, bytes.length, `${id} has other data`);
    for (const { points, index: corners, paint, colors, mask, trees } of pieces) {
      for (const color of colors) assert.ok(color === GLASS || /^#[0-9a-f]{6}$/i.test(color), `${id}: ${color}`);
      assert.equal(points.length % 3, 0, id);
      assert.ok(points.every((value, i) => i % 3 === 1 || Math.abs(value * UNIT) <= size), id);
      assert.equal(corners.length, paint.length * 3, id);
      assert.ok(corners.every((i) => i < points.length / 3), id);
      assert.ok(paint.every((color) => (color & 127) < colors.length), id);
      assert.ok(mask.flat(2).every(Number.isFinite), id);
      assert.ok(trees.every((t) => [t.x, t.y, t.z, t.r].every(Number.isFinite)), id);
    }
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { START } from "../src/lib/city-maker/area";
import { emptyModel } from "../src/lib/city-maker/arrival";
import { ModelCache } from "../src/lib/city-maker/model-cache";
import { downloadCity } from "../src/lib/city-maker/source";
import { tileFile } from "../src/lib/city-maker/landmark-files";

function model(size = 600, bytes = 16) {
  const data = emptyModel(size);
  data.city.terrain = { segments: 1, heights: new Float32Array(4), minElevation: 0, relief: 0 };
  data.shade!.cells = new Uint8Array(bytes);
  return data;
}

test("a model can be relabelled and repainted, but another square or detail level needs a rebuild", () => {
  const cache = new ModelCache(), data = model();
  cache.put(START, true, data);
  assert.equal(cache.get({ ...START, name: "Tour Eiffel", look: "night" }, true), data);
  assert.equal(cache.get({ ...START, size: 400 }, true), undefined);
  assert.equal(cache.get({ ...START, lon: START.lon + 0.001 }, true), undefined);
  assert.equal(cache.get(START, false), undefined);
  assert.equal(cache.get(START, true, performance.now() + 5 * 60_000), undefined);
});

test("recent hits survive eviction and oversized models do not displace them", () => {
  const cache = new ModelCache(), data = model();
  cache.put(START, true, data);
  for (const size of [250, 400]) cache.put({ ...START, size }, true, model(size));
  assert.equal(cache.get(START, true), data);
  cache.put({ ...START, size: 1000 }, true, model(1000));
  assert.equal(cache.get({ ...START, size: 250 }, true), undefined);
  cache.put({ ...START, size: 1600 }, true, model(1600, 13 * 1024 * 1024));
  assert.equal(cache.get({ ...START, size: 1600 }, true), undefined);
  assert.equal(cache.get(START, true), data);
});

test("the total buffer budget can evict a model before the count limit", () => {
  const cache = new ModelCache();
  for (const size of [600, 400]) cache.put({ ...START, size }, true, model(size, 7 * 1024 * 1024));
  assert.equal(cache.get(START, true), undefined);
  assert.ok(cache.get({ ...START, size: 400 }, true));
});

test("incomplete downloads can be drawn but must be retried", async () => {
  const cache = new ModelCache();
  cache.put(START, true, emptyModel(START.size));
  assert.equal(cache.get(START, true), undefined);
  const offline = () => Promise.reject(new Error("offline"));
  // Without the list, and with the list but without the models.
  for (const near of [offline, async () => [["eiffel-tower", START.lat, START.lon, 100] as [string, number, number, number]]]) {
    const city = await downloadCity(START, new AbortController().signal, { near, model: offline }, tileFile);
    assert.ok(city.missingLandmarks);
    assert.deepEqual(city.landmarks, []);
  }
});

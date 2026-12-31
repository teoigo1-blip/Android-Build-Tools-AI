import assert from "node:assert/strict";
import { test } from "node:test";
import type { Area } from "../src/lib/city-maker/area";
import { downloadCity, SOURCE } from "../src/lib/city-maker/source";
import { withFetch } from "./fake-fetch";

// None of the examples, so its tiles come from the network.
const area: Area = { name: "Girona", lat: 41.9793, lon: 2.8199, size: 250, look: "day" };
const noLandmarks = { near: async () => [], model: () => Promise.reject(new Error("There are none")) };
const load = () => downloadCity(area, AbortSignal.timeout(5000), noLandmarks);
const edition = (tiles: unknown) => Response.json({ tiles });

// The address of the tiles is kept once it is good, so these come before the tests that find one.
test("the address of the tiles cannot send the server to another host", async () => {
  for (const bad of [
    "http://169.254.169.254/latest/meta-data/{z}/{x}/{y}", "http://tiles.openfreemap.org/{z}/{x}/{y}",
    "https://tiles.openfreemap.org.evil.example/{z}/{x}/{y}", "https://tiles.openfreemap.org@evil.example/{z}/{x}/{y}",
    "file:///etc/passwd", 7, undefined,
  ]) {
    const asked: string[] = [];
    await assert.rejects(withFetch((url) => (asked.push(url), edition([bad])), load), /Unexpected address/);
    assert.deepEqual([...new Set(asked)], [SOURCE], `${bad}`);
  }
});

test("a rate limit is respected instead of retried", async () => {
  let asked = 0;
  await assert.rejects(withFetch(() => (asked++, new Response(null, { status: 429 })), load), /429/);
  assert.equal(asked, 1);
});

test("when an edition of the map is withdrawn, the tiles come from the next one", async () => {
  let editions = 0;
  const city = await withFetch((url) => {
    if (url === SOURCE) return edition([`https://tiles.openfreemap.org/planet/${++editions}/{z}/{x}/{y}.pbf`]);
    return url.includes("/planet/1/") ? new Response(null, { status: 404 }) : new Response(Uint8Array.of(9));
  }, load);
  assert.equal(editions, 2);
  assert.ok(city.tiles.length > 0);
  assert.ok(city.tiles.every(({ bytes }) => bytes[0] === 9));
});

import { strict as assert } from "node:assert";
import { test } from "node:test";
import { banksOf, levelWater, SLAB } from "../src/lib/city-maker/banks";
import { buildingMesh } from "../src/lib/city-maker/buildings";
import { heightfield, type Terrain } from "../src/lib/city-maker/elevation";
import { BANK, elevationOf } from "../src/lib/city-maker/terrain";
import type { CityData, Pt, Ring } from "../src/lib/city-maker/tiles";

const ring = (pts: Pt[]): Ring => ({ pts, wall: pts.map(() => true), rim: pts.map(() => false) });
const square = (terrain: Terrain): CityData => ({
  terrain, size: 100, water: [], blocks: [], pitch: 0, tallest: 0, lines: [], landmarks: [], ground: [],
  marks: { crossings: [], junctions: [] }, decks: { spans: [], slabs: [] }, boats: { moored: [], cruising: [] },
});

test("sampling a high plateau removes isolated voids and normalizes only the selected square", () => {
  const pixels = new Float32Array(16 * 16).fill(2400);
  pixels[0] = 0;
  pixels[7 * 16 + 7] = -1500;
  const { minElevation, heights } = heightfield(pixels, 16, 3.25, 3.5, 8, 32);
  assert.equal(minElevation, 2400);
  assert.ok(heights.every((v) => v === 0));
});

test("bilinear resampling preserves a planar slope and exaggerates only gentle relief", () => {
  for (const gradient of [1, 50]) {
    const pixels = Float32Array.from({ length: 256 }, (_, i) => 2100 + gradient * (i % 16));
    const { minElevation, heights, relief } = heightfield(pixels, 16, 3.25, 3.5, 8, 32);
    assert.equal(minElevation, 2100 + 3.25 * gradient);
    assert.ok(gradient === 1 ? relief > 9 && relief <= 9.6 : relief === 400);
    assert.ok(Math.abs(heights[13] - (13 / 32) * relief) < 0.0001);
  }
});

test("a building spans the low and high points between footprint corners", () => {
  const city = square({ segments: 2, minElevation: 2300, relief: 25, heights: Float32Array.of(10, 0, 10, 10, 10, 10, 10, 25, 10) });
  city.blocks.push({ rings: [ring([[-50, -50], [50, -50], [50, 50], [-50, 50]])], base: 0, top: 8, whole: false, area: 10000, seed: 0.4 });
  const { position } = buildingMesh(city);
  for (let i = 0; i < 48; i += 12) {
    assert.ok(position[i + 1] < 0);
    assert.equal(position[i + 4], 33);
  }
});

test("skirt meets every terrain triangle and runs to the slab around all four sides", () => {
  const city = square({ segments: 2, minElevation: 0, relief: 30, heights: Float32Array.of(4, 17, 0, 2, 30, 7, 21, 14, 10) });
  const sample = elevationOf(city);
  assert.equal(sample(-25, -25), (17 + 2) / 2);
  const { earth, crust } = banksOf(city);
  assert.equal(earth.position.length, 8 * 12);
  for (let i = 0; i < earth.position.length; i += 12) {
    assert.ok(Math.abs(earth.position[i + 1] - SLAB) < 1e-5);
    assert.equal(earth.position[i + 4], crust.position[i + 1]);
    assert.equal(crust.position[i + 4], sample(crust.position[i], crust.position[i + 2]));
  }
});

test("separate lakes remain flat at different local levels", () => {
  const terrain = { segments: 10, minElevation: 0, relief: 100, heights: Float32Array.from({ length: 121 }, (_, i) => (i % 11) * 10) };
  const city = square(terrain);
  city.water = [-35, 25].map((x) => [ring([[x, -4], [x + 8, -4], [x + 8, 4], [x, 4]])]);
  levelWater(city, terrain);
  const { water } = banksOf(city);
  for (let i = 0; i < water.position.length; i += 3) {
    const [x, y, z] = water.position.subarray(i, i + 3);
    assert.ok(Math.abs(y - (x < 0 ? 10 : 70)) < 0.0001);
    assert.ok(Math.abs(elevationOf(city)(x, z) - BANK - y) < 0.0001);
  }
});

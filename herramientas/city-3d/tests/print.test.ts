import assert from "node:assert/strict";
import { test } from "node:test";
import { EXAMPLES } from "../src/lib/city-maker/area";
import { creditOf } from "../src/lib/city-maker/credit";
import { tileFile } from "../src/lib/city-maker/landmark-files";
import { prepare } from "../src/lib/city-maker/prepare";
import { printSTL } from "../src/lib/city-maker/print";
import { downloadCity, hasTiles } from "../src/lib/city-maker/source";
import { diskLandmarks } from "./disk-landmarks";

const WIDTH = 80, BASE = 2;
const near = (actual: number, expected: number, margin: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= margin, `${what}: ${actual} instead of ${expected}`);

/** The corners of a binary STL, nine numbers per triangle, once its layout and normals are checked. */
function readSTL(file: ArrayBuffer) {
  const view = new DataView(file), count = view.getUint32(80, true);
  assert.equal(file.byteLength, 84 + count * 50);
  const header = new TextDecoder().decode(new Uint8Array(file, 0, 80));
  assert.doesNotMatch(header, /^solid/i, "Some programs would read it as text");
  const points = new Float32Array(count * 9);
  let broken = 0, flipped = 0;
  for (let t = 0; t < count; t++) {
    const at = 84 + t * 50, p = points.subarray(t * 9, t * 9 + 9);
    for (let i = 0; i < 9; i++) p[i] = view.getFloat32(at + 12 + i * 4, true);
    const [x, y, z] = cross(p), l = Math.hypot(x, y, z);
    // Also catches NaN and infinity.
    if (!(l > 1e-9 && l < Infinity)) broken++;
    // Programs work out a normal left at zero.
    if (!(x * view.getFloat32(at, true) + y * view.getFloat32(at + 4, true) + z * view.getFloat32(at + 8, true) >= 0)) flipped++;
  }
  assert.equal(broken, 0, "triangles without area");
  assert.equal(flipped, 0, "normals against the winding");
  return { header, points };
}

/** Twice the area of a triangle, along its normal. */
function cross(p: Float32Array) {
  const ax = p[3] - p[0], ay = p[4] - p[1], az = p[5] - p[2], bx = p[6] - p[0], by = p[7] - p[1], bz = p[8] - p[2];
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

/** One closed surface, turned outwards, without tunnels or hollows. Points only match if they are identical. */
function checkSolid(points: Float32Array) {
  // Numbering the values of each axis first makes a point fit in one safe integer: 200,000³ < 2⁵³.
  const axes = [0, 1, 2].map(() => new Map<number, number>()), ids = new Map<number, number>();
  const corners = new Uint32Array(points.length / 3);
  const number = (map: Map<number, number>, key: number) => {
    let id = map.get(key);
    if (id === undefined) map.set(key, (id = map.size));
    return id;
  };
  for (let i = 0; i < corners.length; i++) {
    const [x, y, z] = axes.map((axis, k) => number(axis, points[i * 3 + k]));
    corners[i] = number(ids, (x * 200_000 + y) * 200_000 + z);
  }
  assert.ok(axes.every(({ size }) => size <= 200_000), "too detailed for this check");

  const group = Uint32Array.from({ length: ids.size }, (_, i) => i);
  const root = (i: number) => {
    while (group[i] !== i) i = group[i] = group[group[i]];
    return i;
  };
  const sides = new Float64Array(corners.length), reversed = new Float64Array(corners.length);
  let pieces = ids.size;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i], b = corners[i % 3 === 2 ? i - 2 : i + 1], from = root(a), to = root(b);
    sides[i] = a * ids.size + b;
    reversed[i] = b * ids.size + a;
    if (from !== to) {
      group[from] = to;
      pieces--;
    }
  }
  // Every side is used once in each direction: no gaps, no third triangle and no triangle turned over.
  sides.sort();
  reversed.sort();
  let repeated = 0, open = 0;
  for (let i = 0; i < sides.length; i++) {
    if (sides[i] === sides[i + 1]) repeated++;
    if (sides[i] !== reversed[i]) open++;
  }
  assert.equal(repeated, 0, "sides shared by too many triangles");
  assert.equal(open, 0, "open sides, or triangles turned over");
  assert.equal(pieces, 1, "loose pieces");
  assert.equal(ids.size - sides.length / 2 + sides.length / 3, 2, "Euler characteristic of a solid without tunnels");
}

/** The outer measures, the flat floor and the thickness that every print needs. */
function checkBlock(points: Float32Array) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let volume = 0, floor = 0, lowest = Infinity;
  for (let i = 0; i < points.length; i++) {
    min[i % 3] = Math.min(min[i % 3], points[i]);
    max[i % 3] = Math.max(max[i % 3], points[i]);
  }
  for (let i = 0; i < points.length; i += 9) {
    const p = points.subarray(i, i + 9), [x, y, z] = cross(p);
    volume += (x * p[0] + y * p[1] + z * p[2]) / 6;
    if (p[2] === 0 && p[5] === 0 && p[8] === 0) floor -= z / 2;
    // Up, but not an upright wall with rounded corners.
    else if (z > 1e-3 * Math.hypot(x, y)) lowest = Math.min(lowest, p[2], p[5], p[8]);
  }
  near(max[0] - min[0], WIDTH, 0.001, "width");
  near(max[1] - min[1], WIDTH, 0.001, "depth");
  assert.equal(min[2], 0);
  near(floor, WIDTH ** 2, 0.5, "area of the floor");
  assert.ok(lowest >= BASE - 0.001, `the base is ${lowest} mm thick`);
  assert.ok(volume >= WIDTH ** 2 * BASE - 0.5 && volume < WIDTH ** 2 * max[2], `volume: ${volume}`);
  return { centre: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2], top: max[2], lowest };
}

/** Height of the print over a point. */
function heightAt(points: Float32Array, x: number, y: number) {
  let height = -Infinity;
  for (let i = 0; i < points.length; i += 9) {
    const p = points.subarray(i, i + 9), area = cross(p)[2];
    if (area <= 0) continue;
    const u = ((p[3] - x) * (p[7] - y) - (p[4] - y) * (p[6] - x)) / area;
    const v = ((p[6] - x) * (p[1] - y) - (p[7] - y) * (p[0] - x)) / area;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) height = Math.max(height, u * p[2] + v * p[5] + (1 - u - v) * p[8]);
  }
  return height;
}

test("the Eiffel Tower prints as one closed solid at the scale of its square", async () => {
  const area = { ...EXAMPLES[0], look: "day" } as const, scale = WIDTH / area.size;
  const { city, shell, marks, deck, banks } = await prepare(
    await downloadCity(area, new AbortController().signal, diskLandmarks, tileFile), 0,
  );
  const credit = creditOf(city);
  const { header, points } = readSTL(printSTL({ size: city.size, terrain: city.terrain, water: banks.water, buildings: [shell, marks, deck], credit }, WIDTH));
  assert.match(header, /OpenStreetMap/);
  checkSolid(points);
  const { centre, top, lowest } = checkBlock(points);

  let tip = 1, peak = 2;
  for (let i = 1; i < marks.position.length; i += 3) if (marks.position[i] > marks.position[tip]) tip = i;
  for (let i = 2; i < points.length; i += 3) if (points[i] > points[peak]) peak = i;
  const tower = marks.position[tip] * scale;
  assert.ok(tower > 40, "the test needs its tower");
  // The mast is thinner than a grid cell. The reinforced tip should still reach its full height.
  assert.ok(top - lowest > tower - 0.5 && top - lowest < tower + 1, `${top - lowest} mm for a tower of ${tower} mm`);
  near(points[peak - 2] - centre[0], marks.position[tip - 1] * scale, 1, "tower, to the east");
  near(points[peak - 1] - centre[1], -marks.position[tip + 1] * scale, 1, "tower, to the north");
});

test("slopes, water and buildings keep their place and height, with north at +Y", () => {
  // It rises to the west and, more gently, to the north.
  const ground = (x: number, z: number) => (50 - x) * 0.1 + (50 - z) * 0.05;
  const sheet = (x0: number, z0: number, x1: number, z1: number, y: number) => [x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0];
  const quad = [0, 1, 2, 0, 2, 3];
  // Walls of a tower in the north-east, from its foundation to its roof.
  const foot = sheet(20, -40, 40, -20, 0), roof = sheet(20, -40, 40, -20, 30);
  const walls = [0, 1, 2, 3].flatMap((a) => { const b = (a + 1) % 4; return [a, b, b + 4, a, b + 4, a + 4]; });
  const input = {
    size: 100,
    terrain: { segments: 2, minElevation: 0, relief: 15, heights: Float32Array.from({ length: 9 }, (_, i) => ground((i % 3) * 50 - 50, Math.floor(i / 3) * 50 - 50)) },
    water: { position: Float32Array.from(sheet(-30, 10, -10, 30, 4)), index: Uint16Array.from(quad) },
    buildings: [
      { position: Float32Array.from([...foot, ...roof]), index: Uint32Array.from([...walls, ...quad.map((i) => i + 4)]) },
      // A low one without an index, in the south-east.
      { position: Float32Array.from(quad.flatMap((i) => sheet(20, 20, 40, 40, 12).slice(i * 3, i * 3 + 3))), index: null },
    ],
    credit: "© OpenStreetMap contributors",
  };
  const before = structuredClone(input);
  const { points } = readSTL(printSTL(input, WIDTH));
  assert.deepEqual(input, before, "The page still draws these arrays");
  checkSolid(points);
  const { centre } = checkBlock(points), scale = WIDTH / input.size;
  const height = (x: number, z: number) => heightAt(points, centre[0] + x * scale, centre[1] - z * scale);
  const datum = height(0, 0) - ground(0, 0) * scale;
  for (const [what, x, z, y] of [
    ["north-west", -45, -45, ground(-45, -45)], ["south-west", -45, 45, ground(-45, 45)],
    ["north-east", 45, -45, ground(45, -45)], ["south-east", 45, 45, ground(45, 45)],
    ["tall building", 30, -30, 30], ["low building", 30, 30, 12],
  ] as const) near(height(x, z) - datum, y * scale, 0.25, what);
  assert.ok(height(-20, 20) < datum + (ground(-10, 30) - 1) * scale, "the lake lies under its shore");
});

test("crossing roads leave a single groove and the floor stays flat", () => {
  const { header, points } = readSTL(printSTL({
    size: 400, water: { position: new Float32Array() }, buildings: [],
    lines: [
      { kind: "minor", level: 0, oneway: 0, pts: [[-200, 0], [200, 0]] },
      { kind: "minor", level: 0, oneway: 0, pts: [[0, -200], [0, 200]] },
    ],
    credit: "© OpenStreetMap contributors, Overture Maps Foundation, EUBUCCO, Mapzen Terrain Tiles",
  }, WIDTH));
  assert.match(header, /EUBUCCO, Mapzen/);
  const road = heightAt(points, WIDTH / 2, WIDTH / 4);
  near(road, 2.4, 0.001, "road");
  near(heightAt(points, WIDTH / 2, WIDTH / 2), road, 0.001, "crossing");
  near(heightAt(points, WIDTH / 4, WIDTH / 4) - road, 0.4, 0.001, "engraving");
});

// Tokyo uses live map tiles. Keep the regression suite independent of the tile server.
for (const example of EXAMPLES.slice(1).filter(hasTiles)) {
  test(`the printed skyline of ${example.name} reaches the highest feature`, async () => {
    const area = { ...example, look: "day" } as const;
    const { city, shell, marks, deck, banks } = await prepare(
      await downloadCity(area, new AbortController().signal, diskLandmarks, tileFile), 0,
    );
    const file = printSTL({
      size: city.size, lines: city.lines, water: banks.water, buildings: [shell, marks, deck], credit: creditOf(city),
    }, WIDTH);
    const stl = new DataView(file);
    let top = 0;
    for (let i = 84; i < file.byteLength; i += 50) {
      top = Math.max(top, stl.getFloat32(i + 20, true), stl.getFloat32(i + 32, true), stl.getFloat32(i + 44, true));
    }
    assert.ok(city.tallest > 0);
    near(top, city.tallest * WIDTH / city.size + 2.4, 1, "skyline above the base and engraved water");
  });
}

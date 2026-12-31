import assert from "node:assert/strict";
import { test } from "node:test";
import { EXAMPLES } from "../src/lib/city-maker/area";
import { buildingMesh } from "../src/lib/city-maker/buildings";
import { tileFile } from "../src/lib/city-maker/landmark-files";
import { mesher } from "../src/lib/city-maker/mesh";
import { loadCity } from "../src/lib/city-maker/tiles";
import { wallsOf } from "../src/lib/city-maker/walls";
import { diskLandmarks } from "./disk-landmarks";

type Mesh = ReturnType<typeof buildingMesh>;

/** The walls of a mesh: two ends on the map, two heights, and the windows. */
function wallsIn({ position: p, normal: n, index, tags, uvs }: Mesh) {
  const walls = [];
  for (let i = 0; i < index.length; i += 3) {
    const k = index[i];
    if (tags[k] >= 6 || n[k * 3 + 1] || index[i + 3] !== k || p[k * 3] !== p[k * 3 + 3] || p[k * 3 + 2] !== p[k * 3 + 5]) continue;
    walls.push({ a: [p[k * 3], p[k * 3 + 2]], b: [p[k * 3 + 6], p[k * 3 + 8]], low: p[k * 3 + 1], high: p[k * 3 + 4], tag: tags[k], uv: [...uvs.slice(k * 2, k * 2 + 2), ...uvs.slice(k * 2 + 4, k * 2 + 6)] });
  }
  return walls;
}

/** Square metres where two walls that look the same way share a plane. */
function flicker(mesh: Mesh) {
  const walls = wallsIn(mesh);
  let sum = 0;
  walls.forEach(({ a, b, low, high }, i) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    for (let k = i + 1; k < walls.length; k++) {
      const o = walls[k], tall = Math.min(high, o.high) - Math.max(low, o.low);
      if (tall < 0.1) continue;
      const off = (p: number[]) => Math.abs((p[0] - a[0]) * dz - (p[1] - a[1]) * dx), along = (p: number[]) => (p[0] - a[0]) * dx + (p[1] - a[1]) * dz;
      if (off(o.a) > 0.05 || off(o.b) > 0.05) continue;
      const wide = Math.min(l, along(o.b)) - Math.max(0, along(o.a));
      if (along(o.b) > along(o.a) && wide > 0.1) sum += wide * tall;
    }
  });
  return sum;
}

test("no two walls of New York share a plane, which made its towers flicker", async () => {
  const spot = EXAMPLES.find(({ name }) => name === "New York")!;
  const city = await loadCity({ ...spot, look: "sunset" }, new AbortController().signal, diskLandmarks, tileFile);
  assert.ok(city.blocks.length > 1000);
  assert.ok(flicker(buildingMesh(city)) < 1);
});

test("the higher wall hides the lower one, whose windows stay in place", () => {
  const drawn = mesher(), { mesh, finish } = wallsOf(drawn);
  mesh.wall([0, 0], [20, 0], 0, 10, 1, false, [0, 0, 20, 10]);
  mesh.wall([5, 0], [10, 0], 0, 30, 2);
  // Back to back with the others, and a metre behind: neither is touched.
  mesh.wall([20, 0], [0, 0], 0, 10, 3);
  mesh.wall([0, 1], [20, 1], 0, 10, 4);
  finish();
  const walls = wallsIn(drawn.data()), cut = walls.filter((w) => w.tag === 1);
  assert.deepEqual(walls.map((w) => w.tag), [1, 1, 2, 3, 4]);
  assert.deepEqual(cut.map(({ a, b }) => [Math.round(a[0]), Math.round(b[0])]), [[0, 5], [10, 20]]);
  for (const { a, b, uv } of cut) assert.ok(Math.abs(uv[0] - a[0]) < 1e-4 && Math.abs(uv[2] - b[0]) < 1e-4);
});

test("of two equal walls one is left", () => {
  const drawn = mesher(), { mesh, finish } = wallsOf(drawn);
  for (const tag of [1, 2]) mesh.wall([0, 0], [20, 0], 0, 10, tag);
  finish();
  assert.deepEqual(wallsIn(drawn.data()).map((w) => w.tag), [1]);
});

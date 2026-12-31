import assert from "node:assert/strict";
import { test } from "node:test";
import { PbfWriter } from "pbf";
import { EXAMPLES } from "../src/lib/city-maker/area";
import { tileFile } from "../src/lib/city-maker/landmark-files";
import { decodeCity, loadCity } from "../src/lib/city-maker/tiles";
import { buildingMesh } from "../src/lib/city-maker/buildings";
import { diskLandmarks } from "./disk-landmarks";

/** A tile with nothing but the names of places, at so many metres east of the centre of the square. */
function named(places: [kind: string, metres: number, names: Record<string, string>][]) {
  const extent = 4096, side = 2000, tile = new PbfWriter();
  tile.writeMessage(3, (_, layer) => {
    const keys: string[] = [], values: string[] = [];
    const at = (list: string[], text: string) => (list.includes(text) ? list.indexOf(text) : list.push(text) - 1);
    layer.writeVarintField(15, 2);
    layer.writeStringField(1, "place");
    for (const [kind, metres, names] of places) {
      const tags = Object.entries({ class: kind, ...names }).flatMap(([key, value]) => [at(keys, key), at(values, value)]);
      layer.writeMessage(2, (_, feature) => {
        feature.writePackedVarint(2, tags);
        feature.writeVarintField(3, 1);
        // Move to one point, from the corner: both numbers in zigzag.
        feature.writePackedVarint(4, [9, 2 * Math.round(extent * (0.5 + metres / side)), extent]);
      }, undefined);
    }
    for (const key of keys) layer.writeStringField(3, key);
    for (const value of values) layer.writeMessage(4, (text, v) => v.writeStringField(1, text), value);
    layer.writeVarintField(5, extent);
  }, undefined);
  return { lat: 24.478, lon: 118.078, size: 1000, cx: 0.5, cy: 0.5, metres: side, tiles: [{ x: 0, y: 0, bytes: new Uint8Array(tile.finish()) }], landmarks: [], missingLandmarks: false };
}

test("the map names a place after its city, or after the neighbourhood when the city is far", async () => {
  const town = async (...places: Parameters<typeof named>[0]) => (await decodeCity(named(places))).town;
  assert.equal(await town(["neighbourhood", 300, { name: "Near" }], ["city", 700, { name: "厦门市", "name:en": "Xiamen" }]), "Xiamen");
  assert.equal(await town(["suburb", 100, { name: "Lujiazui" }], ["city", 900, { name: "Pudong" }]), "Lujiazui");
  assert.equal(await town(["city", 100, {}], ["state", 0, { name: "Fujian" }], ["hamlet", 900, { name: "سد", "name:latin": "Sad" }]), "Sad");
  assert.equal(await town(), undefined);
});

test("the two halves of a Granollers building share height, footprint and wall colour", async () => {
  const spot = EXAMPLES.find(({ name }) => name === "Granollers")!;
  const city = await loadCity({ ...spot, size: 1000, look: "day" }, new AbortController().signal, diskLandmarks, tileFile);
  // This 41 m edge lies along the boundary of tiles 8295/6105 and 8295/6106.
  const halves = city.blocks.filter(({ rings: [{ pts, wall }] }) =>
    pts.some(([x, z], i) => {
      const [end] = pts[(i + 1) % pts.length];
      return !wall[i] && Math.abs(z - 97.046) < 0.01 && Math.min(x, end) < -450 && Math.max(x, end) > -430;
    }),
  );
  assert.equal(halves.length, 2);
  const [a, b] = halves;
  assert.equal(a.top, b.top);
  assert.equal(a.seed, b.seed);
  assert.equal(a.area, b.area);
  assert.ok(Math.abs(a.area - 1207.75) < 0.1);
  const mesh = buildingMesh(city);
  assert.ok(mesh.index.length > 0);
  assert.ok(mesh.index.every((i) => i < mesh.position.length / 3));
  assert.ok(mesh.position.every(Number.isFinite));
  assert.ok(mesh.normal.every(Number.isFinite));
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { PbfWriter } from "pbf";
import { EXAMPLES } from "../src/lib/city-maker/area";
import { creditOf } from "../src/lib/city-maker/credit";
import { fetchHeights, surveyor } from "../src/lib/city-maker/heights";
import { tileFile } from "../src/lib/city-maker/landmark-files";
import { fetchWithin } from "../src/lib/city-maker/request";
import { downloadCity } from "../src/lib/city-maker/source";
import { decodeCity, type Pt } from "../src/lib/city-maker/tiles";
import { withFetch } from "./fake-fetch";
import { diskLandmarks } from "./disk-landmarks";

type Box = [x0: number, y0: number, x1: number, y1: number, height: number];
/** A tile of the registry with rectangular buildings, in units of the tile. */
function registryTile(boxes: Box[]) {
  const pbf = new PbfWriter();
  pbf.writeMessage(3, (_, layer) => {
    layer.writeVarintField(15, 2);
    layer.writeStringField(1, "buildings");
    boxes.forEach(([x0, y0, x1, y1], i) => layer.writeMessage(2, (__, f) => {
      const z = (v: number) => (v << 1) ^ (v >> 31), w = x1 - x0, h = y1 - y0;
      f.writePackedVarint(2, [0, i]);
      f.writeVarintField(3, 3);
      f.writePackedVarint(4, [9, z(x0), z(y0), 26, z(w), 0, 0, z(h), z(-w), 0, 15]);
    }, undefined));
    layer.writeStringField(3, "height");
    for (const [, , , , height] of boxes) layer.writeMessage(4, (__, value) => value.writeDoubleField(3, height), undefined);
    layer.writeVarintField(5, 4096);
  }, undefined);
  return new Uint8Array(pbf.finish());
}
/** One unit of the tile is a metre, and the model is centred on its corner. */
const place = { cx: 0, cy: 0, metres: 4096, size: 1000 };
const survey = (boxes: Box[]) => surveyor([{ x: 0, y: 0, bytes: registryTile(boxes) }], place);
const outline = (x0: number, y0: number, x1: number, y1: number) => [{ rings: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Pt[]], area: (x1 - x0) * (y1 - y0) }];

test("a building takes the middle height of what the registry has under it, and none when it is mostly missing", () => {
  const ask = survey([[100, 100, 120, 120, 21.3], [120, 100, 125, 120, 4.1]]);
  assert.equal(ask(outline(101, 99, 126, 121)), 21.3);
  assert.equal(ask(outline(100, 100, 200, 120)), undefined);
  assert.equal(ask(outline(300, 300, 320, 320)), undefined);
});

test("heights written as floors of 2.5 m become real storeys, and measured ones stay", () => {
  const row = (heights: number[]) => heights.map((h, i): Box => [i * 20, 0, i * 20 + 20, 20, h]);
  assert.equal(survey(row([10, 12.5, 5, 7.5, 25]))(outline(0, 0, 20, 20)), 12);
  assert.equal(survey(row([10, 12.5, 5, 7.5, 25.2]))(outline(0, 0, 20, 20)), 10);
});

test("the registry fills in what the map lacks, and both halves of a building across two tiles still match", async () => {
  const spot = EXAMPLES.find(({ name }) => name === "Granollers")!;
  const map = await downloadCity({ ...spot, size: 1000, look: "day" }, new AbortController().signal, diskLandmarks, tileFile);
  const plain = await decodeCity(map);
  // One height above the border of the tiles and another one below it.
  const heights = map.tiles.map(({ x, y }) => ({ x, y, bytes: registryTile([[0, 0, 4096, 4096, y === 6105 ? 31.7 : 33.9]]) }));
  const city = await decodeCity({ ...map, heights });
  assert.equal(plain.surveyed, false);
  assert.equal(city.surveyed, true);
  assert.ok(creditOf(city).includes("EUBUCCO") && !creditOf(plain).includes("EUBUCCO"));
  const isNew = city.blocks.filter(({ top }) => top === 31.7 || top === 33.9);
  assert.ok(isNew.length > 100);
  // What the map does know is left alone.
  assert.ok(city.blocks.every(({ top }, i) => top === 31.7 || top === 33.9 || top === plain.blocks[i].top));
  const halves = city.blocks.filter(({ rings: [{ pts, wall }] }) => pts.some(([x, z], i) => {
    const [end] = pts[(i + 1) % pts.length];
    return !wall[i] && Math.abs(z - 97.046) < 0.01 && Math.min(x, end) < -450 && Math.max(x, end) > -430;
  }));
  assert.equal(halves.length, 2);
  assert.equal(halves[0].top, halves[1].top);
  // A damaged tile must not take the city with it.
  const damaged = await decodeCity({ ...map, heights: [{ ...heights[0], bytes: new Uint8Array(50).fill(255) }] });
  assert.deepEqual(damaged.blocks.map((b) => b.top), plain.blocks.map((b) => b.top));
});

test("nothing is asked outside Europe, and a failure leaves the city without the registry", async () => {
  let asked = 0;
  const load = (lat: number, lon: number) => withFetch(() => (asked++, new Response(null, { status: 503 })), () =>
    fetchHeights({ name: "", lat, lon, size: 250, look: "day" }, AbortSignal.timeout(3000)));
  assert.deepEqual(await load(40.7, -74), []);
  assert.equal(asked, 0);
  assert.equal(await load(40.4, -3.7), undefined);
  assert.equal(await load(40.4, -3.7), undefined);
  assert.equal(asked, 2, "a failure is not remembered");
});

test("a server that ignores the range does not send the whole file", async () => {
  await assert.rejects(withFetch(() => new Response("everything"), () => fetchWithin("https://example.com/big", 1000, undefined, [0, 4])), /pieces/);
  const some = await withFetch(() => new Response("ever", { status: 206 }), () => fetchWithin("https://example.com/big", 1000, undefined, [0, 4]));
  assert.equal(some.length, 4);
});

import { strict as assert } from "node:assert";
import { test } from "node:test";
import sharp from "sharp";
import { SIZES, type Area } from "../src/lib/city-maker/area";
import { withFetch } from "./fake-fetch";
import { tilePixels } from "../src/lib/city-maker/card-ink";
import { cardPath, parseCard } from "../src/lib/city-maker/card-url";
import { fetchTerrain, terrainTiles } from "../src/lib/city-maker/elevation";

const area: Area = { name: "Machu Picchu", lat: -13.16325, lon: -72.5453, size: SIZES[0], look: "day" };

/** A tile in the Terrarium encoding, at the same height everywhere. */
const terrarium = (metres: number, edge = 256) => {
  const v = metres + 32768, background = { r: Math.floor(v / 256), g: Math.floor(v % 256), b: Math.round((v % 1) * 256) };
  return sharp({ create: { width: edge, height: edge, channels: 3, background } }).png().toBuffer();
};

test("the card address keeps the shared coordinates", () => {
  const file = decodeURIComponent(cardPath(area).split("/").at(-1)!);
  assert.deepEqual(parseCard(file), area);
  assert.equal(parseCard(file.replace("-13.16325", "-13.1633")), undefined);
});

test("the server decodes elevation without changing its colour channels", async () => {
  const rgba = await tilePixels(new Uint8Array(await terrarium(2430.5)), 256);
  assert.equal(rgba.length, 256 * 256 * 4);
  assert.equal(rgba[0] * 256 + rgba[1] + rgba[2] / 256 - 32768, 2430.5);
  await assert.rejects(tilePixels(new Uint8Array(await terrarium(0)), 128));
});

test("a missing tile gives flat ground, and a later visit gets the terrain", async () => {
  const real = globalThis.fetch, png = new Uint8Array(await terrarium(2430.5));
  try {
    globalThis.fetch = (async () => new Response(null, { status: 503 })) as unknown as typeof fetch;
    assert.equal(await fetchTerrain(area, 8, AbortSignal.timeout(3000), tilePixels), undefined);
    globalThis.fetch = (async () => new Response(png)) as unknown as typeof fetch;
    assert.equal((await fetchTerrain(area, 8, AbortSignal.timeout(3000), tilePixels))?.minElevation, 2430.5);
  } finally {
    globalThis.fetch = real;
  }
});

test("the sharp elevation is used where it exists, and the world one covers all of a square elsewhere", async () => {
  const sharpTile = new Uint8Array(await sharp(await terrarium(12.5, 512)).webp({ lossless: true }).toBuffer());
  const world = new Uint8Array(await terrarium(40.25)), asked: string[] = [];
  const load = (place: Partial<Area>, has: (nth: number) => boolean) => {
    let nth = 0;
    return withFetch((url) => {
      asked.push(url);
      if (!url.includes("mapterhorn")) return new Response(world);
      return has(nth++) ? new Response(sharpTile) : new Response(null, { status: 404 });
    }, () => fetchTerrain({ ...area, ...place }, 8, AbortSignal.timeout(3000), tilePixels));
  };
  const good = await load({ lat: 37.984, lon: -1.128 }, () => true);
  assert.deepEqual([good?.minElevation, good?.credit], [12.5, "Mapterhorn"]);
  assert.ok(asked.every((url) => url.startsWith("https://tiles.mapterhorn.com/")));
  // On the corner of four tiles, one of which is missing.
  const corner = { lat: 0, lon: 0 };
  assert.equal(terrainTiles({ ...area, ...corner }).tiles.length, 4);
  const mixed = await load(corner, (nth) => nth !== 2);
  assert.deepEqual([mixed?.minElevation, mixed?.credit], [40.25, "Mapzen Terrain Tiles"]);
});

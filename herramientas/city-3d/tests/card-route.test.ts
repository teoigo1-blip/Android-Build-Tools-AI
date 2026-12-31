import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { GET } from "../src/app/projects/card/[file]/route";
import { EXAMPLES, type Area } from "../src/lib/city-maker/area";
import { renderCard, renderNameCard } from "../src/lib/city-maker/card";
import { cardPath } from "../src/lib/city-maker/card-url";
import { serverLandmarks, tileFile } from "../src/lib/city-maker/landmark-files";
import { loadCity } from "../src/lib/city-maker/tiles";
import { withFetch } from "./fake-fetch";

const get = (path: string) =>
  GET(new Request(`https://example.com${path}`), { params: Promise.resolve({ file: path.split("?")[0].split("/").pop()! }) });
const down = () => new Response(null, { status: 429 });
const card = (area: Partial<Area>) => cardPath({ ...EXAMPLES[0], look: "day", ...area });

const same = async (response: Response, expected: Buffer, what: string) =>
  assert.ok(Buffer.from(await response.arrayBuffer()).equals(expected), `${what} got the picture of something else`);

/** The plain picture with the name and coordinates of `area`, which nobody may keep. */
async function showsOnlyTheName(response: Response, area: Area) {
  assert.equal(response.status, 200, area.name);
  assert.equal(response.headers.get("location"), null, area.name);
  assert.equal(response.headers.get("cache-control"), "no-store", area.name);
  await same(response, await renderNameCard(area), area.name);
}

test("only the exact address of a card draws one", async () => {
  const good = card({});
  let asked = 0;
  for (const path of [
    `${good}?x=1`, good.replace(".jpg", ".png"), good.replace("_600_", "_601_"), good.replace("Eiffel", "%20Eiffel"),
    "/city/projects/card/..%2F..%2Fpackage.json", "/city/projects/card/%E0%A4%A", "/city/projects/card/%00.jpg",
    "/city/projects/card/5_NaN_0.00000_600_day_x.jpg", "/city/projects/card/__proto__",
  ]) {
    assert.equal((await withFetch(() => (asked++, down()), () => get(path))).status, 404, path);
  }
  assert.equal(asked, 0);
});

test("a card without elevation is a JPEG that is soon drawn again", async () => {
  const response = await withFetch(down, () => get(card({})));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/jpeg");
  assert.equal(response.headers.get("cache-control"), "public, max-age=60");
  const { format, width, height } = await sharp(await response.arrayBuffer()).metadata();
  assert.deepEqual([format, width, height], ["jpeg", 1200, 630]);
});

test("a flood of cards gets pictures with the name instead of an endless queue", async () => {
  let release = () => {};
  const open = new Promise<void>((resolve) => (release = resolve));
  const asked: string[] = [];
  await withFetch(async (url) => {
    asked.push(url);
    await open;
    return down();
  }, async () => {
    // One is drawn and 30 wait: the rest are turned away at once.
    const all = Array.from({ length: 40 }, (_, i) => get(card({ name: "", lat: 10 + i, lon: 20 })));
    const rejected = await Promise.all(all.slice(31));
    for (const [i, response] of rejected.entries()) await showsOnlyTheName(response, { ...EXAMPLES[0], name: "", lat: 41 + i, lon: 20, look: "day" });
    assert.ok(asked.length < 10, "the ones that wait ask for nothing yet");
    release();
    assert.ok((await Promise.all(all)).every(({ headers }) => headers.get("cache-control") === "no-store"));
  });
});

test("cards asked for at once show their own place, name, size and look", { timeout: 120_000 }, async () => {
  const [eiffel, , , colosseum, , taj] = EXAMPLES;
  // The tiles of these are in the repository. Each of the first ones differs from another in one thing.
  const drawn: Area[] = [
    { ...eiffel, look: "snow" }, { ...eiffel, look: "blueprint" }, { ...eiffel, look: "snow", name: "Torre Eiffel" },
    { ...eiffel, look: "snow", size: 400 }, { ...taj, look: "day" }, { ...colosseum, look: "sunset" },
  ];
  // The map does not answer for these.
  const failed: Area[] = [
    { name: "Bad Säckingen", lat: 47.55305, lon: 7.94888, size: 1000, look: "snow" },
    { name: "Hakodate", lat: 41.76414, lon: 140.71323, size: 1000, look: "day" },
  ];
  await withFetch(down, async () => {
    const all = [failed[0], ...drawn, failed[1]];
    const responses = await Promise.all(all.map((area) => get(cardPath(area))));
    let models = 0;
    for (const [i, area] of all.entries()) {
      // A slow computer may run out of time for the last ones.
      if (failed.includes(area) || responses[i].headers.get("cache-control") === "no-store") {
        await showsOnlyTheName(responses[i], area);
        continue;
      }
      models++;
      // Drawn apart from the route, its queue and its memory.
      const city = await loadCity(area, AbortSignal.timeout(5000), serverLandmarks, tileFile, Promise.resolve(undefined));
      await same(responses[i], await renderCard(city, area), `${area.name}, ${area.size} m, ${area.look}`);
    }
    assert.ok(models > 0, "some are drawn in time");
  });
});

test("cards that take too long show their own name, not another place", async () => {
  const real = globalThis.setTimeout;
  // The patience of the route runs out at once.
  globalThis.setTimeout = ((job: () => void, ms?: number) => real(job, ms === 8000 ? 0 : ms)) as typeof setTimeout;
  let release = () => {};
  const open = new Promise<void>((resolve) => (release = resolve));
  try {
    await withFetch(async () => (await open, down()), async () => {
      const places: Area[] = [
        { name: "Eiffel Tower", lat: 48.85, lon: 2.4, size: 600, look: "snow" },
        { name: "Mont Saint-Michel", lat: 48.63605, lon: -1.51147, size: 600, look: "snow" },
        { name: "Hakodate", lat: 41.76414, lon: 140.71323, size: 1000, look: "day" },
        { name: "Bad Säckingen", lat: 47.55305, lon: 7.94888, size: 1000, look: "snow" },
      ];
      const responses = await Promise.all(places.map((area) => get(cardPath(area))));
      for (const [i, area] of places.entries()) await showsOnlyTheName(responses[i], area);
      const pictures = await Promise.all(places.map(renderNameCard));
      assert.equal(new Set(pictures.map((jpg) => jpg.toString("base64"))).size, places.length);
      // Let the four finish before the network comes back.
      globalThis.setTimeout = real;
      release();
      await Promise.all(places.map((area) => get(cardPath(area))));
    });
  } finally {
    globalThis.setTimeout = real;
  }
});

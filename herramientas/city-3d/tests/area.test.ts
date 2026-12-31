import assert from "node:assert/strict";
import { test } from "node:test";
import { areaQuery, EXAMPLES, LOOKS, NOWHERE, parseArea, project, SIZES } from "../src/lib/city-maker/area";
import { cardPath, parseCard } from "../src/lib/city-maker/card-url";

test("shared links and cards preserve locations up to the Mercator limit", () => {
  for (const lat of [-85.05112878, 85.02, 85.05112878]) {
    for (const look of LOOKS) for (const size of SIZES) {
      const area = { name: "Ålesund & 東京", lat, lon: -180, look, size };
      const shared = parseArea(new URLSearchParams(areaQuery(area)));
      assert.deepEqual(shared, { ...area, lat: Number(lat.toFixed(5)) });
      const file = decodeURIComponent(cardPath(shared).split("/").pop()!);
      assert.deepEqual(parseCard(file), shared);
    }
  }
});

test("incomplete or out-of-range coordinates fall back to the default example", () => {
  for (const at of ["0,", ",0", "0,0,1", "85.06,0", "0,-181", "NaN,0"]) {
    assert.deepEqual(parseArea(new URLSearchParams({ at, look: "day" })), { ...EXAMPLES[0], look: "day" });
  }
});

test("projection crosses the date line by the short route", () => {
  const [x, y] = project({ lat: 0, lon: 179.999 }, { lat: 0, lon: -179.999 });
  assert.ok(Math.abs(x - 222.64) < 0.01);
  assert.equal(y, 0);
});

test("a name from a link cannot turn the text around it or carry control characters", () => {
  const named = (q: string) => parseArea(new URLSearchParams({ q, at: "1,2" })).name;
  assert.equal(named("Gi\u0000ro\u202ena\u2066\n"), "Girona");
  assert.equal(named("\u202e \u0007"), NOWHERE);
  assert.equal(named("القاهرة"), "القاهرة");
  // The cut at 60 falls in the middle of the last emoji.
  assert.equal(named("a".repeat(59) + "🏰"), "a".repeat(59));
  assert.equal(named("a".repeat(5000)).length, 60);
});

test("hostile links always give an area whose link and card can be read back", () => {
  for (const q of ["<script>alert(1)</script>", "\"><img src=x onerror=alert(1)>", "../../etc/passwd", "a_b_c.jpg", "%00%2F", "&amp;<b>", "e" + "\u0301".repeat(50), "🏰".repeat(40)]) {
    for (const [size, look] of [["1e9", "constructor"], ["-1", "__proto__"], ["NaN", ""]]) {
      const area = parseArea(new URLSearchParams({ q, at: "41.6,2.3", size, look }));
      assert.ok((SIZES as readonly number[]).includes(area.size) && LOOKS.includes(area.look));
      assert.deepEqual(parseArea(new URLSearchParams(areaQuery(area))), area);
      const file = decodeURIComponent(cardPath(area).split("/").pop()!);
      assert.doesNotMatch(file, /[<>"/\\]/);
      assert.equal(parseCard(file)?.lat, 41.6);
    }
  }
});

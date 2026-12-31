import assert from "node:assert/strict";
import { test } from "node:test";
import { judge } from "../tools/landmarks/audit";

test("a detailed landmark of the right height has no problem", () => {
  assert.equal(judge({ drawn: true, triangles: 2000, top: 98 }, { fame: 90, height: 100 }), undefined);
});

test("a plain tower is fine when its height is right, and not when nobody knows it", () => {
  assert.equal(judge({ drawn: true, triangles: 46, top: 65 }, { fame: 76, height: 65 }), undefined);
  assert.deepEqual(judge({ drawn: true, triangles: 46, top: 65 }, { fame: 76 })?.reasons, ["only 46 triangles"]);
});

test("fame decides between two equal problems, and a missing model is the worst of them", () => {
  const plain = { drawn: true, triangles: 100, top: 10 };
  assert.ok(judge(plain, { fame: 90 })!.score > judge(plain, { fame: 30 })!.score);
  assert.ok(judge({ drawn: false, triangles: 0, top: 0 }, { fame: 90 })!.score > judge(plain, { fame: 90 })!.score);
});

test("an absurd height is reported with a warning instead of trusted", () => {
  assert.match(judge({ drawn: true, triangles: 900, top: 7.5 }, { fame: 47, height: 520 })!.reasons[0], /check the source/);
});

test("a very famous place just under the limit goes before a plain one that few know", () => {
  // The Alhambra had 370 triangles for its palaces, and nobody noticed.
  assert.ok(judge({ drawn: true, triangles: 370, top: 12 }, { fame: 96 })!.score > judge({ drawn: true, triangles: 20, top: 12 }, { fame: 45 })!.score);
});

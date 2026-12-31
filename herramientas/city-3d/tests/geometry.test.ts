import assert from "node:assert/strict";
import { test } from "node:test";
import { clip, slice } from "../src/lib/city-maker/clip";
import { inside } from "../src/lib/city-maker/geometry";
import type { Pt } from "../src/lib/city-maker/tiles";

const square = { x0: 0, y0: 0, x1: 10, y1: 10 };

test("a clipped footprint keeps its concave corner in either winding", () => {
  const shape: Pt[] = [[-1, -1], [12, -1], [12, 4], [4, 4], [4, 12], [-1, 12]];
  for (const ring of [shape, [...shape].reverse()]) {
    const result = clip(ring, square);
    assert.equal(result.length, 6);
    assert.ok(result.every(([x, y]) => x >= 0 && y >= 0 && x <= 10 && y <= 10));
    assert.ok(inside([2, 8], result));
    assert.ok(inside([8, 2], result));
    assert.ok(!inside([8, 8], result));
  }
});

test("roads that leave and reenter the square do not gain a connecting segment", () => {
  const road: Pt[] = [[-5, 2], [15, 2], [15, 8], [-5, 8]];
  assert.deepEqual(slice(road, square), [[[0, 2], [10, 2]], [[10, 8], [0, 8]]]);
});

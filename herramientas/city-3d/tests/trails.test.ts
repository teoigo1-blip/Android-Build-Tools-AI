import assert from "node:assert/strict";
import { test } from "node:test";
import { Mesh } from "three";
import { carFleet } from "../src/lib/city-maker/life";

test("night trails follow elevated roads and clear with their cars", () => {
  const fleet = carFleet(1);
  const trail = fleet.group.children.at(-1) as Mesh;
  fleet.follow([{ x: new Float32Array(24), z: Float32Array.from({ length: 24 }, (_, i) => i * 2), start: 0, color: 0 }], () => 12);
  fleet.light(true, false, 0.35);
  fleet.draw(3, 1);
  assert.ok(trail.visible);
  assert.ok(trail.geometry.drawRange.count > 0);
  const { position, color } = trail.geometry.attributes;
  assert.ok(position.getY(0) > 12);
  assert.ok(position.getZ(0) > position.getZ(position.count - 1));
  assert.equal(color.getW(color.count - 1), 0);
  fleet.light(false);
  assert.equal(trail.visible, false);
  fleet.follow([]);
  assert.equal(trail.geometry.drawRange.count, 0);
  fleet.dispose();
});

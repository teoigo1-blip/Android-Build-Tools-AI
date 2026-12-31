import { test } from "node:test";
import assert from "node:assert/strict";
import { daylight } from "../src/lib/city-maker/daylight";
import { LOOK } from "../src/lib/city-maker/looks";

test("the sun makes a full turn and the lights return to noon", () => {
  const noon = daylight(0);
  assert.deepEqual(noon.sky, LOOK.day.sky);
  assert.deepEqual(daylight(1), { ...noon, sun: { ...noon.sun, azimuth: noon.sun.azimuth + 360 } });
  assert.deepEqual(daylight(0.25).sky, LOOK.sunset.sky);
  assert.deepEqual(daylight(0.75).sky, LOOK.sunset.sky);
  assert.deepEqual(daylight(0.75).sun.azimuth - daylight(0.25).sun.azimuth, 180);
  assert.deepEqual(daylight(0.5).lit, LOOK.night.lit);
  assert.ok(daylight(0.3).lit > LOOK.sunset.lit);
});

test("street lights change continuously at dusk and dawn", () => {
  for (const time of [0.25, 0.75]) {
    const before = daylight(time - 0.00001);
    const after = daylight(time + 0.00001);
    assert.equal(before.street?.color, after.street?.color);
    assert.ok(Math.abs(before.lit - after.lit) < 0.001);
  }
});

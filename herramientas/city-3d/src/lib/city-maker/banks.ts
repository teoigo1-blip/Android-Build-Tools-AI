import { WATER, waterAt } from "./buildings";
import { perimeterRuns } from "./ground";
import { mesher } from "./mesh";
import { BANK, elevationOf, profile } from "./terrain";
import type { Terrain } from "./elevation";
import type { CityData, Pt } from "./tiles";

/** Where the earth starts, under a crust of the colour of the land. */
const CRUST = -0.9;
export const SLAB = WATER - 0.15;

/** The banks of the water, and the cut through the earth around the model. */
export function banksOf(city: CityData) {
  const earth = mesher(), crust = mesher(), half = city.size / 2;
  const getElevation = elevationOf(city);
  const surface = mesher();
  const bank = (a: Pt, b: Pt, inward = false, water = false) => {
    if (water) {
      const level = city.terrain ? getElevation(...a) - BANK : WATER;
      earth.wall(a, b, SLAB, level, 0);
    } else if (!city.terrain) {
      crust.wall(a, b, CRUST, 0, 0, inward);
      earth.wall(a, b, SLAB, CRUST, 0, inward);
    } else if (inward) {
      const top = getElevation(...a);
      crust.wall(a, b, top - BANK, top, 0, true);
    } else {
      const line = [...profile(a, b, city.size, city.terrain.segments), b];
      for (let i = 1; i < line.length; i++) {
        const p = line[i - 1], q = line[i], left = getElevation(...p), right = getElevation(...q);
        crust.wall(p, q, left + CRUST, left, 0, false, undefined, right + CRUST, right);
        earth.wall(p, q, SLAB, left + CRUST, 0, false, undefined, SLAB, right + CRUST);
      }
    }
  };
  const wet = waterAt(city);
  for (const rings of city.water) {
    const shore = rings.find(({ rim }) => rim.includes(false));
    const at = shore ? shore.pts[shore.rim.indexOf(false)] : rings[0].pts[0];
    const level = city.terrain ? getElevation(...at) - BANK : WATER;
    surface.roof(rings.map(({ pts }) => pts), level, 0);
    for (const { pts, rim } of rings) {
      pts.forEach((a, i) => {
        if (rim[i]) return;
        // A river can overlap the sea. Their shared edge must not rise out of the water.
        const b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1];
        const step = 0.02 / (Math.hypot(dx, dz) || 1);
        const inside = (t: number) => {
          const x = a[0] + dx * t, z = a[1] + dz * t;
          return wet([x + dz * step, z - dx * step]) && wet([x - dz * step, z + dx * step]);
        };
        if (!inside(0.1) || !inside(0.9)) bank(a, b, true);
      });
    }
  }
  for (const { side, from, to, water } of perimeterRuns(city)) {
    if (side === "n") bank([from, -half], [to, -half], false, water);
    if (side === "s") bank([to, half], [from, half], false, water);
    if (side === "w") bank([-half, to], [-half, from], false, water);
    if (side === "e") bank([half, from], [half, to], false, water);
  }
  return { earth: earth.data(), crust: crust.data(), water: surface.data() };
}

/** Connected wet cells share one level even across vector tile cuts. Include narrow
 * shorelines that pass between vertices. A low lip keeps the painted banks above water. */
export function levelWater(city: CityData, terrain: Terrain) {
  const { size, water } = city, { segments: n, heights } = terrain;
  if (!water.length) return;
  const wet = waterAt(city), stride = n + 1, marked = new Uint8Array(heights.length);
  for (let i = 0; i < heights.length; i++) {
    if (wet([((i % stride) / n - 0.5) * size, (Math.floor(i / stride) / n - 0.5) * size])) marked[i] = 1;
  }
  const cell = (v: number) => Math.max(0, Math.min(n - 1, Math.floor((v / size + 0.5) * n)));
  for (const { pts, rim } of water.flat()) {
    pts.forEach((a, k) => {
      const b = pts[(k + 1) % pts.length], line = profile(a, b, size, n);
      line.forEach(([x, z], j) => {
        const [u, v] = line[j + 1] ?? b, i = cell((z + v) / 2) * stride + cell((x + u) / 2);
        // Clipping an island can put opposite edges on the same tile cut.
        // Leave the dry part of that cut at the original DEM height.
        if (rim[k]) {
          const mx = (x + u) / 2, mz = (z + v) / 2;
          const dx = a[0] === b[0] ? 0.01 : 0, dz = dx ? 0 : 0.01;
          if (!wet([mx - dx, mz - dz]) && !wet([mx + dx, mz + dz])) return;
        }
        marked[i] = marked[i + 1] = marked[i + stride] = marked[i + stride + 1] = 1;
      });
    });
  }
  for (let i = 0; i < marked.length; i++) {
    if (!marked[i]) continue;
    const body = [i];
    marked[i] = 0;
    let low = heights[i];
    for (const at of body) {
      low = Math.min(low, heights[at]);
      for (const next of [at - stride, at + stride, at - 1, at + 1]) {
        if (!marked[next] || Math.abs(next % stride - at % stride) > 1) continue;
        marked[next] = 0;
        body.push(next);
      }
    }
    for (const at of body) heights[at] = low + BANK;
  }
}

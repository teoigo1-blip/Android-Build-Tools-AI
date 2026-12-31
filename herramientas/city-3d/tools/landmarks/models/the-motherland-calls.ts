import { monument } from "../landmark";
import { rect, type Model, type P2, type P3 } from "../model";

const CONCRETE = "#bdb5a6", LIGHT = "#c9c2b4", SHADE = "#a79f90", STEEL = "#cdd4d9";
const FULL = Math.PI * 2, SIDES = 30;

type Slice = [y: number, x: number, z: number, rx: number, rz: number, folds?: number];
/** Skin over oval slices. The folds of the dress run down it, and turn a little. */
function body(m: Model, slices: Slice[], sides = SIDES, count = 9) {
  m.loft(slices.map(([y, x, z, rx, rz, folds = 0]) => ({
    y, ring: Array.from({ length: sides }, (_, i): P2 => {
      const a = (i / sides) * FULL, r = 1 + folds * Math.sin(a * count + y * 0.09);
      return [x + Math.cos(a) * rx * r, z + Math.sin(a) * rz * r];
    }),
  })));
}
/** A round limb that changes its thickness along the way. */
function limb(m: Model, path: [...P3, r: number][], sides = 10) {
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), t = d.map((v) => v / l);
    const u = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const cross = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const s0 = cross(t, u), sl = Math.hypot(...s0), s = s0.map((v) => v / sl), up = cross(s, t);
    const at = (p: [...P3, number], k: number): P3 => { const c = Math.cos((k / sides) * FULL) * p[3], e = Math.sin((k / sides) * FULL) * p[3]; return [0, 1, 2].map((j) => p[j] + s[j] * c + up[j] * e) as P3; };
    for (let k = 0; k < sides; k++) {
      m.quad(at(a, k), at(b, k), at(b, k + 1), at(a, k + 1));
      m.tri([b[0], b[1], b[2]], at(b, k + 1), at(b, k));
    }
  }
}
/** A cloth between two edges. `thick` goes from its back to its front, the side where `one` runs to the left over `two`. */
function cloth(m: Model, one: P3[], two: P3[], thick: P3) {
  const back = (p: P3): P3 => [p[0] - thick[0], p[1] - thick[1], p[2] - thick[2]], n = one.length - 1;
  for (let i = 1; i <= n; i++) {
    m.quad(one[i], one[i - 1], two[i - 1], two[i]).quad(back(one[i - 1]), back(one[i]), back(two[i]), back(two[i - 1]));
    m.quad(one[i - 1], one[i], back(one[i]), back(one[i - 1])).quad(two[i], two[i - 1], back(two[i - 1]), back(two[i]));
  }
  m.quad(one[n], two[n], back(two[n]), back(one[n])).quad(two[0], one[0], back(one[0]), back(two[0]));
}

/** She looks to +z, so her right hand, with the sword, is on the west (-x). The figure is 52 m high and the sword ends at 85. */
function figure(m: Model) {
  m.color(CONCRETE);
  // The dress, blown back against the stride.
  body(m, [
    [2, 0, -1.6, 8.2, 6.6, 0.09], [7, 0, -1, 7, 5.7, 0.09], [13, 0.1, -0.3, 6, 4.9, 0.08], [19, 0.1, 0.4, 5.3, 4.3, 0.06], [24, 0, 1, 4.6, 3.7, 0.04],
    [28, -0.1, 1.5, 3.7, 3, 0.02], [31, -0.1, 2, 4, 3.3], [34.5, -0.1, 2.7, 4.7, 4], [38, 0, 2.2, 5.3, 3.1], [40.4, 0, 1.8, 4.3, 2.4], [41.8, 0.1, 1.8, 1.9, 1.7], [44.6, 0.3, 2.1, 1.5, 1.5],
  ]);
  // The leg that steps forward, and the feet.
  m.color(LIGHT);
  limb(m, [[2.6, 2, 7.4, 1.7], [2.7, 9, 6.2, 2], [2.4, 17, 4.2, 2.5], [1.6, 25, 1.2, 2.4]]);
  m.color(SHADE).box(2.6, 1.6, 8.4, 2.6, 1.6, 5).box(-3, 1.6, 3.4, 2.6, 1.5, 4.6);
  m.color(CONCRETE);
  // The right arm lifts the sword; the left one calls those behind her.
  limb(m, [[-4.2, 38.6, 1.9, 2], [-8, 43.4, 2.6, 1.7], [-10.9, 50, 3.4, 1.25], [-11.6, 52.4, 3.6, 1.3]]);
  limb(m, [[4.2, 38.4, 1.7, 2], [10.6, 39.6, 0.6, 1.65], [17.6, 41.4, -0.8, 1.15], [20.6, 42.2, -1.4, 0.9]]);
  limb(m, [[20.4, 42.1, -1.4, 0.8], [23, 43.6, -1.8, 0.35]], 6);
  // Sleeves falling from both arms.
  cloth(m, [[-5, 37.4, 1.4], [-7.6, 41.6, 2.2], [-9.4, 45.4, 2.7]], [[-6.4, 32, -1.2], [-9.4, 36.6, -0.8], [-10.6, 42.4, 1]], [0, 0, -0.5]);
  cloth(m, [[5, 37.4, 1.2], [9.6, 38.2, 0.5], [13.6, 39.4, -0.1]], [[6, 31, -2], [11.2, 32.6, -3], [15.6, 36.4, -2.4]], [0, 0, 0.5]);
  // Head, turned towards the left hand, with her hair in the wind.
  m.at(0.5, 0, 2.2, () => {
    body(m, [[43.6, 0, 0.5, 1, 1.1], [45, 0, 0.5, 1.9, 2.2], [47, 0, 0.3, 2.3, 2.7], [49.2, 0, 0, 2.4, 2.7], [51, 0, -0.3, 1.8, 2], [52, 0, -0.4, 0.4, 0.5]], 14);
    m.color(SHADE);
    body(m, [[44, 0, -2.4, 0.9, 1], [46, 0, -2.6, 2, 1.8], [49, 0, -1.9, 2.8, 2.4], [51.2, 0, -1, 2.2, 2.1], [52, 0, -0.8, 0.8, 0.8]], 12, 6);
    limb(m, [[0, 47.4, -3, 2], [-0.4, 46.2, -5, 1.5], [-0.6, 45.6, -6.4, 0.6]], 7);
    // The open mouth and the eyes.
    m.color("#6d675c").box(0, 45.2, 2.5, 1.1, 0.9, 0.5);
    for (const x of [-0.9, 0.9]) m.box(x, 47.7, 2.6, 0.8, 0.35, 0.4);
  }, -0.75);
  // The long scarf flies behind her.
  m.color(LIGHT);
  const wave = (k: number, low: number): P3 => [-3.4 - k * 0.75 + Math.sin(k * 0.9) * 0.8, 36.5 - k * 0.5 - low * (6 + k * 0.7) + Math.sin(k * 0.8) * 0.8, -1.6 - k * 2.1];
  const steps = Array.from({ length: 9 }, (_, k) => k);
  cloth(m, steps.map((k) => wave(k, 0)), steps.map((k) => wave(k, 1)), [0.6, 0, 0]);
  m.color(CONCRETE);
  cloth(m, steps.slice(0, 7).map((k): P3 => [3.2 + Math.sin(k) * 0.6, 34 - k * 0.8, -1.4 - k * 1.7]), steps.slice(0, 7).map((k): P3 => [2.4 + Math.sin(k + 1) * 0.8, 24 - k * 1.9, -2.6 - k * 1.8]), [0.6, 0, 0]);

  // Sword: grip, guard and a blade with an edge on each side.
  const from: P3 = [-11.6, 52.6, 3.6], to: P3 = [-18.2, 85, 5.2], along = (t: number): P3 => [0, 1, 2].map((k) => from[k] + (to[k] - from[k]) * t) as P3;
  m.color(SHADE).beam([-11, 49.6, 3.4], along(0.07), 0.8);
  const g = along(0.07);
  m.beam([g[0] - 2.4, g[1] - 0.5, g[2]], [g[0] + 2.4, g[1] + 0.5, g[2]], 0.8);
  m.color(STEEL);
  const edge = (t: number, w: number): [P3, P3, P3, P3] => { const [x, y, z] = along(t); return [[x - w, y - w * 0.2, z], [x, y, z + 0.35], [x + w, y + w * 0.2, z], [x, y, z - 0.35]]; };
  const low = edge(0.07, 1.25), high = edge(0.93, 0.95);
  for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; m.quad(low[k], low[n], high[n], high[k]).tri(high[k], high[n], to); }
}

export default monument({
  lat: 48.74229, lon: 44.53713, size: 250, face: 116,
  mask: [rect(26, 26)],
  build(m) {
    // The plinth is 2 m high, and she stands on it without any anchor.
    m.at(0, 0, 0, () => {
      m.color(SHADE).box(0, 0, 0, 20.6, 0.5, 20.6);
      m.color(LIGHT).box(0, 0.5, 0, 19, 1.5, 19);
      figure(m);
    }, -Math.PI / 2 + 0.454);
  },
});

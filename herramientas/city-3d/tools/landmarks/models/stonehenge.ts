import { monument } from "../landmark";
import type { Model, P2 } from "../model";

const STONES = ["#bbb6aa", "#b0aba0", "#c4beb0", "#b6b2a2"], BLUE = ["#9fa7a6", "#a7acaa", "#979f9f"], GRASS = "#aab286", DITCH = "#98a275", CHALK = "#cfcbb4";
const noise = (i: number, k: number) => Math.sin(i * 12.9898 + k * 78.233) * 0.5 + Math.sin(i * 4.13 + k * 2.71) * 0.5;
/** Azimuth of the axis, towards the sunrise of midsummer. */
const AXIS = 49.9;

let seed = 0;
/** Rough block: `w` by `d` at its foot and `h` high, narrower towards the top. */
function stone(m: Model, x: number, z: number, w: number, d: number, h: number, turn: number, { y = 0, colors = STONES, taper = 0.84, lean = 0 } = {}) {
  const id = ++seed;
  const ring = (k: number, y0: number): { ring: P2[]; y: number } => ({
    y: y0,
    ring: ([[-0.5, -0.28], [-0.32, -0.5], [0.32, -0.5], [0.5, -0.28], [0.5, 0.28], [0.32, 0.5], [-0.32, 0.5], [-0.5, 0.28]] as P2[]).map(([a, b], i): P2 => {
      const f = k * (1 + noise(id * 3 + i, Math.round(y0 * 3)) * 0.09);
      return [a * w * f + (lean * y0) / h, b * d * f];
    }),
  });
  m.color(colors[id % colors.length]).at(x, y, z, () => m.loft([ring(1, 0), ring(1.02, h * 0.34), ring((1 + taper) / 2 + 0.03, h * 0.72), ring(taper, h * 0.96), ring(taper * 0.72, h)], { bottom: y > 0.5 }), (turn * Math.PI) / 180);
}
const flat = (m: Model, x: number, z: number, long: number, wide: number, turn: number, h = 0.8, colors = STONES) => stone(m, x, z, long, wide, h, turn, { taper: 0.86, colors });

export default monument({
  lat: 51.1788638, lon: -1.8261917, size: 250,
  // The plain has no trees.
  mask: [[[-190, -190], [190, -190], [190, 190], [-190, 190]]],
  build(m) {
    seed = 0;
    /** Place on a circle by azimuth, clockwise from the north. */
    const polar = (az: number, r: number): P2 => [Math.sin((az * Math.PI) / 180) * r, -Math.cos((az * Math.PI) / 180) * r];

    // The outer circle had thirty uprights, twelve degrees apart. Seventeen still stand.
    const R = 14.9, az = (n: number) => AXIS + (n - 0.5) * 12;
    for (const n of [1, 2, 3, 4, 5, 6, 7, 10, 16, 21, 22, 23, 27, 28, 29, 30]) {
      const [x, z] = polar(az(n), R);
      stone(m, x, z, n === 10 ? 1.7 : 2.2, 1.15, 4.1 + (n > 28 || n < 8 || n === 21 || n === 22 ? 0 : noise(n, 1) * 0.35), az(n));
    }
    const [sx, sz] = polar(az(11), R);
    stone(m, sx, sz, 1.1, 0.8, 2.4, az(11));
    // Lintels rest on two uprights each, and those of the entrance form an arc.
    for (const n of [29, 30, 1, 4, 6, 21]) {
      const [x, z] = polar(az(n + 0.5), R - 0.06);
      stone(m, x, z, 3.12, 1.05, 0.85, az(n + 0.5), { y: 4.08, taper: 0.97 });
    }
    // Fallen and broken ones.
    for (const [x, z, l, w, t] of [[-2.9, 16.7, 5.2, 2.2, 83], [-7.7, 11.1, 5.1, 2.2, -46], [8.4, 16.5, 1.6, 1.3, 62], [7.3, 14.5, 2.6, 1.2, -30], [11, 13.8, 2.3, 2, 71], [-2.1, -14.9, 3, 1.6, 1], [-7.2, -15.1, 4.2, 1.8, -5], [-9.4, 8.5, 2, 1.5, -25], [-19.4, -0.7, 3.6, 2.1, -71], [-13.5, 2.7, 2.2, 0.8, -58]]) flat(m, x, z, l, w, t, 0.75);

    // Five trilithons in the shape of a horseshoe, higher towards the south-west. Three are whole.
    for (const [x, z, t, h] of [[6.7, 2.9, -48, 5.1], [0.6, 7.8, -20, 5.6], [-7.5, -2.1, 117, 5.5]]) {
      const a = (t * Math.PI) / 180;
      for (const s of [-1, 1]) stone(m, x + Math.cos(a) * 1.38 * s, z + Math.sin(a) * 1.38 * s, 2.25, 1.35, h, t, { taper: 0.88 });
      stone(m, x, z, 4.8, 1.35, 1.1, t, { y: h - 0.03, taper: 0.98 });
    }
    // The great one lost an upright and its lintel, which lie over the altar stone.
    stone(m, -8, 4.2, 2.7, 1.5, 6.9, 54 + 90 - 5, { taper: 0.78, lean: 0.15 });
    flat(m, -3.7, 3.4, 6.2, 2.1, -61, 1.1);
    flat(m, -5.6, 6.6, 4.4, 1.4, 38, 1);
    flat(m, -3.2, 1.6, 4.6, 1, 58, 0.45, BLUE);
    stone(m, -1.8, -8.7, 2.5, 1.6, 5.2, 117 - 90);
    flat(m, -3.1, -5.6, 4.2, 2.3, 50, 0.9);
    flat(m, 1.4, -4, 2.6, 1.7, 20, 0.7);

    // Bluestones brought from Wales: a ring between the two rows of sarsens, and a small horseshoe.
    for (const [x, z, w, d, h, t] of [[3.4, -10.9, 0.9, 0.6, 1.5, 62], [5, -10.4, 1, 0.8, 1.7, 71], [5.9, -8.7, 0.9, 0.7, 1.8, 10], [7.4, -8.2, 0.9, 0.7, 1.9, 5], [9.2, -6.1, 1, 0.6, 1.8, 42], [10.5, -1.2, 1.7, 0.7, 0.6, -5], [10.9, -2.6, 0.8, 0.7, 1.5, -77], [4.7, 10.9, 0.9, 0.8, 1.4, -26], [-4.4, -11.4, 1.6, 0.7, 0.6, 72], [-3.4, 11.1, 1.3, 0.8, 0.7, 14], [-11, -2.6, 0.9, 0.6, 1.4, 20], [-10.6, 3, 0.8, 0.6, 1.2, 60],
      [-1, -3.4, 1.4, 0.8, 0.5, -20], [-0.2, -2.3, 0.8, 0.7, 2.1, -38], [2.9, -1.4, 0.9, 0.8, 1.9, 49], [1.8, -3.7, 0.9, 0.7, 2.2, -43], [0.2, -4.9, 0.9, 0.7, 2, 74], [3.6, 1.6, 0.8, 0.7, 2.3, 30], [2.4, 4, 0.9, 0.7, 2.4, 60], [-4.7, -0.4, 0.9, 0.7, 2.4, 10]]) stone(m, x, z, w, d, h, t, { colors: BLUE });

    // Outside the circle: the heel stone, the slaughter stone and two of the station stones.
    stone(m, 59.9, -49.2, 2.6, 2.2, 4.8, 49, { taper: 0.6, lean: -0.9 });
    flat(m, 34.3, -27.3, 6.3, 2.1, -45, 0.6);
    flat(m, 39.6, 20.6, 2.9, 1.7, 33, 0.8);
    stone(m, -39, -18.7, 1.5, 1.1, 1.2, -72);

    // Bank and ditch, with the way in towards the sunrise and a smaller one in the south.
    const arc = (from: number, to: number, r: number, wide: number, h: number, color: string) => {
      const n = Math.max(3, Math.round((to - from) / 7));
      const p = (i: number, k: number): P2 => polar(from + ((to - from) * i) / n, r + k * wide * 0.5 * (i % n ? 1 : 0.4));
      m.color(color);
      for (let i = 0; i < n; i++) {
        const [a, b, c, d, e, f] = [p(i, -1), p(i + 1, -1), p(i, 0), p(i + 1, 0), p(i, 1), p(i + 1, 1)];
        const [u, v] = [i % n ? h : 0.05, (i + 1) % n ? h : 0.05];
        m.quad([a[0], 0.04, a[1]], [b[0], 0.04, b[1]], [d[0], v, d[1]], [c[0], u, c[1]]);
        m.quad([c[0], u, c[1]], [d[0], v, d[1]], [f[0], 0.04, f[1]], [e[0], 0.04, e[1]]);
      }
    };
    for (const [from, to] of [[63, 172], [184, 398]]) {
      arc(from, to, 46.5, 6.5, 0.8, GRASS);
      arc(from, to, 52.6, 5.4, 0.08, DITCH);
    }
    // Barrows beside two station stones, and the banks of the avenue.
    for (const [x, z] of [[13.5, 44.8], [-10.8, -35.6]]) m.color(GRASS).lathe(x, 0, z, [[5.4, 0], [4, 0.4], [0, 0.6]], 14);
    m.color(GRASS).at(0, 0, 0, () => {
      for (const s of [-1, 1]) m.gable(80, 0, s * 11, 44, 3.4, 0.5, 4);
    }, ((AXIS - 90) * Math.PI) / 180);
    // Chalk path of the visitors.
    m.color(CHALK);
    const path: P2[] = [[-21, 30], [-26, 22], [-28, 10], [-28.5, -3], [-25, -15], [-18, -24]];
    path.slice(1).forEach((b, i) => { const a = path[i]; m.quad([a[0], 0.07, a[1]], [b[0], 0.07, b[1]], [b[0] - 2.2, 0.07, b[1]], [a[0] - 2.2, 0.07, a[1]]); });
  },
});

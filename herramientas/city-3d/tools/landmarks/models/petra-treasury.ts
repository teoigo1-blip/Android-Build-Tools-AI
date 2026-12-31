import { ball, block, carve, facade, join, limb, sculpt, slab, square, type Shape } from "../asia";
import { monument } from "../landmark";
import { rect, type Model, type P3 } from "../model";
import { bumps, terrain } from "../terrain";

const STONE = "#ddae8e", LIGHT = "#e6bd9f", SHADE = "#c08d70", DARK = "#5d3f34";

/** Column with its leafy capital. `half` ones are half sunk in the wall. */
function column(m: Model, x: number, y: number, z: number, r: number, h: number) {
  m.color(LIGHT).box(x, y, z, r * 2.6, r * 0.5, r * 2.6);
  m.color(STONE).lathe(x, y + r * 0.5, z, [[r * 1.18, 0], [r, r * 0.5], [r * 0.86, h - r * 3.1]], 12);
  m.color(LIGHT).lathe(x, y + h - r * 2.6, z, [[r * 0.95, 0], [r * 1.05, r * 0.7], [r * 1, r * 0.75], [r * 1.35, r * 1.7]], 8, Math.PI / 8);
  m.box(x, y + h - r * 0.9, z, r * 3, r * 0.9, r * 3);
}
/** Beam in bands, each a little further out, from x0 to x1. */
function entablature(m: Model, x0: number, x1: number, y: number, z0: number, z1: number, h: number) {
  const w = x1 - x0, x = (x0 + x1) / 2, bands: [number, number, number, string][] = [[0, 0.3, 0, STONE], [0.3, 0.38, 0.14, LIGHT], [0.38, 0.72, 0.02, SHADE], [0.72, 0.82, 0.35, LIGHT], [0.82, 1, 0.7, STONE]];
  for (const [a, b, out, color] of bands) m.color(color).box(x, y + a * h, (z0 + z1 + out) / 2, w + out * 2, (b - a) * h, z1 - z0 + out);
}
/** Worn relief of a figure on its pedestal. */
function figure(m: Model, x: number, y: number, z: number, h: number, wide = 1) {
  m.color(SHADE).box(x, y, z, h * 0.42 * wide, h * 0.12, h * 0.3);
  m.color(STONE).lathe(x, y + h * 0.12, z, [[h * 0.15 * wide, 0], [h * 0.11 * wide, h * 0.3], [h * 0.15 * wide, h * 0.56], [h * 0.05, h * 0.66], [h * 0.08, h * 0.74], [h * 0.07, h * 0.84], [0, h * 0.88]], 7);
}

function front(m: Model) {
  // Lower storey: a porch of six columns, the outer ones against the rock.
  const y0 = 1.2, top = y0 + 12.6;
  m.color(SHADE).box(0, 0, 1.6, 27, 0.6, 8).box(0, 0.6, 1.2, 25.6, 0.6, 6.4);
  facade(m, [[-12.9, y0], [12.9, y0], [12.9, top], [-12.9, top]], [{ ring: square(0, 14.6, y0 + 0.05, top - 0.3), depth: 5.6, color: SHADE }], STONE);
  m.color(LIGHT);
  slab(m, [[-3.4, y0 + 0.1], [-3.4, y0 + 10.4], [3.4, y0 + 10.4], [3.4, y0 + 0.1], [2.1, y0 + 0.1], [2.1, y0 + 8.6], [-2.1, y0 + 8.6], [-2.1, y0 + 0.1]], -5.6, -5.2);
  facade(m, square(0, 4.2, y0 + 0.1, y0 + 8.6), [], DARK, -5.5);
  m.color(LIGHT).box(0, y0 + 10.4, -5.3, 7.4, 0.5, 1);
  for (const s of [-1, 1]) {
    // Side doors of the porch, and the riders between the outer columns.
    m.at(s * 7.28, 0, -2.8, () => facade(m, square(0, 1.9, y0 + 0.1, y0 + 6), [], DARK), (s * Math.PI) / 2);
    figure(m, s * 10.1, y0 + 1.4, 0.35, 5.6, 1.9);
    m.color(STONE).lathe(s * 9.6, y0 + 4.4, 0.4, [[0.4, 0], [0.75, 0.7], [0.5, 1.6], [0, 2]], 6);
    column(m, s * 12, y0, 0.55, 0.8, 12.6);
    column(m, s * 8.2, y0, 0.95, 0.8, 12.6);
    column(m, s * 3.1, y0, 0.95, 0.8, 12.6);
  }
  entablature(m, -13, 13, top, -1, 1.2, 3.2);
  entablature(m, -9.2, 9.2, top, -1, 2, 3.2);
  // Low pediment over the four middle columns.
  const p = top + 3.2;
  m.color(SHADE);
  slab(m, [[-8.6, p], [8.6, p], [0, p + 2.7]], 0, 1.7);
  m.color(LIGHT);
  for (const s of [-1, 1]) slab(m, [[s * 10.1, p], [s * 8.6, p], [0, p + 2.4], [0, p + 3.2]], -0.5, 2.6);
  m.color(STONE).lathe(0, p + 0.3, 1.8, [[0.35, 0], [0.75, 0.7], [0.3, 1.6]], 8);
  // Attic between both storeys.
  m.color(STONE).box(0, p, -1.4, 25.4, 3.4, 3.4);
  m.color(LIGHT).box(0, p + 3.4, -1.3, 26.4, 0.7, 4);

  // Upper storey: a round pavilion between two halves of a broken pediment.
  const y1 = p + 4.1, high = 9.6, u = y1 + high;
  m.color(SHADE).box(0, y1, -5.4, 26, high + 2.2, 1);
  for (const s of [-1, 1]) {
    m.at(s * 9.6, 0, 0, () => {
      facade(m, [[-3, y1], [3, y1], [3, u], [-3, u]], [{ ring: square(0, 3, y1 + 0.6, u - 1.2), depth: 0.8, color: SHADE }], STONE, -0.6);
      m.color(STONE);
      for (const e of [-1, 1]) m.at(e * 3, 0, -2.8, () => facade(m, [[-2.2, y1], [2.2, y1], [2.2, u], [-2.2, u]], [], STONE), (-e * Math.PI) / 2);
      figure(m, 0, y1 + 0.8, -0.9, 6.4, 1.2);
      for (const e of [-1, 1]) column(m, e * 2.3, y1, -0.1, 0.62, high);
      entablature(m, -3, 3, u, -5, 0.4, 2.4);
    });
    // Outer slope of the pediment, cut off at the inner end.
    const e = u + 2.4;
    m.color(SHADE);
    slab(m, [[s * 12.4, e], [s * 6.8, e], [s * 6.8, e + 3]], -5, 0.1);
    m.color(LIGHT);
    slab(m, [[s * 13.5, e], [s * 12, e], [s * 6.2, e + 3], [s * 6.2, e + 3.9]], -5, 1);
    m.color(STONE).lathe(s * 7.2, e + 3.2, -0.6, [[0.7, 0], [0.5, 0.7], [0.95, 1.6], [0, 2.6]], 6);
    // Half columns and figures in the recess.
    column(m, s * 5.6, y1, -4.6, 0.55, high);
    figure(m, s * 4.6, y1 + 0.8, -4.6, 5.8);
  }
  entablature(m, -6.6, 6.6, u, -5.4, -4.2, 2.4);
  m.at(0, 0, -1.4, () => {
    m.color(LIGHT).cylinder(0, y1, 0, 3.6, 0.6, 20);
    m.color(STONE).cylinder(0, y1 + 0.6, 0, 2, high - 0.6, 16);
    m.around(6, () => column(m, 2.75, y1 + 0.5, 0, 0.5, high - 0.5), Math.PI / 6);
    figure(m, 0, y1 + 1.6, 2.3, 6);
    m.color(STONE).lathe(0, u, 0, [[2.9, -0.01], [3.3, 0], [3.3, 0.7], [3.45, 0.7], [3.45, 0.95], [3.35, 0.95], [3.35, 1.7], [4.1, 1.95], [4.1, 2.4], [3.8, 2.45]], 24);
    m.color(SHADE).lathe(0, u + 2.4, 0, [[3.8, 0], [2.6, 1.5], [1.1, 2.5], [0.55, 2.7]], 24);
    // The urn, chipped by the bullets of those who looked for a treasure in it.
    m.color(LIGHT).lathe(0, u + 5, 0, [[0.5, 0], [0.7, 0.8], [1.15, 1.5], [1.15, 1.7], [0.45, 1.9], [0.5, 2.3], [1.35, 3.2], [1.3, 3.9], [0.65, 4.5], [0.8, 4.8], [0.3, 5.1], [0, 5.4]], 12);
  });
}

const TURN = -Math.PI / 2 + 0.25, REACH = 124, BANDS = ["#c69278", "#bd8870", "#cb9c81", "#c08c73", "#b77f69"];
/** The gorge before the temple and the Siq that leads to it. The cliffs on this side are cut low, to see in. */
function canyon(x: number, z: number) {
  // Along the front and out from it.
  const u = x * Math.cos(TURN) + z * Math.sin(TURN), w = -x * Math.sin(TURN) + z * Math.cos(TURN);
  const wall = (d: number) => { const t = Math.min(1, Math.max(0, d / 6)); return t * t * (3 - 2 * t); };
  const rough = bumps(x, z, 26) * 5 + bumps(x, z, 11, 3) * 2.5;
  const behind = wall(Math.max(-w - 17 + bumps(u, 1, 18) * 2, Math.min(7 - w, Math.abs(u) - 31) + bumps(u, 4, 14) * 2)) * (46 + rough + Math.min(12, Math.max(0, -w - 20) * 0.2));
  const siq = Math.abs(u - 4 - 9 * Math.sin(w / 17)) - 4.5;
  const before = wall(Math.min(w - 37 + bumps(u, 7, 20) * 5, siq * 1.6)) * (11 + rough * 0.8 + Math.max(0, w - 60) * 0.05);
  return 0.6 + Math.max(0, behind, before);
}

export default monument({
  lat: 30.32208, lon: 35.45154, size: 250, face: 76,
  mask: [rect(REACH * 2, REACH * 2)],
  build(m) {
    terrain(m, REACH, 4.4, canyon, (x, y, z, steep) => (steep < 0.25 && y < 3 ? "#dcc09c" : steep < 0.2 ? "#cda285" : BANDS[Math.floor(Math.abs(y * 0.2 + x * 0.01 + bumps(x, z, 40) * 0.7)) % BANDS.length]));
    m.at(0, 0, 0, () => {
      front(m);
      // The cliff it is carved in, as a block cut out of the mountain.
      const wavy: Shape = (x, y, z) => Math.sin(x * 0.19 + 1.3) * 1.5 + Math.sin(x * 0.47 + y * 0.05) * 0.9 + Math.sin(y * 0.33 + x * 0.06) * 0.8 + Math.sin(z * 0.31 + y * 0.12) * 0.9;
      const mass = join(4, block(0, 24, -17, 32, 31, 16, 7), block(-25, 15, -11, 9, 25, 13, 7), block(25.5, 14, -3, 10, 29, 14, 6), block(-4, 46, -20, 22, 9, 12, 6), ball(-29, 1, 3, 8, 7, 7), ball(33, 1, 6, 8, 7, 9));
      const rock = carve((x, y, z) => mass(x, y, z) + wavy(x, y, z), block(0, 20, 8.4, 13.9, 27.6, 13.9, 0.6), block(0, 9, -2, 8.2, 9, 5.4, 0.3), limb([0, 40, 2], [0, 40, 20], 14));
      
      const paint = ([x, y]: P3) => BANDS[Math.floor(Math.abs(y * 0.2 + x * 0.012 + Math.sin(x * 0.06) * 0.5)) % BANDS.length];
      sculpt(m, rock, [-46, 0, -38], [46, 60, 18], 2.7, paint);
      // Tomb fronts lie under the paved floor.
      m.color("#d3b193").box(0, 0, 11, 30, 0.3, 13);
    }, TURN);
  },
});


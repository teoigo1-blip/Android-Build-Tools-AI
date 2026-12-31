import { pane, sector } from "../europe";
import { monument } from "../landmark";
import type { Model, P2, P3 } from "../model";

const TUBE = "#d3d8db", RING = "#aeb6bb", LEG = "#bcc3c7", DARK = "#8d969c", WHITE = "#eceae4", FULL = Math.PI * 2;
/** Polished steel mirrors the sky in its upper half and the ground in the lower one. */
const STEEL = ["#8f9aa1", "#a0aab0", "#b4bfc6", "#c6d2da", "#dae4ea"];
const R = 9;

/** Ball of 8 × 6 large triangles, as built, each made of smaller plates. */
function ball(m: Model, c: P3, plates = 9) {
  const unit = (p: P3): P3 => { const l = Math.hypot(...p); return [p[0] / l, p[1] / l, p[2] / l]; };
  const put = (p: P3): P3 => { const u = unit(p); return [c[0] + u[0] * R, c[1] + u[1] * R, c[2] + u[2] * R]; };
  let i = 0;
  const face = (a: P3, b: P3, d: P3) => {
    const u = unit([a[0] + b[0] + d[0], a[1] + b[1] + d[1], a[2] + b[2] + d[2]]), shade = Math.sin(++i * 12.99) * 0.75;
    m.color(STEEL[Math.max(0, Math.min(4, Math.round(2 + u[1] * 2 + shade)))]).tri(put(a), put(b), put(d));
  };
  for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
    const at = (j: number, k: number): P3 => {
      // Evens out the size of the plates between the corners and the middle of each face.
      const [x, y, z] = [plates - j - k, j, k].map((v) => Math.tan((v / plates) * (Math.PI / 4)) || 0);
      return [x * sx, y * sy, z * sz];
    };
    const turn = sx * sy * sz > 0;
    for (let j = 0; j < plates; j++) for (let k = 0; k < plates - j; k++) {
      if (turn) face(at(j, k), at(j + 1, k), at(j, k + 1)); else face(at(j, k), at(j, k + 1), at(j + 1, k));
      if (k < plates - j - 1) {
        if (turn) face(at(j + 1, k), at(j + 1, k + 1), at(j, k + 1)); else face(at(j + 1, k), at(j, k + 1), at(j + 1, k + 1));
      }
    }
  }
}
/** Tube between two balls, with a collar where it enters each of them. */
function tube(m: Model, a: P3, b: P3, r: number) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), at = (d: number): P3 => [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l, a[2] + ((b[2] - a[2]) * d) / l];
  m.color(TUBE).tube([at(R - 0.6), at(l - R + 0.6)], r, 14);
  for (const d of [R - 0.4, l - R - 0.7]) m.color(RING).tube([at(d), at(d + 1.1)], r + 0.4, 14);
}

export default monument({
  lat: 50.8949247, lon: 4.3415199, size: 400,
  mask: [Array.from({ length: 24 }, (_, i): P2 => { const a = (i / 24) * FULL, r = 30 + 26 * Math.max(0, Math.cos(3 * (a - Math.PI))) ** 2; return [Math.cos(a) * r, Math.sin(a) * r]; })],
  build(m) {
    // An iron crystal: a cube on one corner with an atom in the middle.
    const corner = (y: number, k: number): P3 => { const a = (k / 6) * FULL + 0.05; return [Math.cos(a) * 40, y, Math.sin(a) * 40]; };
    const base: P3 = [0, 14.1, 0], middle: P3 = [0, 53.1, 0], top: P3 = [0, 91.7, 0], low = [1, 3, 5].map((k) => corner(33.6, k)), high = [0, 2, 4].map((k) => corner(73.4, k));
    for (const c of [base, middle, top, ...low, ...high]) ball(m, c);
    for (const c of [base, top]) tube(m, middle, c, 1.65);
    for (let i = 0; i < 3; i++) {
      tube(m, middle, low[i], 1.45);
      tube(m, middle, high[i], 1.45);
      tube(m, base, low[i], 1.45);
      tube(m, top, high[i], 1.45);
      tube(m, low[i], high[i], 1.45);
      tube(m, low[i], high[(i + 1) % 3], 1.45);
    }
    // Round windows on the equator, and the panorama of the top ball.
    for (const c of [base, middle, ...low, ...high]) for (let i = 0; i < 16; i++) m.at(c[0], 0, c[2], () => {
      const a = Array.from({ length: 8 }, (_, k): P3 => [Math.cos((k / 8) * FULL) * 0.7, c[1] + 1.6 + Math.sin((k / 8) * FULL) * 0.7, 8.98]);
      m.color("glass");
      for (let k = 1; k < 7; k++) m.tri(a[0], a[k], a[k + 1]);
    }, ((i + 0.5) / 16) * FULL);
    m.at(0, top[1], 0, () => {
      sector(m.color(DARK), [[9, 0.2], [9.14, 0.4], [9.14, 0.7]], 32, 0, FULL);
      sector(m.color("glass"), [[9.08, 0.7], [8.9, 2.7]], 32, 0, FULL);
      sector(m.color(DARK), [[8.94, 2.7], [8.86, 3], [8.5, 3]], 32, 0, FULL);
    });
    m.color(RING).lathe(0, 100.4, 0, [[1.8, 0], [1.6, 1], [0.35, 1.2], [0.2, 6], [0, 6.1]], 10);

    // Three pairs of legs with the emergency stairs between them.
    for (const c of low) m.at(0, 0, 0, () => {
      const foot = 51.5, neck = 41.2, y1 = 26.4;
      const leg = (s: number, t: number, off = 0): P3 => [foot + (neck - foot) * t + off, 0.5 + (y1 - 0.5) * t, s * (7.2 - 5 * t)];
      for (const s of [-1, 1]) {
        m.color(LEG).tube([leg(s, 0), leg(s, 1)], 0.85, 4, 0.6);
        m.color(DARK).box(foot, 0, s * 7.2, 3.4, 0.7, 2.6);
      }
      m.color(LEG).tube([[40.6, y1 - 0.4, -3], [40.6, y1 - 0.4, 3]], 1.1, 6);
      const n = 5;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.7) / (n + 0.4), next = (i + 1.7) / (n + 0.4), s = i % 2 ? 1 : -1;
        m.color(LEG).beam(leg(-1, t), leg(1, t), 0.5, 0.6);
        if (i < n - 1) {
          // A flight of stairs with its railing.
          const a = leg(s, t), b = leg(-s, next);
          m.color(DARK).beam([a[0], a[1] + 0.2, a[2] * 0.86], [b[0], b[1], b[2] * 0.86], 1.5, 0.35);
          m.color(LEG).beam([a[0] + 0.8, a[1] + 1.4, a[2] * 0.86], [b[0] + 0.8, b[1] + 1.2, b[2] * 0.86], 0.2);
        }
      }
      m.color(WHITE).box(foot, 0, 0, 3.4, 3.9, 9.4);
      m.color(DARK).box(foot, 3.9, 0, 4, 0.4, 10);
      m.at(foot + 1.7, 0, 0, () => { for (let i = -2; i <= 2; i++) pane(m, i * 1.75, 1.1, 0.06, 1.35, 2.3); }, -Math.PI / 2);
    }, Math.atan2(c[2], c[0]));

    // Round entrance hall under the lowest ball.
    m.color("#cfcac0").lathe(0, 0, 0, [[17, 0], [17, 0.25]], 40);
    for (const [r, y] of [[14.2, 0.25], [13.6, 0.5]]) m.color("#dedad0").lathe(0, y, 0, [[r, 0], [r, 0.25]], 36);
    sector(m.color("glass"), [[12, 0.7], [12, 4]], 36, 0, FULL);
    for (let i = 0; i < 36; i++) m.at(0, 0, 0, () => m.color(WHITE).box(12, 0.7, 0, 0.35, 3.3, 0.3), (i / 36) * FULL);
    m.color(WHITE).lathe(0, 4, 0, [[11.9, 0], [13, 0.05], [13, 0.7], [6, 1.1]], 36);
    m.color(RING).lathe(0, 4.9, 0, [[6.6, 0], [6.6, 1.6]], 24);
  },
});

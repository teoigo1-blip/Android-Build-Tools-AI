import { figure, horse, limb, pane } from "../europe";
import { monument } from "../landmark";
import type { Model, P2, P3 } from "../model";

const STONE = "#d8c8a6", PALE = "#e2d5b8", SHADE = "#c3b290", RELIEF = "#cdbd9b", COPPER = "#9cc2b1", BRONZE = "#78ac97", GOLD = "#d2b765";
/** The city side looks to Pariser Platz, a little north of east. */
const TURN = -0.1117;
const box = (x0: number, x1: number, z0: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Doric column with a base, thinner at its neck. */
function column(m: Model, x: number, z: number, r: number, h: number, sides = 14) {
  m.color(SHADE).lathe(x, 0, z, [[r * 1.22, 0], [r * 1.22, r * 0.25], [r * 1.02, r * 0.45]], sides);
  m.color(STONE).lathe(x, 0, z, [[r, r * 0.45], [r * 0.97, h * 0.4], [r * 0.82, h - r * 1.05], [r * 1.12, h - r * 0.5]], sides);
  m.color(PALE).box(x, h - r * 0.5, z, r * 2.3, r * 0.5, r * 2.3);
}
/** Beam with a Doric frieze and a cornice above it, around a box. */
function entablature(m: Model, x0: number, x1: number, z0: number, z1: number, y: number, h: number, step: number) {
  m.color(STONE).loft([{ ring: box(x0, x1, z0, z1), y }, { ring: box(x0, x1, z0, z1), y: y + h * 0.78 }], { top: false, bottom: true });
  const strip = (e: number, a: number, b: number, color: string) => m.color(color).loft([{ ring: box(x0 - e, x1 + e, z0 - e, z1 + e), y: y + h * a }, { ring: box(x0 - e, x1 + e, z0 - e, z1 + e), y: y + h * b }], { bottom: true });
  strip(0.12, 0.36, 0.41, PALE);
  strip(h * 0.12, 0.76, 0.84, PALE);
  strip(h * 0.23, 0.84, 1, PALE);
  for (const [w, x, z, turn] of [[z1 - z0, x1, (z0 + z1) / 2, -1], [z1 - z0, x0, (z0 + z1) / 2, 1], [x1 - x0, (x0 + x1) / 2, z1, 0], [x1 - x0, (x0 + x1) / 2, z0, 2]]) m.at(x, 0, z, () => {
    const n = Math.round(w / step);
    for (let i = 0; i <= n; i++) {
      const s = -w / 2 + step * 0.17 + ((w - step * 0.34) * i) / n;
      m.color(PALE);
      // Triglyph, with its groove as two thin blocks.
      for (const k of [-1, 1]) slab(m, s + k * step * 0.09, y + h * 0.41, step * 0.13, h * 0.35, 0.14);
      if (i < n && h > 2) { m.color(RELIEF); slab(m, s + (w - step * 0.34) / n / 2, y + h * 0.47, step * 0.3, h * 0.24, 0.1); }
    }
  }, (turn * Math.PI) / 2);
}
/** Thin block on a wall that looks to +z, without its back. */
function slab(m: Model, x: number, y: number, w: number, h: number, d: number) {
  const [a, b] = [x - w / 2, x + w / 2];
  m.quad([a, y, d], [b, y, d], [b, y + h, d], [a, y + h, d]);
  m.quad([b, y, d], [b, y, 0], [b, y + h, 0], [b, y + h, d]);
  m.quad([a, y, 0], [a, y, d], [a, y + h, d], [a, y + h, 0]);
  m.quad([a, y + h, d], [b, y + h, d], [b, y + h, 0], [a, y + h, 0]);
}
/** Thin plate seen from both sides, such as a wing: its corners in x and y, a little apart in z. */
function sheet(m: Model, ring: P3[], thick: number) {
  for (const side of [-1, 1]) for (let i = 1; i < ring.length - 1; i++) {
    const [a, b, c] = [ring[0], ring[i], ring[i + 1]].map(([x, y, z]): P3 => [x, y, z + side * thick]);
    if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 === side > 0) m.tri(a, b, c); else m.tri(a, c, b);
  }
}
/** Goddess of victory on a chariot with four horses, towards the city. */
function quadriga(m: Model) {
  m.color(BRONZE);
  [-2.75, -0.95, 0.95, 2.75].forEach((z, i) => m.at(1.75, 0, z, () => horse(m), [0.16, 0.04, -0.04, -0.16][i] * -1, 1.12));
  limb(m, [[-0.8, 0.95, 0], [1.6, 1.2, 0]], [0.09, 0.07], 4);
  m.beam([2.2, 1.55, -3], [2.2, 1.55, 3], 0.1);
  for (const s of [-1, 1]) {
    // Wheels with eight spokes.
    m.at(-1.6, 0.95, s * 1.05, () => {
      const p = (r: number, i: number, z: number): P3 => [Math.cos((i / 14) * Math.PI * 2) * r, Math.sin((i / 14) * Math.PI * 2) * r, z];
      for (let i = 0; i < 14; i++) {
        m.quad(p(0.76, i, 0.08), p(0.95, i, 0.08), p(0.95, i + 1, 0.08), p(0.76, i + 1, 0.08));
        m.quad(p(0.95, i, -0.08), p(0.76, i, -0.08), p(0.76, i + 1, -0.08), p(0.95, i + 1, -0.08));
        m.quad(p(0.95, i, 0.08), p(0.95, i, -0.08), p(0.95, i + 1, -0.08), p(0.95, i + 1, 0.08));
      }
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; m.beam([Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0], [-Math.cos(a) * 0.8, -Math.sin(a) * 0.8, 0], 0.11); }
    });
  }
  m.beam([-1.6, 0.95, -1.05], [-1.6, 0.95, 1.05], 0.14);
  // Body of the chariot, open at the back.
  const curve = Array.from({ length: 9 }, (_, i): P2 => { const a = -Math.PI / 2 + (i / 8) * Math.PI; return [-1.7 + Math.cos(a) * 1.05, Math.sin(a) * 0.82]; });
  for (let i = 0; i < 8; i++) {
    const [a, b] = [curve[i], curve[i + 1]], h = (k: number) => 1.35 + Math.sin((k / 8) * Math.PI) * 0.85;
    m.quad([b[0], 0.75, b[1]], [a[0], 0.75, a[1]], [a[0], h(i), a[1]], [b[0], h(i + 1), b[1]]);
    m.quad([a[0] - 0.08, 0.95, a[1] * 0.92], [b[0] - 0.08, 0.95, b[1] * 0.92], [b[0] - 0.08, h(i + 1), b[1] * 0.92], [a[0] - 0.08, h(i), a[1] * 0.92]);
  }
  m.box(-1.9, 0.75, 0, 1.3, 0.2, 1.6);
  m.at(-1.75, 0.95, 0, () => {
    m.at(0, 0, 0, () => {
      figure(m, [[[-0.13, 0.78, 0], [-0.17, 0.66, 0.12], [-0.12, 0.72, 0.24]], [[0.13, 0.78, 0], [0.2, 0.62, 0.1], [0.12, 0.6, 0.25]]], 8);
      for (const s of [-1, 1]) {
        const wing: P3[] = [[s * 0.05, 0.78, -0.09], [s * 0.24, 0.92, -0.2], [s * 0.34, 0.72, -0.26], [s * 0.3, 0.36, -0.24], [s * 0.18, 0.2, -0.18], [s * 0.05, 0.5, -0.1]];
        sheet(m, wing, 0.02);
      }
    }, -Math.PI / 2, 3.1);
    // Staff with the wreath, the iron cross and the eagle.
    m.color(BRONZE).beam([0.72, 0.4, 0.38], [0.72, 4.1, 0.38], 0.09);
    m.at(0.72, 4.6, 0.38, () => {
      m.tube(Array.from({ length: 13 }, (_, i): P3 => [0, Math.sin((i / 12) * Math.PI * 2) * 0.5, Math.cos((i / 12) * Math.PI * 2) * 0.5]), 0.09, 4);
      m.box(0, -0.4, 0, 0.1, 0.8, 0.22).box(0, -0.11, 0, 0.09, 0.22, 0.8);
      m.color(GOLD);
      limb(m, [[0, 0.5, 0], [0.02, 0.85, 0], [0.05, 1.15, 0], [0.2, 1.25, 0]], [0.08, 0.17, 0.09, 0.05], 5);
      m.at(0, 0, 0, () => { for (const s of [-1, 1]) sheet(m, [[s * 0.1, 0.95, 0], [s * 0.5, 1.02, 0], [s * 0.95, 1.55, 0.05], [s * 0.3, 1.25, 0.02]], 0.05); }, Math.PI / 2);
    });
  });
}

export default monument({
  lat: 52.5162747, lon: 13.3777021, size: 250, face: 265,
  mask: [box(-6.8, 23.6, -33.2, 33.2)].map((ring) => ring.map(([x, z]): P2 => [x * Math.cos(TURN) - z * Math.sin(TURN), x * Math.sin(TURN) + z * Math.cos(TURN)])),
  build(m) {
    m.at(0, 0, 0, () => {
      m.color("#cbc3b3").prism(box(-7.4, 6.6, -17.4, 17.4), 0, 0.18);
      // Six pairs of columns with walls between them leave five passages, the middle one wider.
      for (const s of [-1, 1]) for (const z of [3.6, 9.3, 15.25]) {
        for (const x of [-4.25, 4.2]) column(m, x, z * s, 0.88, 13.5, 16);
        m.color(SHADE).prism(box(-3.3, 3.2, z * s - 0.85, z * s + 0.85), 0, 13.5);
        if (z < 15) for (const side of [-1, 1]) m.at(0, 0, z * s + side * 0.87, () => {
          m.color(RELIEF);
          slab(m, 0, 9.2, 5.4, 2.4, 0.12);
        }, side < 0 ? Math.PI : 0);
      }
      entablature(m, -5.6, 5.6, -16.4, 16.4, 13.5, 3.4, 1.9);
      // Attic in steps, with a block in the middle that carries the chariot.
      for (const [i, e] of [2.1, 1.55, 1, 0.45].entries()) {
        const y = 16.9 + i * 0.62;
        for (const s of [-1, 1]) m.color(i % 2 ? PALE : STONE).prism(box(-3.3 - e, 3.3 + e, s > 0 ? 5 : -16, s > 0 ? 16 : -5), y, y + 0.62);
      }
      m.color(PALE).prism(box(-3.5, 3.5, -16.2, 16.2), 19.38, 19.8);
      m.color(COPPER).prism(box(-3.2, 3.2, -15.9, 15.9), 19.8, 20);
      m.color(STONE).prism(box(-5.5, 5.5, -5.2, 5.2), 16.9, 20.1);
      m.color(PALE).loft([{ ring: box(-5.9, 5.9, -5.6, 5.6), y: 20.1 }, { ring: box(-5.9, 5.9, -5.6, 5.6), y: 20.55 }], { bottom: true });
      m.prism(box(-4.8, 4.8, -4.8, 4.8), 20.55, 20.8);
      for (const s of [-1, 1]) m.at(5.5 * s, 0, 0, () => {
        m.color(PALE);
        slab(m, 0, 17.2, 9, 2.6, 0.12);
        // Procession of small figures.
        for (let i = 0; i < 17; i++) m.color(i % 3 ? RELIEF : SHADE).at(-4 + i * 0.5, 17.4, 0.1, () => slab(m, 0, 0, 0.24 + (i % 4) * 0.05, 1.6 + Math.sin(i * 2.3) * 0.35, 0.16));
      }, (-s * Math.PI) / 2);
      m.at(-0.5, 20.8, 0, () => quadriga(m), 0, 0.9);

      // Halls on both sides, in the shape of an L: open to the west, with a house to the east.
      for (const s of [-1, 1]) m.at(0, 0, 0, () => {
        const z = (v: number) => v * s, span = (a: number, b: number) => (s > 0 ? [a, b] : [-b, -a]) as [number, number];
        const small = (x: number, at: number) => column(m, x, z(at), 0.45, 8.1, 9);
        for (const x of [-4.4, 4.75]) for (const at of [17.75, 21.2, 24.7, 28.2, 31.7]) if (x < 0 || at < 18 || at > 31) small(x, at);
        for (const x of [-1.35, 1.7]) small(x, 31.7);
        for (const x of [8.15, 11.65, 15.2, 18.8, 22.25]) for (const at of [20.3, 29.8]) small(x, at);
        for (const at of [23.5, 26.7]) small(22.25, at);
        const [a, b] = span(20.9, 29.1);
        m.color(PALE).prism(box(4.2, 21.3, a, b), 0, 8.1);
        for (const [x, turn] of [[21.3, -1]]) m.at(x, 0, z(25), () => { for (const k of [-2.4, 0, 2.4]) pane(m, k, k ? 2.6 : 0.3, 0.06, 1.2, k ? 2.4 : 4.4); }, (turn * Math.PI) / 2);
        for (const [at, turn] of [[span(20.9, 29.1)[1], 0], [span(20.9, 29.1)[0], 2]]) m.at(12.7, 0, at, () => { for (const k of [-5.2, -1.7, 1.7, 5.2]) pane(m, k, 2.6, 0.06, 1.2, 2.4); }, (turn * Math.PI) / 2);
        entablature(m, -5.1, 5.45, ...span(17.1, 32.3), 8.1, 2, 1.75);
        entablature(m, 5.45, 22.9, ...span(19.6, 30.5), 8.1, 2, 1.75);
        // Copper roofs with a pediment at each end.
        const roof = (cx: number, cz: number, l: number, d: number, h: number, turn: number, ends: number[]) => m.at(cx, 10.1, cz, () => {
          m.color(COPPER).gable(0, 0, 0, l, d, h);
          for (const e of ends) {
            const x = (e * l) / 2 + e * 0.03, p: P3[] = [[x, 0.02, d / 2], [x, 0.02, -d / 2], [x, h, 0]];
            m.color(RELIEF);
            if (e > 0) m.tri(p[0], p[1], p[2]); else m.tri(p[1], p[0], p[2]);
            m.color(PALE);
            for (const k of [-1, 1]) m.beam([x, 0.1, (k * d) / 2], [x, h + 0.05, 0], 0.32);
          }
        }, turn);
        roof(0.17, z(24.7), 15.9, 11.3, 2, Math.PI / 2, [s]);
        roof(11.6, z(25.05), 23, 11.6, 2, 0, [1]);
      });
    }, TURN);
  },
});

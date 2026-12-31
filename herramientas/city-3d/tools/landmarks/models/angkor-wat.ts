import { facade, slab, square } from "../asia";
import { monument } from "../landmark";
import { type Model, type P2, type P3 } from "../model";

const WALL = "#b9ab92", LIGHT = "#c4b8a2", ROOF = "#988d7b", DARK = "#7d7466", BASE = "#a89b85", HOLE = "#5f574c";

/** Square plan with its corners cut in steps, as Khmer towers have. */
const PLAN: P2[] = [[1, -0.5], [1, 0.5], [0.8, 0.8], [0.5, 1], [-0.5, 1], [-0.8, 0.8], [-1, 0.5], [-1, -0.5], [-0.8, -0.8], [-0.5, -1], [0.5, -1], [0.8, -0.8]];
const plan = (r: number) => PLAN.map(([x, z]): P2 => [x * r, z * r]);

/** Vault of stone along x, its foot at `y`. `half` is half its width. */
function vault(m: Model, len: number, y: number, half: number, h: number, z = 0) {
  const curve: P2[] = [[half, 0], [half * 0.86, h * 0.5], [half * 0.45, h * 0.88], [0, h], [-half * 0.45, h * 0.88], [-half * 0.86, h * 0.5], [-half, 0]];
  m.color(ROOF);
  for (let i = 1; i < curve.length; i++) {
    const [a, b] = curve[i - 1], [c, d] = curve[i];
    m.quad([-len / 2, y + b, z + a], [len / 2, y + b, z + a], [len / 2, y + d, z + c], [-len / 2, y + d, z + c]);
  }
  for (const s of [-1, 1]) for (let i = 1; i < curve.length - 1; i++) {
    const at = (k: number): P3 => [(s * len) / 2, y + curve[k][1], z + curve[k][0]];
    if (s > 0) m.tri(at(0), at(i + 1), at(i)); else m.tri(at(0), at(i), at(i + 1));
  }
  m.color(DARK).box(0, y + h - 0.1, z, len, 0.5, 0.5);
}
/** Gallery along x: a wall, a vault, and on the south side a lower half vault on pillars. */
function gallery(m: Model, len: number, y: number, h: number, half: number, pillars = true) {
  m.color(WALL).box(0, y, -half * 0.1, len, h, half * 1.8);
  vault(m, len, y + h, half * 1.1, half * 1.15);
  if (!pillars) return;
  const out = half * 2, low = h * 0.62;
  m.color(ROOF);
  m.quad([-len / 2, y + low, out + 0.5], [len / 2, y + low, out + 0.5], [len / 2, y + h * 0.88, half * 1.45], [-len / 2, y + h * 0.88, half * 1.45]);
  m.quad([-len / 2, y + h * 0.88, half * 1.45], [len / 2, y + h * 0.88, half * 1.45], [len / 2, y + h * 0.98, half * 0.8], [-len / 2, y + h * 0.98, half * 0.8]);
  m.color(LIGHT).box(0, y + low - 0.7, out, len, 0.7, 0.8);
  m.color(HOLE);
  m.quad([-len / 2, y, half * 0.85], [len / 2, y, half * 0.85], [len / 2, y + low, half * 0.85], [-len / 2, y + low, half * 0.85]);
  m.color(LIGHT);
  const n = Math.round(len / 4.6);
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + (i * len) / n, r = 0.42;
    m.at(x, y, out, () => { m.quad([-r, 0, r], [r, 0, r], [r, low - 0.6, r], [-r, low - 0.6, r]); m.quad([r, 0, r], [r, 0, -r], [r, low - 0.6, -r], [r, low - 0.6, r]); m.quad([-r, 0, -r], [-r, 0, r], [-r, low - 0.6, r], [-r, low - 0.6, -r]); });
  }
}
/** Porch that looks south, with a carved gable that stands above its vault. */
function porch(m: Model, z: number, y: number, w: number, h: number, d: number) {
  m.at(0, y, z, () => {
    const a = w / 2, b = d / 2, r = w * 0.42;
    facade(m, [[-a, 0], [a, 0], [a, h], [-a, h]], [{ ring: square(0, w * 0.42, 0.1, h * 0.72), depth: 0.8, color: HOLE }], WALL, b);
    m.mirror("x", () => m.quad([a, 0, b], [a, 0, -b], [a, h, -b], [a, h, b]));
    m.color(ROOF);
    m.mirror("x", () => { m.quad([a, h, b], [a, h, -b], [a * 0.75, h + r * 0.65, -b], [a * 0.75, h + r * 0.65, b]); m.quad([a * 0.75, h + r * 0.65, b], [a * 0.75, h + r * 0.65, -b], [0, h + r, -b], [0, h + r, b]); });
    m.color(LIGHT);
    slab(m, [[-w * 0.62, h], [w * 0.62, h], [w * 0.42, h + w * 0.36], [0, h + w * 0.74], [-w * 0.42, h + w * 0.36]], b - 0.4, b + 0.12);
  });
}
/** Porches on the two outer sides of a corner. */
const corner = (m: Model, x: number, z: number, make: () => void) => {
  m.at(0, 0, 0, make, z > 0 ? 0 : Math.PI);
  m.at(0, 0, 0, make, (-Math.sign(x) * Math.PI) / 2);
};
/** Tower like a lotus bud: storeys that shrink towards the point, with a leaf on every corner. */
function tower(m: Model, y: number, r: number, body: number, high: number, tiers: number) {
  m.color(WALL).loft([{ ring: plan(r * 1.12), y }, { ring: plan(r * 1.12), y: y + body * 0.12 }, { ring: plan(r), y: y + body * 0.16 }, { ring: plan(r), y: y + body }]);
  const wide = (t: number) => r * (1.12 - 0.12 * t) * Math.sqrt(Math.max(0, 1 - t ** 2.1)) + r * 0.09;
  let from = y + body;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers, w = wide(t), h = ((high * 0.9) / tiers) * (1.28 - 0.56 * t);
    m.color(i % 2 ? WALL : LIGHT).loft([{ ring: plan(w * 0.9), y: from }, { ring: plan(w * 1.05), y: from + h * 0.3 }, { ring: plan(w * 0.88), y: from + h * 0.42 }, { ring: plan(w * 0.84), y: from + h }], { top: true });
    m.color(DARK);
    m.around(4, () => {
      m.pyramid(w * 0.98, from + h * 0.3, 0, w * 0.2, w * 0.55, h * 0.75);
      m.pyramid(w * 0.8, from + h * 0.3, w * 0.8, w * 0.26, w * 0.26, h * 0.7);
    });
    from += h;
  }
  m.color(ROOF).lathe(0, from, 0, [[r * 0.3, 0], [r * 0.34, high * 0.025], [r * 0.16, high * 0.05], [r * 0.18, high * 0.075], [0, high * 0.13]], 8);
}
/** Flight of steps that comes down to the south from a wall at `z`. */
function stairs(m: Model, z: number, y0: number, y1: number, w: number, run: number, steps: number) {
  m.color(LIGHT);
  for (let i = 0; i < steps; i++) {
    const a = y0 + ((y1 - y0) * i) / steps, b = y0 + ((y1 - y0) * (i + 1)) / steps, out = z + run * (1 - i / steps), back = z + run * (1 - (i + 1) / steps);
    m.quad([-w / 2, a, out], [w / 2, a, out], [w / 2, b, out], [-w / 2, b, out]);
    m.quad([-w / 2, b, out], [w / 2, b, out], [w / 2, b, back], [-w / 2, b, back]);
  }
  m.color(BASE);
  m.mirror("x", () => {
    for (let i = 0; i < steps; i++) {
      const top = y0 + ((y1 - y0) * (i + 1)) / steps, out = z + run * (1 - i / steps), back = out - run / steps;
      m.quad([w / 2, y0, out], [w / 2, y0, back], [w / 2, top, back], [w / 2, top, out]);
    }
  });
}
/** Terrace with mouldings on its sides. */
function terrace(m: Model, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, slope = 0.6) {
  const ring = (o: number): P2[] => [[x0 - o, z0 - o], [x1 + o, z0 - o], [x1 + o, z1 + o], [x0 - o, z1 + o]], h = y1 - y0;
  m.color(BASE).loft([[slope, 0], [slope, 0.16], [slope * 0.6, 0.24], [slope * 0.35, 0.5], [slope * 0.6, 0.74], [slope * 0.8, 0.84], [slope * 0.8, 1]].map(([o, t]) => ({ ring: ring(o), y: y0 + h * t })));
}

export default monument({
  lat: 13.41245, lon: 103.86693, size: 600,
  mask: [[[-176, -20], [-134, -20], [-134, -107], [104, -107], [104, 105], [-134, 105], [-134, 20], [-176, 20]]],
  build(m) {
    m.at(0, 0, 0, () => {
      // First level: the long gallery of the reliefs, open to the outside.
      const X0 = -113, X1 = 89, Z0 = -87, Z1 = 85, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
      m.color("#b8ad98").box(cx, 0, cz, X1 - X0 + 28, 1, Z1 - Z0 + 34);
      terrace(m, X0 - 6, X1 + 6, Z0 - 6, Z1 + 6, 1, 4.4);
      const side = (turn: number, len: number, far: number, shift: number, doors: number) => m.at(cx, 0, cz, () => {
        m.at(shift, 0, far, () => gallery(m, len, 4.4, 4.4, 2.6));
        // Door in the middle, with smaller ones on each hand on the west front.
        m.at(0, 0, far, () => {
          for (const x of doors > 1 ? [-15, 0, 15] : [0]) m.at(x, 0, 0, () => {
            const big = x ? 0.8 : 1;
            m.color(WALL).box(0, 4.4, 0, 9 * big, 7.4 * big, 9);
            porch(m, 5.6, 4.4, 6.6 * big, 6 * big, 6);
            m.color(ROOF).loft([{ ring: plan(4.7 * big), y: 4.4 + 7.4 * big }, { ring: plan(4 * big), y: 6.6 + 7.4 * big }, { ring: plan(3.4 * big), y: 6.8 + 7.4 * big }, { ring: plan(2.4 * big), y: 9 + 7.4 * big }, { ring: plan(0.8 * big), y: 11 + 7.4 * big }]);
            stairs(m, 8.6, 0, 4.4, 5, 5, 5);
          });
        });
      }, turn);
      side(0, X1 - X0 - 8, (Z1 - Z0) / 2, 0, 1);
      side(Math.PI, X1 - X0 - 8, (Z1 - Z0) / 2, 0, 1);
      side(Math.PI / 2, Z1 - Z0 - 8, (X1 - X0) / 2, 0, 3);
      side(-Math.PI / 2, Z1 - Z0 - 8, (X1 - X0) / 2, 0, 3);
      for (const x of [X0, X1]) for (const z of [Z0, Z1]) m.at(x, 0, z, () => {
        m.color(WALL).box(0, 4.4, 0, 9.6, 6.6, 9.6);
        corner(m, x, z, () => porch(m, 5.4, 4.4, 6, 5.2, 5));
        m.color(ROOF).loft([{ ring: plan(4.6), y: 11 }, { ring: plan(4), y: 13 }, { ring: plan(3.2), y: 13.2 }, { ring: plan(2), y: 15 }, { ring: plan(0.7), y: 16.2 }]);
      });

      // Second level, closed to the outside, with stumps of towers at its corners.
      const A0 = -64, A1 = 51, B0 = -50, B1 = 47, ax = (A0 + A1) / 2, bz = (B0 + B1) / 2;
      terrace(m, A0 - 5, A1 + 5, B0 - 5, B1 + 5, 4.4, 11, 1.6);
      for (const [turn, len, far] of [[0, A1 - A0, (B1 - B0) / 2], [Math.PI, A1 - A0, (B1 - B0) / 2], [Math.PI / 2, B1 - B0, (A1 - A0) / 2], [-Math.PI / 2, B1 - B0, (A1 - A0) / 2]]) m.at(ax, 0, bz, () => {
        m.at(0, 0, far, () => {
          gallery(m, len - 6, 11, 3.8, 2.2, false);
          m.color(HOLE);
          // Windows with their stone bars.
          for (let i = 0, n = Math.round(len / 9); i < n; i++) { const x = (i - (n - 1) / 2) * 8.6; if (Math.abs(x) > 5) m.box(x, 12, 1.98, 3.2, 1.9, 0.3); }
          m.color(WALL).box(0, 11, 0, 7, 6.4, 7);
          porch(m, 4.6, 11, 5.4, 4.8, 4.4);
          stairs(m, 6.8, 4.4, 11, 4.4, 4.6, 6);
        });
      }, turn);
      for (const x of [A0, A1]) for (const z of [B0, B1]) m.at(x, 0, z, () => {
        corner(m, x, z, () => porch(m, 4.6, 11, 5, 4.4, 4));
        tower(m, 11, 4.3, 6, 10.5, 2);
      });

      // Third level: a steep mount with the five towers.
      const H = 27;
      for (let i = 0; i < 3; i++) terrace(m, -H - 4 + i * 1.4, H + 4 - i * 1.4, -H - 4 + i * 1.4, H + 4 - i * 1.4, 11 + i * 4, 15 + i * 4, 1.1);
      m.around(4, () => {
        m.at(0, 0, H, () => {
          gallery(m, 2 * H - 6, 23, 3.8, 2, false);
          m.color(HOLE);
          for (const x of [-17.5, -13.5, -9.5, 9.5, 13.5, 17.5]) m.box(x, 24, 1.78, 2.2, 2, 0.3);
          m.color(WALL).box(0, 23, 0, 6.6, 6.4, 6);
          porch(m, 3.4, 23, 5, 4.8, 3.6);
          for (const x of [-H, 0, H]) m.at(x, 0, 0, () => stairs(m, 4.2, 11, 23, 4, 6, 7));
        });
        // Arms of the cross that lead to the shrine.
        m.at(0, 0, 14.5, () => gallery(m, 17, 23, 4.8, 2.4, false), Math.PI / 2);
        m.at(H, 0, H, () => {
          corner(m, 1, 1, () => porch(m, 4.5, 23, 4.8, 4.6, 3.8));
          tower(m, 23, 4.5, 6.4, 19, 6);
        });
        porch(m, 8.4, 23, 7, 7.6, 7);
        porch(m, 6.8, 26, 7.4, 9.2, 6);
      });
      tower(m, 23, 6.6, 12.6, 29.5, 8);

      // Cloister in the shape of a cross between the first and the second level.
      m.color(BASE).box(-88, 4.4, 0, 42, 1.4, 46);
      for (const z of [-22, 0, 22]) m.at(-88, 0, z, () => gallery(m, 42, 5.8, 3.8, 2, false));
      m.at(-88, 0, 0, () => gallery(m, 44, 5.8, 3.8, 2, false), Math.PI / 2);
      // Libraries in the corners of the yard.
      for (const z of [-66, 65]) m.at(-88, 0, z, () => {
        terrace(m, -13, 13, -6, 6, 4.4, 7.4);
        gallery(m, 20, 7.4, 3.6, 2.6, false);
        for (const s of [-1, 1]) m.at(s * 9.4, 0, 0, () => porch(m, 2, 7.4, 4.6, 4, 4), (-s * Math.PI) / 2);
      });
      // Terrace of honour, at the end of the causeway.
      m.color(BASE);
      const cross: P2[] = [[-20, -6], [-8, -6], [-8, -17], [8, -17], [8, -6], [20, -6], [20, 6], [8, 6], [8, 17], [-8, 17], [-8, 6], [-20, 6]];
      m.at(-151, 0, 0, () => {
        m.prism(cross, 0, 2.6);
        m.color(LIGHT).prism(cross.map(([x, z]): P2 => [x * 0.96, z * 0.96]), 2.6, 3.4);
        m.color(DARK);
        for (const [x, z] of cross) m.lathe(x * 0.96, 3.4, z * 0.96, [[0.4, 0], [0.8, 1.6], [0, 2.4]], 5);
      });
    }, 0.0105);
  },
});

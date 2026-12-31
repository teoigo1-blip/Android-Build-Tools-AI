import { band, bay, figure, range, straight } from "../europe";
import { monument } from "../landmark";
import type { Model, P2, P3 } from "../model";

const STONE = "#ddd1b8", PALE = "#e8dec8", SHADE = "#cabda2", RELIEF = "#d2c5a9";
/** The main fronts look along the Champs-Élysées. Here the avenue runs along z. */
const TURN = -1.1222;
const W = 44.8, D = 22.2, TOP = 33.2;
const box = (w: number, d: number): P2[] => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
const ring = (m: Model, w: number, d: number, y0: number, y1: number, color: string, e0 = 0, e1 = e0) => m.color(color).loft([{ ring: box(w + e0 * 2, d + e0 * 2), y: y0 }, { ring: box(w + e1 * 2, d + e1 * 2), y: y1 }], { bottom: true });

/** Group of statues in high relief in front of a pier, under a figure with open wings. */
function group(m: Model, seed: number) {
  ring(m, 8.4, 1.8, 0, 6, PALE);
  m.at(0, 0, 0, () => ring(m, 8.4, 1.8, 6, 6.5, STONE, 0.35));
  m.color(RELIEF);
  const spots = [[-2.9, 0.2, 5], [-1.7, 0.6, 5.7], [-0.4, 0.75, 6.1], [1, 0.65, 5.6], [2.2, 0.55, 5.8], [3.1, 0.15, 4.9], [-2.2, -0.4, 7], [0.4, -0.3, 7.3], [1.8, -0.4, 6.9]];
  for (const [i, [x, z, h]] of spots.entries()) m.at(x, 6.5, z, () => {
    const up = Math.sin(seed * 5 + i * 3.1);
    figure(m, [
      up > 0.1 ? [[0.13, 0.78, 0], [0.24, 0.88, 0.04], [0.2, 1.08, 0.08]] : [[0.13, 0.78, 0], [0.22, 0.64, 0.06], [0.1, 0.56, 0.16]],
      up < -0.3 ? [[-0.13, 0.78, 0], [-0.26, 0.84, 0.04], [-0.32, 1.02, 0.08]] : [[-0.13, 0.78, 0], [-0.19, 0.6, 0.05], [-0.12, 0.46, 0.12]],
    ], 6);
  }, Math.sin(seed * 2 + i * 1.7) * 0.6, h);
  // The one that leads them.
  m.at(-0.3, 11.6, 0.1, () => {
    figure(m, [[[0.13, 0.78, 0], [0.26, 0.9, 0.05], [0.36, 1.12, 0.1]], [[-0.13, 0.78, 0], [-0.28, 0.8, 0.05], [-0.42, 0.9, 0.12]]], 6);
    for (const s of [-1, 1]) {
      const wing: P3[] = [[s * 0.06, 0.8, -0.06], [s * 0.4, 1.08, -0.1], [s * 0.62, 0.86, -0.1], [s * 0.42, 0.52, -0.1], [s * 0.08, 0.45, -0.06]];
      for (let i = 1; i < 4; i++) if (s > 0) m.tri(wing[0], wing[i + 1], wing[i]); else m.tri(wing[0], wing[i], wing[i + 1]);
    }
  }, 0, 5.8);
}
/** Slab on a wall that looks to +z. */
const plate = (m: Model, x: number, y: number, z: number, w: number, h: number, d: number) => m.box(x, y, z + d / 2 - 0.05, w, h, d + 0.1);

/** One front with everything on it. `w` is its width and `z` its distance to the centre. */
function front(m: Model, w: number, z: number, arch: number, top: number, main: boolean, side: number) {
  const line = straight(0, z), pier = (w - arch) / 2, mid = (w + arch) / 4;
  bay(m, line, -w / 2, w / 2, 0, TOP, { w: arch, top, depth: 0, steps: main ? 16 : 12 }, STONE);
  // Moulding around the arch, with its keystone.
  const r = arch / 2, spring = top - r, n = main ? 16 : 12, p = (k: number, i: number, d: number): P3 => { const a = Math.PI - (i / n) * Math.PI; return [Math.cos(a) * k, spring + Math.sin(a) * k, z + d]; };
  for (let i = 0; i < n; i++) {
    m.color(PALE).quad(p(r, i + 1, 0.3), p(r, i, 0.3), p(r, i, 0), p(r, i + 1, 0));
    m.quad(p(r, i, 0.3), p(r, i + 1, 0.3), p(r + 1.1, i + 1, 0.3), p(r + 1.1, i, 0.3));
    m.quad(p(r + 1.1, i, 0.3), p(r + 1.1, i + 1, 0.3), p(r + 1.1, i + 1, 0), p(r + 1.1, i, 0));
  }
  m.color(PALE).at(0, top - 0.3, z, () => m.loft([{ ring: [[-0.7, 0], [0.7, 0], [0.7, 0.9], [-0.7, 0.9]], y: 0 }, { ring: [[-1.1, 0], [1.1, 0], [1.1, 1.3], [-1.1, 1.3]], y: 3 }], { bottom: true }));
  // Impost, base and the pilasters at the corners.
  for (const s of [-1, 1]) {
    const from = s < 0 ? -w / 2 : arch / 2, to = from + pier;
    m.color(PALE);
    band(m, line, [from, to], spring - 0.9, spring, -0.5, 0, { back: false });
    band(m, line, [from, to], 0, 1.6, -0.45, 0, { back: false, under: false });
    if (main) {
      m.at(s * mid, 0, z + 0.9, () => group(m, side * 2 + s + 4));
      m.color(PALE);
      plate(m, s * mid, 23.6, z, 10.6, 5.2, 0.2);
      m.color(RELIEF);
      for (let i = 0; i < 13; i++) plate(m, s * mid - 4.6 + i * 0.77, 24.1, z + 0.2, 0.42 + (i % 3) * 0.1, 3.4 + Math.sin(i * 2.1 + side) * 0.6, 0.22);
      // Figures of Fame beside the arch.
      m.at(s * (r * 0.86 + 0.7), spring + r * 0.78, z + 0.1, () => {
        m.at(0, 0, 0, () => figure(m, [[[0.13, 0.78, 0], [0.26, 0.86, 0.03], [0.34, 1.02, 0.05]], [[-0.13, 0.78, 0], [-0.26, 0.86, 0.03], [-0.34, 1.02, 0.05]]], 6), 0, 5);
      });
    } else {
      m.color(PALE);
      plate(m, s * mid, 21.2, z, pier - 1.2, 4.4, 0.2);
      m.color(RELIEF);
      for (let i = 0; i < 6; i++) plate(m, s * mid - 2 + i * 0.8, 21.6, z + 0.2, 0.45, 3 + Math.sin(i * 2.1 + side) * 0.4, 0.2);
    }
  }
  if (!main) { m.color(PALE); plate(m, 0, 27.4, z, w - 1.6, 3.4, 0.15); m.color(RELIEF); for (let i = 0; i < 24; i++) plate(m, -9.6 + i * 0.835, 27.8, z + 0.15, 0.45, 2.1 + Math.sin(i * 1.7) * 0.4, 0.18); }
  // Frieze with the armies, then the attic with the names of the battles on shields.
  const count = Math.round(w / 0.95);
  for (let i = 0; i < count; i++) { m.color(i % 4 ? RELIEF : SHADE); plate(m, -w / 2 + 0.7 + ((w - 1.4) * i) / (count - 1), 34.7, z, 0.4 + (i % 3) * 0.1, 1.75 + Math.sin(i * 1.9) * 0.25, 0.24); }
  const shields = main ? 11 : 4, aw = w - 1.2, az = z - 0.6;
  for (let i = 0; i <= shields; i++) { m.color(PALE); plate(m, -aw / 2 + 0.8 + ((aw - 1.6) * i) / shields, 39.9, az, 1.15, 6.3, 0.35); }
  for (let i = 0; i < shields; i++) m.at(-aw / 2 + 0.8 + ((aw - 1.6) * (i + 0.5)) / shields, 43.2, az, () => {
    const c = Array.from({ length: 12 }, (_, k): P3 => [Math.cos((k / 12) * Math.PI * 2) * 1.12, Math.sin((k / 12) * Math.PI * 2) * 1.35, 0]);
    m.color(PALE);
    for (let k = 0; k < 12; k++) m.tri(c[k], c[(k + 1) % 12], [0, 0, 0.5]);
    m.color(SHADE).box(0, -2.6, 0.1, 0.35, 5.2, 0.2);
  });
  // Dentils under the cornice, and palmettes on the edge of the roof.
  m.color(SHADE);
  const teeth = Math.round(w / 1.25);
  for (let i = 0; i < teeth; i++) plate(m, -w / 2 + 0.3 + ((w - 0.6) * i) / (teeth - 1), 36.9, z, 0.55, 0.75, 0.75);
  m.color(PALE);
  const tips = Math.round(w / 2.2);
  for (let i = 0; i <= tips; i++) m.at(-w / 2 + (w * i) / tips, 48.3, z + 0.1, () => m.pyramid(0, 0, 0, 0.9, 0.5, 1.1));
}

export default monument({
  lat: 48.8737782, lon: 2.295038, size: 600,
  mask: [box(50, 28).map(([x, z]): P2 => [x * Math.cos(TURN) - z * Math.sin(TURN), x * Math.sin(TURN) + z * Math.cos(TURN)])],
  build(m) {
    m.at(0, 0, 0, () => {
      m.color("#cfc6b4").prism(box(W + 6, D + 6.4), 0, 0.2);
      for (const s of [0, 1]) m.at(0, 0, 0, () => front(m, W, D / 2, 14.6, 29.2, true, s), s * Math.PI);
      for (const s of [0, 1]) m.at(0, 0, 0, () => front(m, D, W / 2, 8.4, 18.7, false, s), Math.PI / 2 + s * Math.PI);

      // Inside: the great vault, and the small one that crosses it lower down.
      const R = 7.3, spring = 29.2 - R, half = 4.2, n = 16;
      const p = (i: number, z: number): P3 => { const a = Math.PI - (i / n) * Math.PI; return [Math.cos(a) * R, spring + Math.sin(a) * R, z]; };
      for (let i = 0; i < n; i++) for (const [k, [a, b]] of [[-D / 2, -7], [-7, -half], [-half, half], [half, 7], [7, D / 2]].entries()) m.color((i + k) % 2 ? SHADE : RELIEF).quad(p(i, a), p(i + 1, a), p(i + 1, b), p(i, b));
      for (const s of [0, 1]) m.at(0, 0, 0, () => {
        // Wall of the great passage, seen from inside it, with the opening of the small one.
        const inner = straight(0, -R);
        bay(m, inner, -D / 2, D / 2, 0, spring, { w: half * 2, top: 18.7, depth: W / 2 - R, steps: 12 }, STONE, SHADE);
        m.color(PALE);
        band(m, inner, [-D / 2, D / 2], spring - 0.9, spring, -0.45, 0, { back: false });
        // Names of the generals in long panels.
        for (const k of [-1, 1]) for (const y of [3, 9.5]) { m.color(RELIEF); plate(m, k * 7.7, y, -R, 5.2, 5.2, 0.12); }
      }, Math.PI / 2 + s * Math.PI);

      ring(m, W, D, TOP, 34.4, PALE, 0.25);
      ring(m, W, D, 34.4, 36.9, STONE);
      ring(m, W, D, 36.9, 37.7, STONE, 0.2);
      ring(m, W, D, 37.7, 38.9, PALE, 1.1, 1.6);
      ring(m, W - 1.2, D - 1.2, 38.9, 39.9, PALE, 0.3);
      ring(m, W - 1.2, D - 1.2, 39.9, 46.2, STONE);
      ring(m, W - 1.2, D - 1.2, 46.2, 47.1, PALE, 0.35, 0.9);
      ring(m, W - 1.2, D - 1.2, 47.1, 48.3, PALE, 0.7);
      // Terrace for visitors, behind its parapet, and the roof over the stairs.
      m.color(SHADE).prism(box(W - 6, D - 6), 48.3, 48.6);
      m.color(PALE).prism(box(14, 9), 48.6, 49.6);
      for (const s of [-1, 1]) m.box(s * 13, 48.6, 0, 3, 1.4, 4);
      m.color("#b9a98c").lathe(0, 0.2, 5.6, [[1.4, 0], [1.4, 0.15], [0.5, 0.35]], 12);
      m.color("#e8a04c").pyramid(0, 0.55, 5.6, 0.7, 0.7, 1.1);
      for (const x of range(20, -23, 23)) for (const s of [-1, 1]) if (Math.abs(x) > 8) m.color(SHADE).box(x, 0.2, s * 13.6, 0.4, 0.9, 0.4);
    }, TURN);
  },
});

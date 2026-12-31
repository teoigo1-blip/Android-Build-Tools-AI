import { monument } from "../landmark";
import type { P3 } from "../model";

/** Half the width of the tower at a height: the four legs lean in and meet at some 190 m. */
const PROFILE: [y: number, half: number][] = [
  [0, 62.5], [14, 55], [28, 47.5], [42, 40.5], [57, 34], [72, 28], [87, 23], [101, 19], [115, 16], [135, 12.6], [160, 9.6], [190, 7.2], [220, 5.6], [250, 4.4], [276, 3.6],
];
/** Width of a leg at a height. */
const LEG: [number, number][] = [[0, 25], [57, 15.5], [115, 9.5], [190, 7.2], [276, 3.6]];
const at = (curve: [number, number][], y: number) => {
  const i = Math.max(1, curve.findIndex(([h]) => h >= y)), [a, p] = curve[i - 1], [b, q] = curve[i];
  return p + ((q - p) * (y - a)) / (b - a);
};
const IRON = "#8a6248", DARK = "#735039", LIGHT = "#9c7355";

export default monument({
  lat: 48.85826, lon: 2.2945, size: 600,
  mask: [[[0, -92], [92, 0], [0, 92], [-92, 0]]],
  build(m) {
    // Its sides look to the four diagonals of the compass.
    m.at(0, 0, 0, () => {
      m.around(4, () => {
        // One leg: four rails joined by crosses on its four faces.
        const heights = [4, 14, 24, 34, 45, 57, 66, 76, 87, 101, 115, 127, 140, 155, 172, 190];
        const corner = (y: number, a: number, b: number): P3 => {
          const out = at(PROFILE, y), wide = Math.min(at(LEG, y), out);
          return [out - a * wide, y, out - b * wide];
        };
        m.color("#d8ccb4");
        for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const [x, , z] = corner(0, a, b); m.box(x, 0, z, 8, 4.2, 8); }
        for (let i = 1; i < heights.length; i++) {
          const y0 = heights[i - 1], y1 = heights[i], thick = 0.7 + 1.5 * (1 - y0 / 200);
          m.color(IRON);
          for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) m.beam(corner(y0, a, b), corner(y1, a, b), thick);
          const faces = [[[0, 0], [1, 0]], [[0, 0], [0, 1]], [[1, 1], [1, 0]], [[1, 1], [0, 1]]];
          faces.forEach(([p, q], k) => {
            m.color(k < 2 ? IRON : DARK);
            m.beam(corner(y0, p[0], p[1]), corner(y1, q[0], q[1]), thick * 0.5);
            m.beam(corner(y0, q[0], q[1]), corner(y1, p[0], p[1]), thick * 0.5);
            m.beam(corner(y1, p[0], p[1]), corner(y1, q[0], q[1]), thick * 0.45);
          });
        }
        // The great arch between two legs, on the outer face.
        const arch: P3[] = [], over: P3[] = [];
        for (let i = 0; i <= 16; i++) {
          const a = Math.PI * (0.04 + (0.92 * i) / 16), y = 11 + Math.sin(a) * 28, y2 = 14 + Math.sin(a) * 31;
          arch.push([at(PROFILE, y) - 0.5, y, Math.cos(a) * 37]);
          over.push([at(PROFILE, y2) - 0.5, y2, Math.cos(a) * 40.5]);
        }
        m.color(LIGHT);
        m.tube(arch, 0.75, 4);
        m.tube(over, 0.75, 4);
        for (let i = 0; i < 16; i++) m.beam(arch[i], over[i + (i % 2)], 0.45);
        // Lattice of the slender top.
        const top = [190, 202, 214, 226, 238, 250, 263, 274];
        for (let i = 1; i < top.length; i++) {
          const a = at(PROFILE, top[i - 1]), b = at(PROFILE, top[i]);
          m.color(IRON);
          m.beam([a, top[i - 1], a], [b, top[i], b], 1);
          m.color(DARK);
          m.beam([a, top[i - 1], -a], [b, top[i], b], 0.55);
          m.beam([a, top[i - 1], a], [b, top[i], -b], 0.55);
          m.beam([b, top[i], -b], [b, top[i], b], 0.5);
        }
      });
      // Three floors with their galleries.
      const ring = (y: number, half: number, h: number, hole: number) => {
        m.color(LIGHT);
        for (let i = 0; i < 4; i++) m.at(0, y, 0, () => m.box((half + hole) / 2, 0, 0, half - hole, h, half * 2), (i * Math.PI) / 2);
      };
      ring(55.5, 36.5, 1.6, 15);
      ring(60.5, 35.5, 0.9, 25);
      m.color(DARK).around(4, () => { for (let k = -8; k <= 8; k++) m.box(35.6, 57, k * 4.3, 0.6, 3.6, 0.6); });
      m.color("#a85f45").around(4, () => m.box(28, 57, 0, 8, 5.2, 30));
      ring(114, 20, 1.4, 6);
      ring(118, 19, 0.8, 11);
      m.color(DARK).around(4, () => { for (let k = -4; k <= 4; k++) m.box(19.2, 115.4, k * 4.6, 0.5, 2.7, 0.5); });
      m.color(IRON).box(0, 115.4, 0, 20, 4.6, 20);
      m.color(LIGHT).box(0, 273, 0, 16, 1.2, 16);
      m.color("glass").box(0, 274.2, 0, 13, 3, 13);
      m.color(LIGHT).box(0, 277.2, 0, 14.5, 1, 14.5).box(0, 278.2, 0, 8, 6, 8);
      m.dome(0, 284, 0, 4.4, 5, 12, 4);
      m.color(DARK).cylinder(0, 288, 0, 1.3, 16, 8, 0.8).cylinder(0, 304, 0, 0.6, 26, 6, 0.25);
    }, Math.PI / 4);
  },
});

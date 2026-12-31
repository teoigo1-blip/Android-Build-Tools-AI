import { band, chhatri, facade, finial, panel, pointed, type Hole } from "../asia";
import { monument } from "../landmark";
import type { Model, P2 } from "../model";

const MARBLE = "#f0ebe1", SHADE = "#dcd3c5", DEEP = "#b3a898", INLAY = "#c3b7a6";
const RED = "#bd7c67", DARK = "#7d4a3d", PALE = "#dcc7b4", PAVING = "#d0a78f";

/** Walls of the tomb: half its width, and half the straight part between the cut corners. */
const HALF = 28.4, FLAT = 21.2, FLOOR = 7.2, WALL = 31.4;

/** Four slender shafts frame every tall gate; they end in a bud. */
const shaft = (m: Model, x: number, z: number, y0: number, y1: number, r: number) =>
  m.lathe(x, y0, z, [[r, 0], [r, y1 - y0], [r * 1.7, y1 - y0 + r], [r * 1.5, y1 - y0 + r * 2.4], [0, y1 - y0 + r * 6]], 5);

function tomb(m: Model) {
  const high = (x: number, w: number): Hole[] => [
    { ring: pointed(x, w, FLOOR + 1, FLOOR + 11), depth: 2.4, color: SHADE },
    { ring: pointed(x, w, FLOOR + 12.8, FLOOR + 21.8), depth: 2.4, color: SHADE },
  ];
  /** The door and the window at the back of a niche, and the frame round it. */
  const inside = (x: number, w: number) => {
    for (const y of [FLOOR + 1, FLOOR + 12.8]) {
      facade(m, pointed(x, w * 0.46, y + 0.01, y + 5.6, 3), [], DEEP, -2.34);
      m.color(INLAY);
      band(m, [[x + w / 2 + 0.8, y - 0.3], [x + w / 2 + 0.8, y + 10.7], [x - w / 2 - 0.8, y + 10.7], [x - w / 2 - 0.8, y - 0.3]], [[x + w / 2 + 0.35, y - 0.3], [x + w / 2 + 0.35, y + 10.25], [x - w / 2 - 0.35, y + 10.25], [x - w / 2 - 0.35, y - 0.3]], 0.05);
    }
  };
  m.around(4, () => {
    m.at(0, 0, HALF, () => {
      // Straight side: a bay on each hand of the great arch.
      for (const s of [-1, 1]) {
        const a = s * 10.4, b = s * FLAT, x = s * 15.8;
        facade(m, [[a, FLOOR], [b, FLOOR], [b, WALL], [a, WALL]], high(x, 6.4), MARBLE);
        inside(x, 6.4);
        m.box(x, WALL, -0.45, 10.8, 1.5, 0.9);
      }
      // The gate stands out and rises over the roof.
      m.at(0, 0, 1.6, () => {
        facade(m, [[-10.4, FLOOR], [10.4, FLOOR], [10.4, 36.6], [-10.4, 36.6]], [{ ring: pointed(0, 13, FLOOR + 0.3, 30.2, 6), depth: 6.5, color: SHADE }], MARBLE);
        m.color(INLAY);
        band(m, [[9.5, FLOOR], [9.5, 35], [-9.5, 35], [-9.5, FLOOR]], [[7.7, FLOOR], [7.7, 32.4], [-7.7, 32.4], [-7.7, FLOOR]], 0.06);
        facade(m, pointed(0, 4.6, FLOOR + 0.31, FLOOR + 9.4, 4), [], DEEP, -6.44);
        facade(m, pointed(0, 4.2, FLOOR + 11.5, FLOOR + 17.5, 4), [], DEEP, -6.44);
        m.color(MARBLE);
        for (const s of [-1, 1]) {
          m.quad([s * 10.4, FLOOR, s > 0 ? 0 : -1.6], [s * 10.4, FLOOR, s > 0 ? -1.6 : 0], [s * 10.4, 36.6, s > 0 ? -1.6 : 0], [s * 10.4, 36.6, s > 0 ? 0 : -1.6]);
          
          shaft(m, s * 10.4, 0, FLOOR, 38.2, 0.62);
        }
        m.box(0, 30.4, -3.3, 20.7, 6.18, 6.4);
        m.box(0, 36.6, -0.5, 20.8, 1.2, 1);
        for (let i = -4; i <= 4; i++) m.lathe(i * 2, 37.8, -0.5, [[0.42, 0], [0.55, 0.5], [0, 1.2]], 4);
      });
    });
    // Cut corner, with niches as well.
    m.at((HALF + FLAT) / 2, 0, (HALF + FLAT) / 2, () => {
      const w = (HALF - FLAT) * Math.SQRT2;
      facade(m, [[-w / 2, FLOOR], [w / 2, FLOOR], [w / 2, WALL], [-w / 2, WALL]], high(0, 6), MARBLE);
      inside(0, 6);
      m.box(0, WALL, -0.45, w, 1.5, 0.9);
      for (const s of [-1, 1]) shaft(m, (s * w) / 2, 0, FLOOR, 36, 0.55);
    }, -Math.PI / 4);
    // Kiosk on the roof.
    m.at(16.8, 0, 16.8, () => {
      m.color(MARBLE).cylinder(0, WALL, 0, 5.4, 1.2, 8);
      chhatri(m, 0, WALL + 1.2, 0, 4.4, { stone: MARBLE, dome: MARBLE, tall: 1.15 });
      m.color("#b99a55");
      finial(m, 0, WALL + 12.3, 0, 3.2);
    });
  });
  m.color(SHADE);
  const roof: P2[] = [[HALF, -FLAT], [HALF, FLAT], [FLAT, HALF], [-FLAT, HALF], [-HALF, FLAT], [-HALF, -FLAT], [-FLAT, -HALF], [FLAT, -HALF]];
  m.flat(roof, WALL);
  // Drum, the great dome and its lotus.
  m.color(MARBLE).lathe(0, WALL, 0, [[14.2, 0], [14.2, 1.2], [13.2, 1.4], [13.2, 9.2]], 28);
  m.color(INLAY).lathe(0, WALL + 9.2, 0, [[13.6, 0], [13.6, 1], [13.2, 1.3]], 28);
  m.color(MARBLE).lathe(0, WALL + 10.4, 0, [[13.2, 0], [14.1, 2.2], [14.6, 4.8], [14.6, 7.4], [13.9, 10.2], [12.4, 13.2], [10.2, 16], [7.4, 18.6], [4.8, 20.6], [1.6, 22.4]], 28);
  m.color(SHADE).lathe(0, WALL + 30.8, 0, [[5.3, -0.4], [4.8, 0.7], [2.6, 2.1], [1, 3], [0, 3.2]], 16);
  m.color("#b99a55");
  finial(m, 0, WALL + 33, 0, 9.4, 0.62, 8);
}

function minaret(m: Model) {
  m.color(MARBLE).lathe(0, 1.2, 0, [[5.6, 0], [5.6, 6], [4, 6], [3.7, 7.2]], 8, Math.PI / 8);
  const r = (y: number) => 2.95 - (y / 34) * 0.75;
  let from = 0;
  for (const y of [11.4, 22.4, 32.8]) {
    m.color(MARBLE).lathe(0, 8.4, 0, [[r(from), from], [r(y), y - 0.9]], 12);
    m.color(INLAY).lathe(0, 8.4, 0, [[r(y), y - 0.9], [r(y) + 1.25, y], [r(y) + 1.25, y + 0.8], [r(y), y + 0.8]], 12);
    from = y + 0.2;
  }
  chhatri(m, 0, 41.4, 0, 2.05, { stone: MARBLE, dome: MARBLE, tall: 1.6, sides: 6 });
  m.color("#b99a55");
  finial(m, 0, 48.3, 0, 2.4);
}

/** The mosque and its twin across the terrace, looking south here: 56 m long and 23 m deep. */
function side(m: Model) {
  const w = 24.4, back = -23, top = 15.4;
  m.color(PALE).box(0, 1.2, 1.5, 58, 0.7, 29);
  m.at(0, 1.9, 13, () => {
    for (const s of [-1, 1]) {
      facade(m, [[s * 7.6, 0], [s * w, 0], [s * w, top], [s * 7.6, top]], [
        { ring: pointed(s * 14.6, 5.2, 0.1, 7.2, 5), depth: 4, color: DARK },
        { ring: pointed(s * 14.6, 2.6, 9.4, 12.6, 3), depth: 0.6, color: PALE },
        { ring: pointed(s * 21.4, 2.8, 0.6, 6.6, 2), depth: 0.5, color: "#a96250" },
        { ring: pointed(s * 21.4, 2.8, 8, 13.4, 2), depth: 0.5, color: "#a96250" },
      ], RED);
      m.color(PALE).box(s * 16, top, -0.4, 16.8, 0.5, 1.2);
      m.color(RED).box(s * 16, top + 0.5, -0.4, 16.8, 0.9, 0.7);
      shaft(m, s * 8, 1.4, 0, 20.4, 0.42);
      shaft(m, s * 18.4, 0, 0, 18, 0.36);
    }
    m.at(0, 0, 1.4, () => {
      facade(m, [[-7.6, 0], [7.6, 0], [7.6, 19], [-7.6, 19]], [{ ring: pointed(0, 8.4, 0.1, 14, 5), depth: 5, color: "#a96250" }], RED);
      m.color(PALE);
      band(m, [[7, 0.1], [7, 18], [-7, 18], [-7, 0.1]], [[5, 0.1], [5, 15.8], [-5, 15.8], [-5, 0.1]], 0.06);
      facade(m, pointed(0, 3.8, 0.11, 6.6, 4), [], DARK, -4.94);
      m.color(RED).box(0, 14.2, -2.75, 15.1, 5.4, 5.4);
      for (const s of [-1, 1]) m.box(s * 5.9, 0, -3.2, 3.4, 14.2, 6.3);
      m.color(PALE).box(0, 19.6, -1.2, 15.6, 0.5, 1.6);
      m.color(RED).box(0, 20.1, -1.2, 15.2, 0.8, 0.8);
    });
    // The other three walls, with blind arches.
    m.color(RED);
    m.at(0, 0, back, () => {
      const holes = [-18, -9, 0, 9, 18].map((x): Hole => ({ ring: pointed(x, 4.6, 1, 11, 3), depth: 0.7, color: "#a96250" }));
      facade(m, [[-w, 0], [w, 0], [w, top + 1.4], [-w, top + 1.4]], holes, RED);
    }, Math.PI);
    for (const s of [-1, 1]) m.at(s * w, 0, back / 2, () => {
      const holes = [-7, 0, 7].flatMap((x): Hole[] => [{ ring: pointed(x, 4, 0.8, 7, 3), depth: 0.7, color: DARK }, { ring: pointed(x, 3.4, 8.6, 13.6, 3), depth: 0.7, color: "#a96250" }]);
      facade(m, [[back / 2, 0], [-back / 2, 0], [-back / 2, top + 1.4], [back / 2, top + 1.4]], holes, RED);
    }, (-s * Math.PI) / 2);
    m.color(PAVING).flat([[-w, back], [w, back], [w, 0], [-w, 0]], top + 1.4);
    // Towers at the corners.
    for (const x of [-w, w]) for (const z of [back, 0]) {
      m.color(RED).lathe(x, 0, z, [[2.5, 0], [2.3, 17.4], [2.9, 18], [2.9, 18.8]], 8, Math.PI / 8);
      m.color(PALE).lathe(x, 8, z, [[2.55, 0], [2.55, 0.5]], 8, Math.PI / 8);
      chhatri(m, x, 18.8, z, 2, { stone: RED, dome: MARBLE, sides: 6 });
    }
    // Three marble domes.
    for (const [x, r] of [[-14.4, 5.4], [0, 7.4], [14.4, 5.4]]) {
      m.color(RED).lathe(x, top + 1.2, back / 2 - 0.5, [[r * 1.02, 0], [r * 1.02, r * 0.42]], 20);
      m.color(MARBLE).lathe(x, top + 1.2 + r * 0.42, back / 2 - 0.5, [[r * 0.98, 0], [r * 1.04, r * 0.3], [r * 0.95, r * 0.65], [r * 0.7, r * 1], [r * 0.34, r * 1.25], [0, r * 1.36]], 20);
      m.color(SHADE);
      finial(m, x, top + 1 + r * 1.74, back / 2 - 0.5, r * 0.62);
    }
  });
}

export default monument({
  lat: 27.17502, lon: 78.04209, size: 600,
  mask: [[[-155, -59], [158, -59], [158, 62], [-155, 62]]],
  build(m) {
    // Terrace over the river, with a tower at each corner.
    m.color(PAVING).prism([[-153, -56], [156, -56], [156, 56], [-153, 56]], 0, 1.2);
    m.color(RED);
    for (const x of [-144.5, 147.5]) for (const z of [-51, 54]) {
      m.color(RED).lathe(x, 0, z, [[7.6, 0], [7.4, 5.4], [8.2, 5.8], [8.2, 6.4], [6.4, 6.4], [6.4, 9.6], [8, 10], [8, 10.4]], 8, Math.PI / 8);
      chhatri(m, x, 10.4, z, 4, { stone: RED, dome: MARBLE });
    }
    m.color(RED);
    for (const s of [-1, 1]) m.box(0, 1.2, s * 55.5, 276, 1, 0.8);
    // Marble plinth with its blind arches.
    m.around(4, () => m.at(0, 1.2, 47.7, () => {
      facade(m, [[-47.7, 0], [47.7, 0], [47.7, 5.9], [-47.7, 5.9]], [], MARBLE);
      m.color(INLAY);
      for (let i = -9; i <= 9; i++) panel(m, pointed(i * 4.5, 3, 0.7, 4.9, 2), 0.08);
      m.color(MARBLE).box(0, 5.9, -0.45, 95, 1.1, 0.7);
    }));
    m.color("#e9e2d5").flat([[-47.7, -47.7], [47.7, -47.7], [47.7, 47.7], [-47.7, 47.7]], 7.1);
    m.color(SHADE);
    for (const x of [-46.9, 46.9]) for (const z of [-46.9, 46.9]) m.at(x, 0, z, () => minaret(m));
    tomb(m);
    // Both side buildings look at the tomb.
    m.at(-139.5, 0, 0, () => side(m), -Math.PI / 2);
    m.at(141.9, 0, 0, () => side(m), Math.PI / 2);
  },
});

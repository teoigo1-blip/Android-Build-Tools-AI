import { monument } from "../landmark";
import { rect, type Model } from "../model";
import { bumps, terrain, wood } from "../terrain";

const STONE = "#cbc3b2", PALE = "#dad3c4", GRASS = "#92b266", TERRACE = "#a7c178", FOREST = "#5e8752", ROCK = "#9a958a";
const REACH = 199;
/** The town stands south of the middle, to leave room for the mountain. */
const SHIFT = 22;
const peak = (x: number, z: number, cx: number, cz: number, h: number, w: number) => h * Math.exp(-((Math.hypot(x - cx, z - cz) / w) ** 1.5));
/** The saddle between two mountains: the town lies along it, from the terraces in the south to Huayna Picchu. */
const spine = (z: number) => 14 * Math.sin(z / 95) - 6;
const land = (x: number, z: number) => {
  const off = x - spine(z), side = off > 0 ? 62 : 48;
  const saddle = 80 * Math.exp(-((Math.max(0, Math.abs(off) - side * 0.55) / 62) ** 2)) * Math.exp(-((Math.max(0, Math.abs(z - 10) - 130) / 80) ** 2));
  const all = Math.max(saddle, peak(x, z, -30, -166, 188, 47), peak(x, z, -92, -138, 104, 30), peak(x, z, 40, 215, 78, 60)) + peak(x, z, -30, -34, 9, 17);
  return Math.max(3, all + 7 + bumps(x, z, 95, 4) * 6);
};
/** Farming terraces step down the slopes at the south and the east. */
const farmed = (x: number, z: number) => { const off = x - spine(z); return (z > 44 && z < 150 && off > -58 && off < 92) || (off > 26 && off < 84 && z > -70 && z <= 44); };
const height = (x: number, z: number) => {
  const y = land(x, z);
  return farmed(x, z) ? y : y + bumps(x, z, 24) * Math.min(3, y * 0.05) * (Math.abs(x - spine(z)) < 34 && Math.abs(z) < 100 ? 0 : 1);
};

export default monument({
  lat: -13.16325, lon: -72.5453, size: 400,
  mask: [rect(REACH * 2, REACH * 2)],
  build(m) {
    terrain(m, REACH, 7, (x, z) => height(x, z - SHIFT), (x, y, down, steep) => {
      const z = down - SHIFT;
      if (farmed(x, z)) return TERRACE;
      if (steep > 0.56 && y > 60 && bumps(x, z, 13, 6) > -0.35) return bumps(x, z, 17, 2) > -0.1 ? ROCK : "#a8a397";
      return steep < 0.1 ? GRASS : bumps(x, z, 30, 5) > 0 ? FOREST : "#688f58";
    });
    wood(m, 9.5, REACH, (x, z) => height(x, z - SHIFT), (x, down) => {
      const z = down - SHIFT, y = land(x, z);
      return !farmed(x, z) && (Math.abs(x - spine(z)) > 58 || Math.abs(z - 10) > 118) && y < 150 && bumps(x, z, 26, 8) > -0.4;
    }, 3.6);
    m.at(0, 0, SHIFT, () => town(m));
  },
});

function town(m: Model) {
  // Farming terraces: a wall of stone and a strip of grass, over and over, along the curves of the slope.
  const slope = (side: number, z0: number, z1: number, low: number, high: number) => {
    const rise = 4.4, long = 7;
    const at = (y: number, z: number) => { let off = 22; while (off < 120 && height(spine(z) + side * off, z) > y) off += 0.5; return spine(z) + side * off; };
    for (let y = low; y < high; y += rise) for (let z = z0; z < z1; z += long) {
      const a = at(y, z), b = at(y, z + long), c = at(y + rise, z + long), d = at(y + rise, z), top = y + rise + 0.25;
      const face = (...p: [number, number, number][]) => (side > 0 ? m.quad(p[0], p[1], p[2], p[3]) : m.quad(p[3], p[2], p[1], p[0]));
      m.color(STONE);
      face([a, y - 2, z], [a, top, z], [b, top, z + long], [b, y - 2, z + long]);
      m.color(Math.round(y / rise) % 2 ? TERRACE : "#b0c983");
      face([a, top, z], [d, top, z], [c, top, z + long], [b, top, z + long]);
    }
    m.color(STONE);
    for (const z of [z0, z1]) for (let y = low; y < high; y += rise) {
      const a = at(y, z), d = at(y + rise, z), top = y + rise + 0.25;
      m.quad([a, y - 2, z], [d, y - 2, z], [d, top, z], [a, top, z]).quad([a, top, z], [d, top, z], [d, y - 2, z], [a, y - 2, z]);
    }
  };
  slope(1, -66, 150, 18, 76);
  slope(-1, 50, 148, 28, 76);

  // Houses without their straw roofs: two gables and two low walls, in rows around the long green square.
  const house = (x: number, z: number, w: number, d: number, turn: number, thatch: boolean) => m.at(x, height(x, z) - 0.6, z, () => {
    for (const s of [-1, 1]) {
      m.color(s > 0 ? STONE : PALE).box(0, 0, (s * d) / 2, w, 3.6, 0.8);
      m.at((s * w) / 2, 0, 0, () => {
        m.color(STONE);
        const g: [number, number][] = [[-d / 2, 0], [-d / 2, 3.6], [0, 3.6 + d * 0.42], [d / 2, 3.6], [d / 2, 0]];
        for (let i = 1; i < 4; i++) {
          m.tri([0.4, g[0][1], g[0][0]], [0.4, g[i][1], g[i][0]], [0.4, g[i + 1][1], g[i + 1][0]]);
          m.tri([-0.4, g[0][1], g[0][0]], [-0.4, g[i + 1][1], g[i + 1][0]], [-0.4, g[i][1], g[i][0]]);
        }
        for (let i = 0; i < 4; i++) m.quad([-0.4, g[i][1], g[i][0]], [-0.4, g[i + 1][1], g[i + 1][0]], [0.4, g[i + 1][1], g[i + 1][0]], [0.4, g[i][1], g[i][0]]);
      });
    }
    m.color("#5b5446").box(0, 0.6, d / 2 + 0.35, 1.3, 2.2, 0.3);
    if (thatch) m.color("#a88f5f").gable(0, 3.7, 0, w + 1.4, d + 1.6, d * 0.52);
  }, turn);
  for (let row = 0; row < 7; row++) for (let i = 0; i < 12; i++) {
    const z = 36 - i * 11.5 + (row % 2) * 4, side = row < 3 ? -1 : 1, x = spine(z) + side * (row < 3 ? 14 + row * 9.5 : 11 + (row - 3) * 8.5);
    if ((i * 5 + row * 3) % 11 === 0 || Math.hypot(x + 30, z + 34) < 15) continue;
    house(x, z, 7 + ((i + row) % 3) * 1.2, 4.6, 0.08 * ((i + row) % 3), (i * 7 + row * 5) % 23 === 0);
  }
  // The Temple of the Sun and the Intihuatana, the stone that ties the sun.
  m.color(PALE).at(spine(48) - 17, height(spine(48) - 17, 48), 48, () => m.lathe(0, -0.5, 0, [[4.6, 0], [4.2, 5.2]], 14));
  m.at(-30, height(-30, -34), -34, () => m.color(PALE).box(0, -1, 0, 11, 2.2, 9).box(0, 1.2, 0, 6, 1, 5).box(0.4, 2.2, 0, 1.1, 2.4, 1.1));
  // The caretaker's hut, where every photo is taken from.
  house(spine(132) - 26, 128, 8, 5, 0.4, true);
}

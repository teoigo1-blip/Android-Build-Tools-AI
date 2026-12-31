import { monument } from "../landmark";
import type { P2, P3 } from "../model";

const WHITE = "#f3f3f0", SAIL = "#f6f3ec", FOLD = "#dfe0dd", SIDE = "#b9cad6+", BLUE = "#4f86ad", STEEL = "#e4e6e6";

/** How far the bow of the sail is from the mast at a height, as a share of its reach on the ground. */
const BOW: [number, number][] = [[0, 0.975], [25, 1], [60, 0.985], [95, 0.93], [130, 0.845], [165, 0.72], [195, 0.57], [225, 0.37], [252, 0.13]];
const bow = (y: number) => {
  const i = Math.max(1, BOW.findIndex(([h]) => h >= y)), [a, p] = BOW[i - 1], [b, q] = BOW[i];
  return p + ((q - p) * (y - a)) / (b - a);
};
/** End of a wing on the ground, and how far out the front of the sail is. */
const END = 93.3, WIDE = 38.9, FRONT = 108.8;

export default monument({
  lat: 25.14139, lon: 55.18528, size: 600,
  mask: [[[-52, -40], [51, -12], [52, 14], [40, 40], [14, 56], [-3, 58]], [[-43, 12], [-3, -39], [17, -23], [-23, 29]]],
  build(m) {
    // x goes from the mast, by the sea, to the sail, which looks at the shore.
    m.at(-48, 0, -32.8, () => {
      const TOP = 192, floors = [0, 8, ...Array.from({ length: 14 }, (_, i) => 8 + ((TOP - 8) * (i + 1)) / 14)];
      m.color("#d9d3c5").prism([[-9, -6], [-9, 6], [90, 43], [104, 32], [112, 0], [104, -32], [90, -43]], 0, 5);
      const front = (y: number, n = 10, out = 0): P3[] => Array.from({ length: n + 1 }, (_, i): P3 => {
        const a = -1 + (2 * i) / n, s = bow(y);
        return [(END - 1 + (FRONT - END) * (1 - a * a)) * s + 0.3 + out * (1 - a * a), y, a * (WIDE - 6) * s];
      });
      for (let i = 1; i < floors.length; i++) {
        const y0 = floors[i - 1], y1 = floors[i], a = bow(y0), b = bow(y1);
        m.mirror("z", () => {
          // Wing of rooms, straight from the mast to the bow.
          m.color(SIDE).quad([-3, y0, 4], [END * a, y0, WIDE * a], [END * b, y1, WIDE * b], [-3, y1, 4]);
          m.color("#8fb0c4").quad([END * a, y0, WIDE * a], [(END - 1) * a, y0, (WIDE - 6) * a], [(END - 1) * b, y1, (WIDE - 6) * b], [END * b, y1, WIDE * b]);
        });
        // The cloth between both wings, stretched over an arch at each step.
        const low = front(y0), high = front(y1 - 1.4), mid = front((y0 + y1) / 2, 10, 2.4), next = front(y1);
        low.slice(1).forEach((_, k) => {
          m.color(SAIL);
          m.quad(low[k + 1], low[k], mid[k], mid[k + 1]);
          m.quad(mid[k + 1], mid[k], high[k], high[k + 1]);
          m.color(FOLD).quad(high[k + 1], high[k], next[k], next[k + 1]);
        });
      }
      m.color(SIDE).quad([-3, 0, -4], [-3, 0, 4], [-3, TOP, 4], [-3, TOP, -4]);
      const s = bow(TOP);
      const lid: P2[] = [[-3, -4], ...front(TOP).map(([x, , z]): P2 => [x + 0.3, z]), [-3, 4]];
      m.color(FOLD).flat([[-3, -4], [END * s, -WIDE * s], ...lid.slice(1, -1), [END * s, WIDE * s], [-3, 4]], TOP);

      // Bows and mast, with the great braces on both sides.
      m.color(WHITE);
      m.mirror("z", () => {
        const out = 3.4, rail = BOW.map(([y, k]): P3 => [END * k + 1.5, y, WIDE * k + (y > 240 ? out * 0.5 : out)]);
        m.tube([...rail, [1.5, 264, 1.2]], 2.3, 6);
        const leg = (y: number): P3 => [-3, y, 4 + out], edge = (y: number): P3 => [END * bow(y) + 1.5, y, WIDE * bow(y) + out];
        m.tube([leg(0), [-3, 200, 4.4], [-1, 262, 1.4]], 2, 6);
        m.color(STEEL);
        for (const [a, b] of [[6, 66], [66, 126]]) { m.tube([leg(a), edge(b)], 1.5, 4); m.tube([edge(a), leg(b)], 1.5, 4); m.tube([leg(b), edge(b)], 1.3, 4); }
        m.tube([leg(126), edge(180)], 1.5, 4);
        m.tube([edge(126), leg(180)], 1.5, 4);
        m.tube([leg(184), edge(184)], 1.3, 4);
        for (const y of [66, 126, 184]) m.color(WHITE).beam([-3, y, 4], leg(y), 1.6);
        // The upper part of the sail is an open frame.
        m.color(WHITE).tube([[-2, 226, 3], edge(222)], 1, 4);
      });
      m.color(WHITE).lathe(-2.5, 0, 0, [[3, 180], [2.6, 262], [1.8, 268], [1.5, 296], [0.7, 298], [0.4, 321]], 8);
      // Restaurant that flies out on both sides, and the landing pad over the sail.
      m.color(BLUE).loft([{ ring: [[36, -30], [54, -30], [54, 30], [36, 30]], y: 196 }, { ring: [[33.5, -31], [56, -31], [56, 31], [33.5, 31]], y: 199 }, { ring: [[35, -30], [54.5, -30], [54.5, 30], [35, 30]], y: 204 }], { bottom: true });
      m.color(WHITE).box(44.7, 204, 0, 20, 1.2, 60);
      m.color("glass").box(44.7, 199.6, 0, 23, 2.6, 61.6);
      m.color(BLUE).prism([[4, -5], [40, -12], [40, 12], [4, 5]], TOP, 206);
      const px = 68;
      m.color(STEEL).lathe(px, 0, 0, [[0.4, 196], [4.6, 205], [5, 206], [12.4, 210], [12.4, 211.2]], 24);
      m.color("#9aa79c").lathe(px, 211.2, 0, [[11.6, 0.02], [11.6, 0.06]], 24);
      m.mirror("z", () => m.color(WHITE).tube([[52, 194, 8], [px - 2, 205, 3]], 0.9, 6));
    }, (37.6 * Math.PI) / 180);
  },
});

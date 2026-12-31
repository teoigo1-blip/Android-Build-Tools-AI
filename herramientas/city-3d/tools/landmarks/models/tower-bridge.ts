import { band, bay, pane, range, straight } from "../europe";
import { monument } from "../landmark";
import { rect, type Model, type P2, type P3 } from "../model";

const STONE = "#d8cdb6", PALE = "#e8dfcb", SHADE = "#c2b59b", SLATE = "#7f8c98", IRON = "#5f9cc4", WHITE = "#eef0ee", ROAD = "#9a9a98", GOLD = "#d9b250";
/** The bridge runs along x, 67 degrees off the compass; its eastern end here is the north bank. */
const TURN = (-67.3 * Math.PI) / 180;
/** Half the distance between the towers, and between the gates on the banks. */
const TOWER = 41.4, GATE = 137.5;
/** The road climbs from the banks to the lifting span. */
const road = (x: number) => { const a = Math.abs(x); return a < 52 ? 8.6 : a < 150 ? 8.6 - ((a - 52) / 98) * 2.2 : Math.max(0.3, 6.4 - (a - 150) * 0.145); };

/** Wall of a tower that looks to +z: `w` wide, in three storeys over the road. */
function front(m: Model, w: number, arch: boolean) {
  const line = straight(0, 0), y0 = 8;
  if (arch) bay(m, line, -w / 2, w / 2, y0, 22, { w: 8.6, top: 18.6, shape: "pointed", depth: 1.4, steps: 6, back: true }, STONE, PALE);
  else {
    m.color(STONE).quad([-w / 2, y0, 0], [w / 2, y0, 0], [w / 2, 22, 0], [-w / 2, 22, 0]);
    pane(m, 0, 11, 0.06, 2.4, 6, true);
  }
  m.color(STONE).quad([-w / 2, 22, 0], [w / 2, 22, 0], [w / 2, 47, 0], [-w / 2, 47, 0]);
  const n = arch ? 5 : 3, gap = (w - 3) / n;
  for (const [y, h] of [[24, 5.2], [31.4, 4.6], [38.4, 6]]) for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * gap;
    m.color(PALE).quad([x - gap * 0.36, y - 0.5, 0.08], [x + gap * 0.36, y - 0.5, 0.08], [x + gap * 0.36, y + h + 0.5, 0.08], [x - gap * 0.36, y + h + 0.5, 0.08]);
    pane(m, x - gap * 0.16, y, 0.14, gap * 0.24, h, true);
    pane(m, x + gap * 0.16, y, 0.14, gap * 0.24, h, true);
  }
}
/** Walls and vault of the way through. They look inwards, so `half` is negative. */
function passage(m: Model, w: number, half: number, y0: number, y1: number) {
  const x = w / 2 - 1.3;
  m.color(SHADE).quad([x, y0, -half], [-x, y0, -half], [-x, y1, -half], [x, y1, -half]);
  m.quad([-x, y0, half], [x, y0, half], [x, y1, half], [-x, y1, half]);
  m.quad([-x, y1, half], [x, y1, half], [x, y1, -half], [-x, y1, -half]);
}
/** Round turret on a corner, with its stone cone. */
function turret(m: Model) {
  m.color(STONE).lathe(0, 0, 0, [[1.9, 4], [1.9, 48]], 8, Math.PI / 8);
  m.color(PALE);
  for (const y of [22, 30, 37, 47.4]) m.lathe(0, y, 0, [[1.9, 0], [2.35, 0.5], [2.35, 1], [1.9, 1.2]], 8, Math.PI / 8);
  m.around(4, () => { for (const y of [25, 32, 41]) pane(m, 0, y, 1.8, 0.7, 3.2); }, Math.PI / 4);
  m.color(STONE).lathe(0, 48, 0, [[1.75, 0], [1.75, 3.4]], 8, Math.PI / 8);
  m.color(PALE).lathe(0, 51.4, 0, [[2.1, 0], [2.1, 0.6], [1.6, 0.9], [0.15, 8.4]], 8, Math.PI / 8);
  m.color(GOLD).lathe(0, 59.6, 0, [[0.18, 0], [0.4, 0.5], [0.12, 1], [0, 2.4]], 5);
}
function tower(m: Model) {
  const W = 9.4, D = 18.4;
  passage(m, W, -4.8, 8, 18.8);
  m.at(W / 2, 0, 0, () => front(m, D, true), -Math.PI / 2);
  m.at(-W / 2, 0, 0, () => front(m, D, true), Math.PI / 2);
  m.at(0, 0, D / 2, () => front(m, W, false));
  m.at(0, 0, -D / 2, () => front(m, W, false), Math.PI);
  m.color(PALE);
  for (const [y, h] of [[21.8, 1], [29.8, 0.8], [36.8, 0.8], [46.2, 1.4]]) m.loft([{ ring: rect(W, D), y }, { ring: rect(W + 0.9, D + 0.9), y: y + h * 0.5 }, { ring: rect(W + 0.9, D + 0.9), y: y + h }, { ring: rect(W, D), y: y + h + 0.1 }], { top: y > 40 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.at((x * W) / 2, 0, (z * D) / 2, () => turret(m));
  // Dormers, steep slate roof and the gilded crown.
  const gablet = (w: number, z: number, back: number) => m.at(0, 47.4, z, () => {
    const h = w * 1.35;
    m.color(STONE).quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, 3.2, 0], [-w / 2, 3.2, 0]);
    m.color(PALE).tri([-w / 2 - 0.3, 3.2, 0], [w / 2 + 0.3, 3.2, 0], [0, 3.2 + h, 0]);
    m.color(STONE).quad([w / 2, 0, 0], [w / 2, 0, -back], [w / 2, 3.2, -back], [w / 2, 3.2, 0]);
    m.quad([-w / 2, 0, -back], [-w / 2, 0, 0], [-w / 2, 3.2, 0], [-w / 2, 3.2, -back]);
    m.color(SLATE).quad([w / 2 + 0.3, 3.2, 0], [w / 2 + 0.3, 3.2, -back], [0, 3.2 + h, -back], [0, 3.2 + h, 0]);
    m.quad([-w / 2 - 0.3, 3.2, -back], [-w / 2 - 0.3, 3.2, 0], [0, 3.2 + h, 0], [0, 3.2 + h, -back]);
    pane(m, -w * 0.18, 0.7, 0.07, w * 0.24, 3.6, true);
    pane(m, w * 0.18, 0.7, 0.07, w * 0.24, 3.6, true);
  });
  for (const k of [0, 1]) m.at(0, 0, 0, () => { gablet(4.4, D / 2 - 0.2, 4); m.at(0, 0, 0, () => gablet(5.4, W / 2 - 0.1, 3), Math.PI / 2); }, k * Math.PI);
  m.color(SLATE).loft([{ ring: rect(W - 1, D - 1), y: 47.6 }, { ring: rect(5, 11), y: 55 }, { ring: rect(1.6, 6.4), y: 62.4 }]);
  m.color(GOLD).box(0, 62.4, 0, 1.9, 0.6, 6.7);
  for (const z of [-3, 3]) m.lathe(0, 63, z, [[0.25, 0], [0.55, 0.7], [0.15, 1.5], [0, 3.4]], 6);
}
/** The smaller towers on the banks, that hold down the chains. */
function gate(m: Model) {
  const W = 7, D = 20;
  passage(m, W, -4.9, 4, 15);
  for (const side of [0, 1]) m.at(0, 0, 0, () => {
    m.at(W / 2, 0, 0, () => {
      bay(m, straight(0, 0), -D / 2, D / 2, 5, 17.6, { w: 8.8, top: 14.8, shape: "pointed", depth: 1.4, steps: 6, back: true }, STONE, PALE);
      for (const x of [-6.8, 6.8]) { pane(m, x, 9, 0.06, 1.2, 3.4, true); pane(m, x, 14, 0.06, 1.2, 2.2); }
    }, -Math.PI / 2);
    m.at(0, 0, D / 2, () => { m.color(STONE).quad([-W / 2, 0, 0], [W / 2, 0, 0], [W / 2, 17.6, 0], [-W / 2, 17.6, 0]); pane(m, 0, 8.6, 0.06, 1.6, 4, true); });
  }, side * Math.PI);
  m.color(PALE).loft([{ ring: rect(W, D), y: 16.8 }, { ring: rect(W + 1, D + 1), y: 17.6 }, { ring: rect(W + 1, D + 1), y: 18.8 }]);
  m.color(SLATE).at(0, 18.6, 0, () => m.gable(0, 0, 0, D - 2, W - 1, 6, 4), Math.PI / 2);
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.at((x * W) / 2, 0, (z * D) / 2, () => {
    m.color(STONE).lathe(0, 0, 0, [[1.3, 0], [1.3, 20.4]], 8, Math.PI / 8);
    m.color(PALE).lathe(0, 20.4, 0, [[1.6, 0], [1.6, 0.6], [0.1, 4.6]], 8, Math.PI / 8);
  });
}

export default monument({
  lat: 51.5054822, lon: -0.0753801, size: 600, long: true,
  mask: [([[-196, -10], [-55, -10], [-52, -30], [52, -30], [55, -10], [196, -10], [196, 10], [55, 10], [52, 30], [-52, 30], [-55, 10], [-196, 10]] as P2[]).map(([x, z]): P2 => [x * Math.cos(TURN) - z * Math.sin(TURN), x * Math.sin(TURN) + z * Math.cos(TURN)])],
  build(m) {
    m.at(0, 0, 0, () => {
      for (const end of [0, 1]) m.at(0, 0, 0, () => {
        // Pier with pointed cutwaters.
        const pier = (k: number): P2[] => [[-10.7 * k, -15], [-4, -28.4 * k], [4, -28.4 * k], [10.7 * k, -15], [10.7 * k, 15], [4, 28.4 * k], [-4, 28.4 * k], [-10.7 * k, 15]];
        m.at(TOWER, 0, 0, () => {
          m.color(SHADE).loft([{ ring: pier(1), y: -3 }, { ring: pier(0.97), y: 6.4 }], { top: false });
          m.color(PALE).loft([{ ring: pier(1.02), y: 6.4 }, { ring: pier(1.02), y: 7.6 }]);
          tower(m);
          // Cabins of the bridge masters on the pier.
          for (const z of [-15.6, 15.6]) {
            m.color(STONE).box(0, 7.6, z, 7, 4.4, 5);
            m.color(SLATE).gable(0, 12, z, 7.6, 5.6, 2.4, 2);
          }
        });
        m.at(GATE, 0, 0, () => gate(m));

        // The road of the side span, its stone ends on the bank and its railing.
        const floor = (x0: number, x1: number, steps: number, thick: (s: number) => number, color: string, half: number) => {
          const stops = range(steps, x0, x1);
          m.color(ROAD);
          band(m, (s, d) => [s, half - d], stops, (s) => road(s) - thick(s), road, 0, half * 2, { front: false, back: false });
          m.color(color);
          for (const side of [1, -1]) {
            const p = (s: number, y: number, z: number): P3 => [s, y, z * side];
            for (let i = 1; i < stops.length; i++) {
              const a = stops[i - 1], b = stops[i], flip = side < 0;
              const quad = (q: P3[]) => (flip ? m.quad(q[3], q[2], q[1], q[0]) : m.quad(q[0], q[1], q[2], q[3]));
              quad([p(a, road(a) - thick(a), half + 0.3), p(b, road(b) - thick(b), half + 0.3), p(b, road(b) + 1.3, half + 0.3), p(a, road(a) + 1.3, half + 0.3)]);
              quad([p(a, road(a) + 1.3, half + 0.3), p(b, road(b) + 1.3, half + 0.3), p(b, road(b) + 1.3, half - 0.3), p(a, road(a) + 1.3, half - 0.3)]);
              if (i === stops.length - 1) quad([p(b, 0, half + 0.3), p(b, 0, half - 0.3), p(b, road(b) + 1.3, half - 0.3), p(b, road(b) + 1.3, half + 0.3)]);
              quad([p(b, road(b), half - 0.3), p(a, road(a), half - 0.3), p(a, road(a) + 1.3, half - 0.3), p(b, road(b) + 1.3, half - 0.3)]);
            }
          }
        };
        floor(52, 134, 4, () => 1.6, IRON, 8.6);
        floor(134, 194, 5, road, STONE, 8.6);
        // Footways and road through the pier and the tower.
        m.color(ROAD).box(TOWER, 7.6, 0, 21.4, 1, 17.2);

        // Chains: a deep curved girder that hangs from the tower and rises again to the gate.
        const low = 107;
        const chain = (x: number, top: boolean) => {
          const long = x < low, t = long ? (low - x) / (low - TOWER - 5) : (x - low) / (GATE - low - 3.5);
          const y = long ? 11 + 28 * t ** 1.75 : 11 + 7 * t ** 1.35, deep = 3.6 * Math.sin(Math.PI * Math.min(1, Math.max(0, long ? t * 0.94 + 0.03 : t))) + 0.4;
          return y + (top ? deep * 0.5 : -deep * 0.5);
        };
        const stops = [...range(12, TOWER + 5, low), ...range(4, low, GATE - 3.5).slice(1)];
        for (const z of [-8.9, 8.9]) {
          const at = (x: number, top: boolean): P3 => [x, chain(x, top), z];
          m.color(IRON);
          m.tube(stops.map((x) => at(x, true)), 0.42, 4);
          m.tube(stops.map((x) => at(x, false)), 0.42, 4);
          stops.forEach((x, i) => {
            if (i) m.color(WHITE).beam(at(stops[i - 1], i % 2 === 0), at(x, i % 2 === 1), 0.4);
            if (i && i < stops.length - 1 && chain(x, false) - road(x) > 2) m.color(WHITE).beam([x, road(x) + 1, z], at(x, false), 0.32);
          });
        }

        // One leaf of the lifting span, with its curved underside.
        const leaf = range(6, 0.15, 31), under = (x: number) => 7.4 - 4.6 * (x / 31) ** 2;
        m.color(ROAD);
        band(m, (s, d) => [s, 7.6 - d], leaf, under, 8.6, 0, 15.2, { front: false, back: false });
        for (const side of [0, 1]) for (const [y0, y1, color] of [[under, 8.9, IRON], [9.2, 10, WHITE]] as [number | ((x: number) => number), number, string][]) {
          m.color(color);
          band(m, (s, d) => [s, (side ? 8.2 : -7.6) - d], leaf, y0, y1, 0, 0.6);
        }
        // High walkways between the towers, lattices of blue and white.
        for (const z of [-5.6, 5.6]) {
          m.color(WHITE).box(18.4, 40, z, 36.6, 0.7, 3.4);
          m.color(IRON).box(18.4, 44.6, z, 36.6, 0.8, 3.6);
          m.color("glass").box(18.4, 40.7, z, 36.6, 3.9, 2.4);
          for (const side of [-1.55, 1.55]) for (let k = 0; k < 9; k++) {
            const x = 0.2 + k * 4.05;
            m.color(WHITE).beam([x, 40.7, z + side], [x + 4.05, 44.6, z + side], 0.35);
            m.beam([x, 44.6, z + side], [x + 4.05, 40.7, z + side], 0.35);
          }
          // Brackets under the ends of the walkways.
          m.color(IRON).beam([36.6, 34.6, z], [28, 40, z], 0.9);
        }
      }, end * Math.PI);
    }, TURN);
  },
});

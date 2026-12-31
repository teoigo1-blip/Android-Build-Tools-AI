import { strip, truss } from "../bridges";
import { monument } from "../landmark";
import type { P3 } from "../model";

const STEEL = "#8b939a", STONE = "#d2c3a6";
const HALF = 251.5, DECK = 54, PANELS = 28;
const low = (x: number) => 118 - 106 * (x / HALF) ** 2;
const high = (x: number) => 134 - 62 * (Math.abs(x) / HALF) ** 1.9;

export default monument({
  lat: -33.8523, lon: 151.21067, size: 1000, long: true,
  mask: [strip(1150, 52, -62.6)],
  build(m) {
    m.at(0, 0, 0, () => {
      const at = (i: number) => -HALF + (2 * HALF * i) / PANELS;
      m.color(STEEL);
      for (const z of [-15, 15]) {
        for (let i = 0; i < PANELS; i++) {
          const a = at(i), b = at(i + 1);
          m.beam([a, low(a), z], [b, low(b), z], 3.2).beam([a, high(a), z], [b, high(b), z], 2.8);
          m.beam([a, low(a), z], [a, high(a), z], 1.5);
          // The diagonals lean towards the middle of the arch.
          if (i < PANELS / 2) m.beam([a, high(a), z], [b, low(b), z], 1.4); else m.beam([a, low(a), z], [b, high(b), z], 1.4);
          if (low(a) > DECK + 4) m.beam([a, DECK, z], [a, low(a), z], 0.9);
          else if (i) m.beam([a, low(a), z], [a, DECK, z], 1.1);
        }
      }
      for (let i = 0; i <= PANELS; i++) {
        const x = at(i), next = at(Math.min(PANELS, i + 1));
        m.beam([x, high(x), -15], [x, high(x), 15], 1.2);
        if (low(x) > DECK + 9 || low(x) < DECK - 6) m.beam([x, low(x), -15], [x, low(x), 15], 1.2);
        m.beam([x, high(x), i % 2 ? -15 : 15], [next, high(next), i % 2 ? 15 : -15], 0.8);
      }
      // Deck with its lanes, and the railway on the west side.
      m.color("#7d858b").box(0, DECK - 3, 0, 1150, 3, 48);
      m.color("#5d646b").box(0, DECK, 0, 1150, 0.35, 40);
      m.color("#eef0ef");
      for (let x = -560; x < 560; x += 16) for (const z of [-10, -6, -2, 2, 6, 10]) m.box(x, DECK + 0.35, z, 6, 0.12, 0.5);
      m.color(STEEL);
      for (const z of [-24, 24]) m.box(0, DECK, z, 1150, 1.8, 0.7);
      for (const side of [-1, 1]) for (const z of [-15, 15]) truss(m, side * 262, side * 572, DECK - 3, z, 9, 20, 1.3);

      // Four pairs of pylons: for looks, they hold nothing.
      for (const side of [-1, 1]) {
        m.color("#c2b397").box(side * 266, -3, 0, 34, 40, 66);
        for (const z of [-28, 28]) m.at(side * 266, 0, z, () => {
          const ring = (w: number, d: number): [number, number][] => [[-w, -d], [w, -d], [w, d], [-w, d]];
          m.color(STONE).loft([{ ring: ring(10, 6.5), y: 37 }, { ring: ring(8, 5.2), y: 78 }]);
          m.loft([{ ring: ring(8.8, 6), y: 78 }, { ring: ring(8.8, 6), y: 80.5 }], { bottom: true });
          m.loft([{ ring: ring(7.2, 4.6), y: 80.5 }, { ring: ring(6.6, 4.2), y: 89 }]);
          m.color("#5a5347");
          for (const face of [-1, 1]) m.box(0, 58, face * 5.75, 3, 9, 0.8);
        });
        m.color(STONE);
        for (let i = 1; i <= 5; i++) for (const z of [-15, 15]) m.box(side * (266 + i * 56), 0, z, 5, DECK - 12, 9);
      }
      const lamps: P3[] = [];
      for (let x = -540; x <= 540; x += 45) lamps.push([x, DECK, 0]);
      m.color(STEEL);
      for (const [x, y] of lamps) for (const z of [-20.5, 20.5]) m.beam([x, y, z], [x, y + 8, z], 0.45);
    }, (-62.6 * Math.PI) / 180);
  },
});

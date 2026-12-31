import { hang, hangers, strip, truss } from "../bridges";
import { monument } from "../landmark";

const RED = "#b9523f", DARK = "#9c4434";
const HALF = 506, TOP = 190, DECK = 72, SIDE = 483;
export default monument({
  lat: 38.6893, lon: -9.17697, size: 1600, long: true,
  mask: [strip(1990, 60, 80.7)],
  build(m) {
    m.at(0, 0, 0, () => {
      for (const side of [-1, 1]) m.at(side * HALF, 0, 0, () => {
        m.color("#cfc6b6").loft([{ ring: [[-20, -24], [20, -24], [20, 24], [-20, 24]], y: -3 }, { ring: [[-17, -21], [17, -21], [17, 21], [-17, 21]], y: 11 }]);
        const wide = (y: number) => 14.6 - (y / TOP) * 2.6;
        for (const z of [-1, 1]) m.color(RED).beam([0, 10, z * wide(10)], [0, TOP, z * wide(TOP)], 5, 8.6);
        // Crosses all the way up are what tells it from the Golden Gate.
        m.color(DARK);
        for (const [a, b] of [[12, 38], [38, 62], [84, 118], [118, 152], [152, 184]]) for (const x of [-2.4, 2.4]) {
          m.beam([x, a, -wide(a)], [x, b, wide(b)], 1.7).beam([x, a, wide(a)], [x, b, -wide(b)], 1.7);
          m.beam([x, b, -wide(b)], [x, b, wide(b)], 1.8);
        }
        m.color(RED);
        for (const z of [-1, 1]) m.box(0, TOP, z * wide(TOP), 8, 2.4, 6);
      });
      m.color(RED).box(0, DECK - 1.2, 0, 2 * (HALF + SIDE), 1.2, 23);
      m.color("#666c72").box(0, DECK, 0, 2 * (HALF + SIDE), 0.3, 20);
      m.color("#eee8d8");
      for (let x = -970; x < 970; x += 22) for (const z of [-6.6, -3.3, 3.3, 6.6]) m.box(x, DECK + 0.3, z, 8, 0.12, 0.5);
      // The railway runs inside the girder.
      m.color("#7c8287").box(0, DECK - 10.4, 0, 2 * (HALF + SIDE), 0.8, 12);
      for (const z of [-11.4, 11.4]) {
        m.color(RED);
        truss(m, -(HALF + SIDE), HALF + SIDE, DECK - 1.2, z, 10, 84, 1);
        const main = hang([-HALF, TOP, z], [HALF, TOP, z], TOP - DECK - 5, 56);
        m.tube(main, 0.95, 6);
        hangers(m, main, DECK, 0.45);
        for (const side of [-1, 1]) {
          const back = hang([side * HALF, TOP, z], [side * (HALF + SIDE), DECK + 3, z], 24, 26);
          m.tube(back, 0.95, 6);
          hangers(m, back, DECK, 0.45);
        }
      }
      for (const side of [-1, 1]) m.color("#cfc6b6").box(side * (HALF + SIDE + 6), 0, 0, 16, DECK - 1.2, 30);
    }, (80.7 * Math.PI) / 180);
  },
});

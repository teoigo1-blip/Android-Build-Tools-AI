import { hang, hangers, strip, truss } from "../bridges";
import { monument } from "../landmark";

const RED = "#c4513a", DARK = "#a8432f", ROAD = "#666c72";
const HALF = 640, TOP = 227, DECK = 75, SIDE = 343;

export default monument({
  lat: 37.8199, lon: -122.47844, size: 1600, long: true,
  mask: [strip(1990, 150, -97.3)],
  build(m) {
    // Almost north to south: local x looks to Marin.
    m.at(0, 0, 0, () => {
      for (const side of [-1, 1]) m.at(side * HALF, 0, 0, () => {
        m.color("#cfc8ba").loft([{ ring: [[-22, -28], [22, -28], [22, 28], [-22, 28]], y: -3 }, { ring: [[-20, -26], [20, -26], [20, 26], [-20, 26]], y: 12 }]);
        // The legs get thinner in steps, which makes them look taller.
        const steps = [[12, 82, 8.4, 5.6], [82, 122, 7.4, 5], [122, 159, 6.6, 4.5], [159, 194, 5.9, 4.1], [194, 226, 5.2, 3.7]];
        for (const z of [-13.7, 13.7]) for (const [y0, y1, w, d] of steps) {
          m.color(RED).box(0, y0, z, w * 1.55, y1 - y0, d * 1.25);
          m.color(DARK);
          for (const face of [-1, 1]) m.box(face * w * 0.79, y0 + 1, z, 0.35, y1 - y0 - 2, d * 0.45);
        }
        m.color(RED);
        for (const [y, h] of [[112, 11], [150, 10], [185, 9.5], [217, 10]]) {
          m.box(0, y, 0, 6.6, h, 24);
          m.color(DARK);
          for (const face of [-1, 1]) for (let z = -8; z <= 8; z += 4) m.box(face * 3.4, y + 1.6, z, 0.4, h - 3.2, 1.6);
          m.color(RED);
        }
        // Crosses under the road.
        for (const x of [-4, 4]) for (const [a, b] of [[14, 40], [40, 66]]) m.beam([x, a, -11], [x, b, 11], 2).beam([x, a, 11], [x, b, -11], 2);
        for (const z of [-13.7, 13.7]) m.box(0, 226, z, 9, 2.4, 6);
      });
      m.color(RED).box(0, DECK - 1.2, 0, 2 * (HALF + SIDE), 1.2, 27.4);
      m.color(ROAD).box(0, DECK, 0, 2 * (HALF + SIDE), 0.3, 19);
      m.color("#f0e6c8");
      for (let x = -960; x < 960; x += 20) for (const z of [-6, -3, 3, 6]) m.box(x, DECK + 0.3, z, 7, 0.12, 0.5);
      m.color(RED);
      for (const z of [-13.2, 13.2]) {
        truss(m, -(HALF + SIDE), HALF + SIDE, DECK - 1.2, z, 7.6, 84, 1);
        m.box(0, DECK, z, 2 * (HALF + SIDE), 1.5, 0.5);
        const main = hang([-HALF, TOP, z], [HALF, TOP, z], TOP - DECK - 4, 60);
        m.tube(main, 1.05, 6);
        hangers(m, main, DECK, 0.5);
        for (const side of [-1, 1]) {
          const back = hang([side * HALF, TOP, z], [side * (HALF + SIDE), DECK + 3, z], 12, 20);
          m.tube(back, 1.05, 6);
          hangers(m, back, DECK, 0.5);
        }
      }
      for (const side of [-1, 1]) m.color("#cfc8ba").box(side * (HALF + SIDE + 6), 0, 0, 16, DECK - 1.2, 34);
    }, (-97.3 * Math.PI) / 180);
  },
});

import { hang, hangers, strip, truss } from "../bridges";
import { monument } from "../landmark";
import type { P3 } from "../model";

const GRANITE = "#bfa98a", TRIM = "#d3c1a2", IRON = "#a8927a", CABLE = "#c9bda9";
const HALF = 243, TOP = 82, DECK = 40, SIDE = 284;

export default monument({
  lat: 40.70587, lon: -73.99655, size: 1000, long: true,
  mask: [strip(1070, 34, 46.4)],
  build(m) {
    m.at(0, 0, 0, () => {
      for (const side of [-1, 1]) m.at(side * HALF, 0, 0, () => {
        m.color("#a8957a").box(0, -3, 0, 24, 7, 46);
        // Two tall pointed arches in each tower.
        m.color(GRANITE).at(0, 4, 0, () => {
          m.arcade(40, 66, 14, [{ x: -8.6, w: 10.6, sill: 32, h: 60 }, { x: 8.6, w: 10.6, sill: 32, h: 60 }]);
          m.flat([[-20, -7], [20, -7], [20, 7], [-20, 7]], 66);
        }, Math.PI / 2);
        m.color(TRIM).box(0, 70, 0, 17.5, 2.4, 43).box(0, 72.4, 0, 16, 5, 41).box(0, 77.4, 0, 18.5, 2.2, 44).box(0, 79.6, 0, 15, 2.4, 39);
        m.color(GRANITE);
        for (const z of [-18.5, 0, 18.5]) m.box(0, 4, z, 17.5, 66, 4.6);
        m.color(TRIM).box(0, 33, 0, 18.5, 1.6, 43);
      });
      m.color(IRON).box(0, DECK - 1.6, 0, 1060, 1.6, 26);
      m.color("#646a70").box(0, DECK, -7.4, 1060, 0.3, 9.5).box(0, DECK, 7.4, 1060, 0.3, 9.5);
      // The wooden walk above the traffic.
      m.color("#a57c55").box(0, DECK + 4.2, 0, 1060, 0.6, 4.6);
      m.color(IRON);
      for (const z of [-12.8, -2.4, 2.4, 12.8]) truss(m, -530, 530, DECK + 4.4, z, 5.2, 62, 0.6);
      for (const z of [-12.6, -4.2, 4.2, 12.6]) {
        const main = hang([-HALF, TOP, z], [HALF, TOP, z], TOP - DECK - 6, 40);
        m.color(CABLE).tube(main, 0.55, 5);
        hangers(m, main, DECK, 0.28);
        for (const side of [-1, 1]) {
          const back = hang([side * HALF, TOP, z], [side * (HALF + SIDE), DECK + 1, z], 9, 24);
          m.tube(back, 0.55, 5);
          hangers(m, back, DECK, 0.28);
          // The stays that open like a fan from each tower: the signature of this bridge.
          const top: P3 = [side * HALF, TOP - 2, z];
          for (let k = 1; k <= 10; k++) for (const way of [-1, 1]) m.beam(top, [side * HALF + way * k * 12.5, DECK, z], 0.26);
        }
      }
      m.color(GRANITE);
      for (const side of [-1, 1]) m.box(side * (HALF + SIDE + 8), 0, 0, 18, DECK - 1.6, 32);
    }, (46.4 * Math.PI) / 180);
  },
});

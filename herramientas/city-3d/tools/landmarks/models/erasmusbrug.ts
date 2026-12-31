import { strip } from "../bridges";
import { monument } from "../landmark";
import type { P3 } from "../model";

const WHITE = "#e6ecef", SHADE = "#cdd6db";
export default monument({
  lat: 51.90938, lon: 4.48662, size: 1000, long: true,
  mask: [strip(640, 34, 36.2)],
  build(m) {
    m.at(-6, 0, 4, () => {
      const deck = 15;
      m.color(SHADE).box(0, deck - 2.4, 0, 660, 2.4, 30);
      m.color("#666e75").box(0, deck, -8.6, 660, 0.25, 9).box(0, deck, 8.6, 660, 0.25, 9);
      m.color("#98a88a").box(0, deck, 0, 660, 0.22, 6.5);
      m.color("#a9604e").box(0, deck, -14.2, 660, 0.24, 1.8).box(0, deck, 14.2, 660, 0.24, 1.8);
      // "The swan": two legs that lean back, bend, and meet in a neck 139 m high.
      const foot = 70, bend = 26;
      const neck: P3[] = [[foot - 6, deck, 0], [bend + 20, 62, 0], [bend + 6, 92, 0], [bend - 6, 118, 0], [bend - 9, 139, 0]];
      m.color(WHITE);
      for (const s of [-1, 1]) {
        const wide = [15.5, 10, 6.2, 3, 1.8];
        const leg = neck.map(([x, y], i): P3 => [x, y, s * wide[i]]);
        for (let i = 1; i < leg.length; i++) m.beam(leg[i - 1], leg[i], [7.4, 6.6, 5.6, 4.6][i - 1], [9.5, 8.5, 7.2, 5.6][i - 1]);
        // Back stays to the shore side.
        m.color(SHADE);
        for (const k of [0, 1.6]) m.beam([bend - 7, 133, s * 2], [foot + 78 + k * 4, deck, s * 13.6], 1.1);
        for (let i = 0; i < 16; i++) m.beam([bend - 5 + (16 - i) * 0.55, 134 - i * 3.4, s * (1.9 + i * 0.16)], [foot - 280 + i * 15.5, deck, s * 13.6], 0.42);
        m.color(WHITE);
      }
      m.beam([bend + 21, 60, -10], [bend + 21, 60, 10], 3.4).beam([bend + 8, 88, -6], [bend + 8, 88, 6], 3);
      m.color("#c4bfb4").box(foot, -3, 0, 22, 15.6, 40).box(foot + 82, -3, 0, 16, 15.6, 36).box(-215, -3, 0, 13, 15.6, 30);
      for (const x of [215, 265, -270]) m.box(x, -3, 0, 7, 15.6, 26);
      m.color(SHADE);
      for (const z of [-15, 15]) m.box(0, deck, z, 660, 1.1, 0.3);
    }, (36.1 * Math.PI) / 180);
  },
});

import { monument } from "../landmark";
import type { P3 } from "../model";

const WHITE = "#eeece4";
export default monument({
  lat: 47.62046, lon: -122.34928, size: 400,
  mask: [[[-22, -22], [22, -22], [22, 22], [-22, 22]]],
  build(m) {
    const waist: [number, number][] = [[0, 18], [15, 14.4], [35, 10.6], [60, 7.4], [85, 5.6], [105, 5.2], [125, 6.2], [140, 8.4], [150, 11.5]];
    m.color("#cfcabf").cylinder(0, 0, 0, 21, 2, 36).color("glass").cylinder(0, 2, 0, 15, 5, 30).color(WHITE).cylinder(0, 7, 0, 16.5, 0.9, 30);
    // Three legs, each a pair of beams, pinched at the waist.
    m.around(3, () => {
      m.color(WHITE);
      for (const z of [-1, 1]) {
        const path = waist.map(([y, r]): P3 => [r, y, z * (1.1 + r * 0.16)]);
        for (let i = 1; i < path.length; i++) m.beam(path[i - 1], path[i], 1.35, 1.9);
      }
      for (const [y, r] of waist.slice(1)) m.beam([r, y, -(1.1 + r * 0.16)], [r, y, 1.1 + r * 0.16], 0.9);
    }, Math.PI / 6);
    m.color("#b9bcb8").lathe(0, 0, 0, [[3.2, 0], [3.2, 148]], 6);
    m.color("#e3b04e");
    m.around(3, () => m.box(3.9, 62, 0, 1.6, 5, 2.4), Math.PI / 2);
    m.color(WHITE).lathe(0, 30.5, 0, [[4, 0], [9.6, 0.6], [9.6, 1.4], [4, 1.8]], 24);
    // The saucer.
    m.color(WHITE).lathe(0, 146, 0, [[4, 0], [12, 2.6], [19.5, 4.4], [21, 5]], 48);
    m.around(24, () => m.beam([11, 148, 0], [21, 151.6, 0], 0.55));
    m.color("glass").lathe(0, 151, 0, [[17.8, 0], [18.6, 3.6]], 48);
    m.color(WHITE).lathe(0, 154.6, 0, [[20.4, 0], [21, 0.5], [20.4, 1]], 48).color("glass").lathe(0, 155.6, 0, [[16.4, 0], [15.6, 3]], 40);
    m.color("#d98d4a").lathe(0, 158.6, 0, [[17.4, 0], [17.4, 0.6], [11, 2.6], [6, 4.2], [4.4, 5]], 48);
    m.color(WHITE).lathe(0, 163.4, 0, [[4.4, 0], [3.2, 3], [1.4, 8], [0.8, 14], [0.35, 21]], 12);
  },
});

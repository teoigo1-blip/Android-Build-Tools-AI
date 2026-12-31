import { circle, rect, type P2 } from "../model";
import { strip } from "../bridges";
import { monument } from "../landmark";

const STONE = "#e2d8c3", WARM = "#cfc1a6", ROOF = "#b9b2a4";
export default monument({
  lat: 43.33732, lon: 17.81497, size: 250, long: true,
  mask: [strip(48, 6, -12), circle(7, 10).map(([x, z]): P2 => [x + 24, z - 7]), circle(8, 10).map(([x, z]): P2 => [x - 25, z + 7])],
  build(m) {
    m.at(0, 0, 0, () => {
      // One slim arch, 28 m wide, whose back rises to a point in the middle.
      const n = 24, reach = 23, r = 14.4;
      const back = (x: number) => 16.4 - 5.2 * (Math.abs(x) / reach) ** 1.25, belly = (x: number) => (Math.abs(x) < r ? 1.2 + 12.4 * Math.sqrt(1 - (x / r) ** 2) : -3);
      for (let i = 0; i < n; i++) {
        const a = -reach + (2 * reach * i) / n, b = a + (2 * reach) / n;
        const [ta, tb, ua, ub] = [back(a), back(b), belly(a + 0.001), belly(b - 0.001)];
        for (const s of [-1, 1]) {
          const z = s * 2.2;
          m.color(STONE);
          if (s > 0) m.quad([a, ua, z], [b, ub, z], [b, tb, z], [a, ta, z]); else m.quad([a, ta, z], [b, tb, z], [b, ub, z], [a, ua, z]);
          m.color(WARM).beam([a, ta - 1.5, z * 1.03], [b, tb - 1.5, z * 1.03], 0.4);
          m.color(STONE).beam([a, ta + 0.5, z], [b, tb + 0.5, z], 0.45, 1);
        }
        m.color("#d6cbb4").quad([a, ta, 2.2], [b, tb, 2.2], [b, tb, -2.2], [a, ta, -2.2]);
        m.color(WARM).quad([a, ua, -2.2], [b, ub, -2.2], [b, ub, 2.2], [a, ua, 2.2]);
      }
      m.color(STONE).quad([-reach, back(reach), -2.2], [-reach, 0, -2.2], [-reach, 0, 2.2], [-reach, back(reach), 2.2]);
      m.quad([reach, back(reach), 2.2], [reach, 0, 2.2], [reach, 0, -2.2], [reach, back(reach), -2.2]);
      for (const s of [-1, 1]) m.color(WARM).loft([{ ring: rect(9, 13).map(([x, z]): P2 => [x + s * 20.5, z]), y: -3 }, { ring: rect(8, 9).map(([x, z]): P2 => [x + s * 21.5, z]), y: 8.5 }]);
      // The two keepers: a round tower and a square one.
      m.color(WARM).lathe(-25.5, 0, 6.8, [[6.4, 0], [5.9, 21]], 20).color(ROOF).lathe(-25.5, 21, 6.8, [[6.5, 0], [0, 5.5]], 20);
      m.color(WARM).prism(rect(10, 10).map(([x, z]): P2 => [x + 26, z - 7.4]), 0, 19).color(ROOF).pyramid(26, 19, -7.4, 11, 11, 5);
      m.color("#4c463c");
      for (const y of [9, 14.5]) { m.box(26, y, -2.35, 1, 1.7, 0.3).box(20.95, y, -7.4, 0.3, 1.7, 1); m.box(-19.4, y, 6.8, 0.5, 1.6, 0.9); }
    }, (-12.1 * Math.PI) / 180);
  },
});

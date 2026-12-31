import { monument } from "../landmark";
import type { P2, P3 } from "../model";

const COPPER = "#84b3a0", SHADE = "#74a392", STONE = "#d6cbb5", FORT = "#b9ae9a";
/** Half depth and half width of the robe at each height over her feet. */
const ROBE: [y: number, deep: number, wide: number][] = [
  [0, 5.2, 5.6], [2, 4.9, 5.4], [6, 4.5, 5.1], [10, 4.2, 4.9], [14, 4, 4.8], [18, 3.7, 4.6], [21, 3.4, 4.5], [24, 3.2, 4.7], [26, 2.8, 4.2], [27.3, 1.9, 2.8], [28.4, 1.2, 1.4], [29.6, 1.15, 1.15],
];

export default monument({
  lat: 40.68925, lon: -74.0445, size: 250,
  mask: [Array.from({ length: 12 }, (_, i): P2 => [Math.cos(i / 12 * 6.283) * 62, Math.sin(i / 12 * 6.283) * 62])],
  build(m) {
    // She looks to the south-east, over the ships that come in.
    m.at(0, 0, 0, () => {
      const star = (r: number, inner: number): P2[] => Array.from({ length: 22 }, (_, i) => {
        const a = ((i + 0.5) / 22) * Math.PI * 2, d = i % 2 ? inner : r;
        return [Math.cos(a) * d, Math.sin(a) * d];
      });
      m.color(FORT).loft([{ ring: star(58, 41), y: 0 }, { ring: star(57, 40), y: 7.5 }]);
      m.color(STONE).loft([{ ring: star(57.6, 40.6), y: 7.5 }, { ring: star(57.6, 40.6), y: 8.4 }], { bottom: true });
      m.color("#9fb07f").flat(star(52, 36), 8.5);
      m.color(STONE);
      const tier = (w0: number, y0: number, w1: number, y1: number) => {
        const at = (w: number): P2[] => [[-w, -w], [w, -w], [w, w], [-w, w]];
        m.loft([{ ring: at(w0), y: y0 }, { ring: at(w1), y: y1 }]);
      };
      tier(20, 8.4, 19, 12);
      tier(16.5, 12, 15.5, 17);
      tier(12.2, 17, 10.6, 37);
      tier(12.4, 26.5, 12.4, 27.5);
      tier(11.8, 37, 11.8, 38.2);
      tier(10.4, 38.2, 9.6, 43.5);
      tier(11, 43.5, 11, 45);
      tier(8, 45, 7.4, 47);
      // The loggia: three dark bays between pillars on each side.
      m.around(4, () => {
        for (const z of [-4.2, 0, 4.2]) {
          m.color("#6b6559");
          m.at(11.5, 28.4, z, () => m.loft([{ ring: [[-0.4, -1.4], [0.35, -1.4], [0.35, 1.4], [-0.4, 1.4]], y: 0 }, { ring: [[-0.4, -1.4], [-0.1, -1.4], [-0.1, 1.4], [-0.4, 1.4]], y: 7.6 }]));
        }
        m.color(STONE);
        for (const z of [-6.6, -2.1, 2.1, 6.6]) m.box(11.6, 27.5, z, 1.5, 9.5, 1.5);
        for (let z = -9; z <= 9; z += 3) m.box(11.6, 38.2, z, 0.5, 1.3, 1.6);
      });

      m.at(0, 47, 0, () => {
        // Folds get deeper towards the feet and turn a little, as cloth does.
        const sides = 56;
        const robe = (y: number, deep: number, wide: number): P2[] => Array.from({ length: sides }, (_, i) => {
          const a = (i / sides) * Math.PI * 2, fold = 1 + (0.085 - y * 0.0022) * Math.sin(a * 14 + y * 0.12) + 0.03 * Math.sin(a * 5 - y * 0.2);
          return [Math.cos(a) * deep * fold + (y < 3 ? 0.4 : 0), Math.sin(a) * wide * fold];
        });
        m.color(COPPER).loft(ROBE.map(([y, d, w]) => ({ ring: robe(y, d, w), y })), { top: false });
        // The cloak that crosses her chest from the left shoulder.
        m.color(SHADE);
        for (let k = 0; k < 5; k++) m.tube([[1.2, 26 - k * 1.7, -3.9], [3.2 + k * 0.12, 22.6 - k * 1.8, -1.4], [3.6 + k * 0.1, 18 - k * 1.8, 1.8], [1.6, 14.4 - k * 1.6, 4.6]], 0.42, 5);
        m.tube([[0.4, 26.4, -4], [-1.8, 20, -4.9], [-2.4, 8, -4.9]], 1.1, 6);

        // Head, hair and the crown with its seven rays.
        m.color(COPPER).lathe(0.25, 29, 0, [[1.1, 0], [1.7, 1], [1.95, 2.3], [1.85, 3.6], [1.3, 4.7], [0, 5.2]], 18);
        m.beam([2.05, 32, 0], [2.35, 31.1, 0], 0.5);
        m.color(SHADE).lathe(-0.55, 29.4, 0, [[1.3, 0], [2, 1.2], [2.1, 2.8], [1.5, 4.2], [0, 4.8]], 14);
        m.color(COPPER);
        const band: P3[] = [], rays = 7;
        for (let i = 0; i <= 12; i++) { const a = -Math.PI * 0.58 + (i / 12) * Math.PI * 1.16; band.push([0.2 + Math.cos(a) * 2.15, 32.9 + Math.cos(a) * 0.5, Math.sin(a) * 2.15]); }
        m.tube(band, 0.5, 4);
        for (let i = 0; i < rays; i++) {
          const a = -Math.PI / 2 + (i / (rays - 1)) * Math.PI;
          // Together they open like a fan that leans forward.
          const from: P3 = [0.9 + Math.cos(a) * 0.9, 33.4 + Math.cos(a) * 0.9, Math.sin(a) * 2], to: P3 = [1.6 + Math.cos(a) * 2.1, 34.6 + Math.cos(a) * 2.6, Math.sin(a) * 5];
          const mid: P3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
          m.beam(from, mid, 0.62).beam(mid, to, 0.36);
        }

        // The right arm, with its sleeve fallen to the shoulder, and the torch.
        m.tube([[-0.2, 23.4, 3.6], [0, 26, 4.7], [0.2, 28.6, 5.4]], 1.75, 9);
        m.tube([[0.2, 28.4, 5.35], [0.5, 32, 5.8], [0.7, 35.4, 5.9]], 1.08, 9);
        m.lathe(0.8, 35, 5.9, [[0.9, 0], [1.15, 0.8], [0.8, 1.7]], 10);
        m.color(SHADE).lathe(0.8, 36.4, 5.9, [[0.35, 0], [0.5, 1.4], [1.7, 2.3], [1.85, 2.4], [1.85, 3.3], [1.55, 3.3], [1.5, 2.6]], 14);
        m.color("#e9b949").lathe(0.8, 39, 5.9, [[0.9, 0], [1.35, 1], [1.2, 2.4], [0.7, 4], [0, 5.6]], 9);
        // The tablet, held by the left arm against her side.
        m.color(COPPER).tube([[-0.3, 24.6, -3.9], [0.6, 20.6, -5.7], [2.9, 18.6, -5.4]], 1.35, 8);
        m.color("#97c2b0").at(3.1, 16.4, -4.7, () => m.loft([{ ring: [[-0.5, -2], [0.3, -2], [0.3, 2], [-0.5, 2]], y: 0 }, { ring: [[-1.5, -2], [-0.7, -2], [-0.7, 2], [-1.5, 2]], y: 7.2 }], { bottom: true }), -0.75);
      });
    }, Math.PI / 4);
  },
});

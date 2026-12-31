import { monument } from "../landmark";
import type { P2 } from "../model";

const TUFF = "#a08d74", SHADE = "#7f6f5a", BASALT = "#6f6a64";
/** Heights of the fifteen, from one end of the platform to the other. */
const HIGH = [5.6, 6.2, 5.9, 6.8, 6.1, 7.2, 6.4, 7.8, 6.6, 6.3, 7.4, 5.8, 6.9, 6, 8.6];

export default monument({
  lat: -27.12577, lon: -109.27689, size: 400,
  mask: [[[-75, -60], [75, -60], [75, 60], [-75, 60]]],
  build(m) {
    // Half as big again as in life, or they would be specks. They turn their back on the ocean. Local x is the way they look.
    m.at(0, 0, 0, () => {
      m.color(BASALT).box(-1, 0, 0, 8, 3.2, 98);
      m.color("#857f76").box(-1, 3.2, 0, 7.4, 0.5, 97);
      for (let i = 0; i < 48; i++) m.color(i % 3 ? "#78726b" : "#8b857b").box(3.2, 0, -47.5 + i * 2.02, 0.5, 2.4 + ((i * 7) % 5) * 0.16, 1.7);
      // The ramp of round stones in front.
      m.color("#8f887b").loft([{ ring: [[3, -49], [17, -46], [17, 46], [3, 49]], y: 0 }, { ring: [[3, -48], [4, -47], [4, 47], [3, 48]], y: 2.6 }]);
      for (let i = 0; i < 90; i++) m.color(i % 2 ? "#a39b8c" : "#7b756a").dome(5.5 + ((i * 37) % 100) * 0.1, Math.max(0, 2.2 - ((i * 37) % 100) * 0.019), -44 + ((i * 61) % 90), 0.65, 0.6, 6, 2);
      HIGH.forEach((h, i) => m.at(-0.6, 3.7, -43.4 + i * 6.2, () => {
        const k = h / 7;
        const cut = (y: number, back: number, front: number, wide: number, round = 0.7): { y: number; ring: P2[] } => ({ y: y * k, ring: ([[back, -wide * round], [back * 0.4, -wide], [front * 0.55, -wide], [front, -wide * round], [front, wide * round], [front * 0.55, wide], [back * 0.4, wide], [back, wide * round]] as P2[]).map(([x, z]) => [x * k, z * k]) });
        m.color(TUFF);
        // Body, then the long head that leans back.
        m.loft([cut(0, -0.9, 1, 1.35), cut(1.2, -0.95, 1.15, 1.45), cut(2.6, -0.85, 0.95, 1.5), cut(3.2, -0.6, 0.55, 0.85), cut(3.4, -0.65, 0.95, 0.8), cut(4.2, -0.7, 0.85, 0.92), cut(5.3, -0.75, 0.6, 0.95), cut(5.5, -0.75, 0.95, 1), cut(6, -0.75, 0.8, 0.95), cut(6.9, -0.6, 0.45, 0.8)]);
        m.beam([0.7 * k, 5.5 * k, 0], [1.25 * k, 4.3 * k, 0], 0.42 * k).box(1.05 * k, 4.15 * k, 0, 0.5 * k, 0.3 * k, 0.75 * k);
        m.color(SHADE);
        for (const z of [-0.5, 0.5]) m.box(0.66 * k, 4.95 * k, z * k, 0.2 * k, 0.45 * k, 0.55 * k).box(-0.05 * k, 3.9 * k, z * 1.95 * k, 0.4 * k, 1.8 * k, 0.16 * k);
        m.box(0.92 * k, 3.75 * k, 0, 0.12 * k, 0.12 * k, 0.8 * k);
        m.color(TUFF);
        for (const z of [-1.45, 1.45]) m.beam([0.1 * k, 2.6 * k, z * k], [0.8 * k, 0.5 * k, z * 0.7 * k], 0.42 * k);
        // Only one still wears its hat of red scoria.
        if (i === 13) m.color("#9c5a45").cylinder(-0.1, 6.9 * k, 0, 1.15, 1.5, 12, 1.05);
      }));
    }, (-125 * Math.PI) / 180, 1.5);
  },
});

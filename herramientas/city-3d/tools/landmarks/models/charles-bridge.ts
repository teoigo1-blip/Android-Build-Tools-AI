import { strip } from "../bridges";
import { monument } from "../landmark";
import type { P2 } from "../model";

const SAND = "#cbb894", DARK = "#a8977a", SLATE = "#5d6670";
/** Gothic gate tower with its steep roof and four corner turrets. */
export default monument({
  lat: 50.08651, lon: 14.41137, size: 600, long: true,
  mask: [strip(470, 13, 11.6), strip(516, 9, 11.6)],
  build(m) {
    m.at(0, 0, 0, () => {
      const half = 258, arches = 16, bay = (half * 2) / arches, deck = 9;
      // Sixteen arches. The deck climbs a little towards the middle, as the real one does.
      m.color(SAND).at(0, -3, 0, () => m.arcade(half * 2, deck + 3, 9.6, Array.from({ length: arches }, (_, i) => ({ x: -half + bay * (i + 0.5), w: bay - 8.4, h: 10.4 }))));
      m.color("#b5aa98").flat([[-half, -4.4], [half, -4.4], [half, 4.4], [-half, 4.4]], deck + 0.06);
      m.color(SAND);
      for (const z of [-4.9, 4.9]) m.box(0, deck, z, half * 2, 1.2, 0.7);
      for (let i = 1; i < arches; i++) {
        const x = -half + bay * i;
        for (const side of [-1, 1]) {
          // Pointed cutwaters, and on each a group of saints.
          const cut: P2[] = [[x - 4.2, side * 4.8], [x + 4.2, side * 4.8], [x, side * 11]];
          m.color(DARK).loft([{ ring: cut, y: -3 }, { ring: cut, y: 5 }], { top: false });
          m.loft([{ ring: cut, y: 5 }, { ring: cut.map(([a, b], k): P2 => (k === 2 ? [x, side * 5.2] : [a, b])), y: 8.4 }], { top: true });
          m.color(SAND).box(x, deck, side * 5.4, 3, 2.8, 2.2);
          m.color("#6f675a");
          const tall = 2.6 + ((i * 7 + (side > 0 ? 3 : 0)) % 5) * 0.35;
          m.lathe(x, deck + 2.8, side * 5.4, [[0.75, 0], [0.5, tall * 0.6], [0.55, tall * 0.75], [0.22, tall * 0.84], [0.32, tall * 0.94], [0, tall]], 7);
          if (i % 2) for (const k of [-1, 1]) m.lathe(x + k * 1, deck + 2.8, side * 5.3, [[0.5, 0], [0.36, tall * 0.45], [0.2, tall * 0.62], [0.26, tall * 0.7], [0, tall * 0.76]], 6);
        }
      }
      for (let x = -half + 12; x < half; x += 21) for (const z of [-4.1, 4.1]) m.color("#3d3f42").beam([x, deck, z], [x, deck + 4.4, z], 0.3).color("#f0d9a0").box(x, deck + 4.4, z, 0.7, 0.9, 0.7);

      const tower = (x: number, z: number, w: number, body: number, roof: number) => m.at(x, 0, z, () => {
        m.color(SAND).at(0, 0, 0, () => {
          m.arcade(w, body, w * 0.92, [{ x: 0, w: Math.min(5.2, w * 0.5), h: deck + 7.5 }]);
          m.flat([[-w / 2, -w * 0.46], [w / 2, -w * 0.46], [w / 2, w * 0.46], [-w / 2, w * 0.46]], body);
        }, Math.PI / 2);
        m.color(DARK);
        for (const y of [deck + 9, body * 0.72, body - 1.4]) m.box(0, y, 0, w + 0.9, 0.8, w + 0.9);
        m.color("glass");
        for (const y of [deck + 11, body * 0.78]) m.around(4, () => { for (const k of [-1, 1]) m.box(w / 2, y, k * w * 0.2, 0.3, 3.6, 1.2); });
        // Battlements, a steep roof cut at the top, and spirelets on the corners.
        m.color(SAND).around(4, () => { for (let k = -2; k <= 2; k++) m.box(w / 2 + 0.2, body, k * w * 0.2, 0.7, 1.7, w * 0.11); });
        m.color(SLATE).loft([{ ring: [[-w * 0.44, -w * 0.44], [w * 0.44, -w * 0.44], [w * 0.44, w * 0.44], [-w * 0.44, w * 0.44]], y: body + 0.3 }, { ring: [[-0.5, -w * 0.2], [0.5, -w * 0.2], [0.5, w * 0.2], [-0.5, w * 0.2]], y: body + roof }]);
        for (const a of [-1, 1]) for (const b of [-1, 1]) {
          m.color(SAND).cylinder(a * w * 0.46, body - 3, b * w * 0.46, 1.15, 5.4, 8).color(SLATE).lathe(a * w * 0.46, body + 2.4, b * w * 0.46, [[1.4, 0], [0, 7]], 8);
        }
        m.color("#d9b04c");
        for (const k of [-1, 1]) m.lathe(0, body + roof, k * w * 0.2, [[0.14, 0], [0.4, 1.6], [0.1, 2], [0, 3.4]], 6);
      });
      tower(half + 5, 0, 11, 33, 17);
      tower(-half - 6, 5.4, 9.6, 28, 17);
      tower(-half - 6, -8, 8, 17, 9);
    }, (11.6 * Math.PI) / 180);
  },
});

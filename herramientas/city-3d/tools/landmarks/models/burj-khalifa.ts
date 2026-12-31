import { monument } from "../landmark";
import type { Model, P2 } from "../model";

const GLASS = "#aebbc6+", NOSE = "#c3cdd5+", STEEL = "#d3d8dc", BAND = "#7f8b96", STONE = "#d8d2c6";

/** The bays of a wing end one by one, in a spiral that turns round the tower: 9 steps on each wing. */
const STEPS = 9, step = (wing: number, k: number) => 92 + (k * 3 + wing) * 19.1;
/** Finger of a wing along x, from the core to `tip`, with a round end. */
const finger = (tip: number, r: number, off: number): P2[] => [[0, off - r], ...Array.from({ length: 7 }, (_, i): P2 => { const a = -Math.PI / 2 + (i / 6) * Math.PI; return [tip - r + Math.cos(a) * r, off + Math.sin(a) * r]; }), [0, off + r]];

function wing(m: Model, w: number) {
  for (let k = 0; k < STEPS; k++) {
    const tip = 62.5 - k * 5.4, half = 7.6 + k * 0.72, top = step(w, k);
    // A long finger between two short ones: that is why the ends look like bundles of tubes.
    const fingers: [P2[], number][] = [[finger(tip, 4.6, 0), top], ...[-1, 1].map((s): [P2[], number] => [finger(tip - 7, 3.9, s * (half - 3.9)), top - 7])];
    // Fins of steel down the long sides.
    for (const s of [-1, 1]) m.box(tip - 11.5, 14, s * (half + 0.1), 0.9, top - 21, 0.7);
    fingers.forEach(([ring, high], i) => {
      m.color(i ? GLASS : NOSE).prism(ring, k ? step(w, k - 1) - 9 : 0, high);
      m.color(STEEL).loft([{ ring, y: high }, { ring, y: high + 1.6 }]);
      // Floors for the machines, in darker bands.
      m.color(BAND);
      const wide = ring.map(([x, z]): P2 => [x + 0.25, z * 1.012 + Math.sign(z) * 0.12]);
      for (const y of [74, 156, 238, 316, 402, 506]) if (y + 5 < high && (k === 0 || y > step(w, k - 1) - 9)) m.loft([{ ring: wide, y }, { ring: wide, y: y + 5 }]);
    });
  }
}

export default monument({
  lat: 25.19723, lon: 55.27415, size: 1000,
  mask: [[[-22, 72], [-8, 98], [7, 74], [15, 34], [30, 24], [36, 8], [70, -13], [87, -36], [57, -41], [16, -36], [0, -41], [-16, -36], [-48, -53], [-78, -56], [-66, -28], [-41, 4], [-36, 22], [-22, 32]]],
  build(m) {
    // Its three wings, 120 degrees apart, stand on low halls that reach further out.
    const turn = (95.6 * Math.PI) / 180;
    m.around(3, (w) => {
      m.color(STONE).prism([[0, -14], [70, -12.5], [94, 0], [70, 12.5], [0, 14]], 0, 6);
      m.color("#c9d3da+").prism([[0, -12.5], [66, -11], [72, 0], [66, 11], [0, 12.5]], 6, 14);
      wing(m, w);
      // Round entrance pavilion between two wings.
      m.at(0, 0, 0, () => {
        const arc = Array.from({ length: 11 }, (_, i): P2 => { const a = -0.62 + (i / 10) * 1.24; return [Math.cos(a) * 36.3, Math.sin(a) * 36.3]; });
        m.color("#bccad4+").prism([[12, -9], ...arc, [12, 9]], 0, 15);
        m.color(STEEL).prism([[12, -9], ...arc.map(([x, z]): P2 => [x * 1.03, z * 1.03]), [12, 9]], 15, 16);
      }, Math.PI / 3);
    }, turn);
    // The core rises out of the last bays and ends in a spire in steps.
    m.color(GLASS).lathe(0, 0, 0, [[12, 420], [12, 606]], 12, turn);
    m.color(STEEL).lathe(0, 0, 0, [[12, 606], [12, 608], [9.6, 608]], 12, turn);
    m.color("#b7c2cb+").lathe(0, 0, 0, [[9.6, 608], [9.6, 640]], 12, turn);
    m.around(3, (i) => m.color(GLASS).at(7.2, 0, 0, () => m.cylinder(0, 600, 0, 3.6, 22 + i * 9, 10)), turn + Math.PI / 3);
    m.color(STEEL).lathe(0, 0, 0, [[9.6, 640], [7.2, 641], [7.2, 672], [5.6, 673], [5.6, 700], [4.4, 701], [4.4, 726], [3.2, 727], [3.2, 752], [2.2, 753], [2, 778], [1.3, 779], [1.1, 806], [0.6, 807], [0.4, 828]], 12, turn);
    for (const [y, r] of [[655, 7.5], [686, 5.9], [713, 4.7], [739, 3.5]]) m.color(BAND).lathe(0, y, 0, [[r, 0], [r, 3]], 12, turn);
  },
});

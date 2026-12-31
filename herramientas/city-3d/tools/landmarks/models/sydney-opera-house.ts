import { monument } from "../landmark";
import type { Model, P2, P3 } from "../model";

const TILE = "#f6f1e6", RIB = "#ddd3c2", GRANITE = "#cdb09b";

/**
 * A pair of shells. All the ribs of a side spring from one foot and end at the ridge, which climbs from
 * `back` to `tip`. Along x: the mouth looks to positive x.
 */
function shell(m: Model, back: P2, tip: P2, foot: number, wide: number, base: number) {
  const rows = 12, along = 10;
  const ridge = (u: number): P3 => {
    const s = u ** 1.05;
    return [back[0] + (tip[0] - back[0]) * s, back[1] + (tip[1] - back[1]) * Math.sin((u * 0.93 * Math.PI) / 2) / Math.sin((0.93 * Math.PI) / 2), 0];
  };
  const point = (u: number, v: number, side: number, thin = 0): P3 => {
    const r = ridge(u), h = r[1] - base;
    // Quadratic curve from the foot to the ridge, bulging outwards as a piece of a ball.
    const c: P3 = [foot + (r[0] - foot) * 0.42, base + h * 0.72, wide * 1.02], f: P3 = [foot, base, wide];
    const mix = (k: 0 | 1 | 2) => f[k] * (1 - v) ** 2 + c[k] * 2 * v * (1 - v) + r[k] * v * v;
    return [mix(0) - thin * 0.4, mix(1) - thin * v, (mix(2) - thin * (1 - v)) * side];
  };
  for (const side of [1, -1]) {
    for (let i = 0; i < along; i++) for (let k = 0; k < rows; k++) {
      const at = (a: number, b: number, thin = 0) => point(a / along, b / rows, side, thin);
      const four = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)], under = [at(i, k, 0.8), at(i + 1, k, 0.8), at(i + 1, k + 1, 0.8), at(i, k + 1, 0.8)];
      const skin = (p: P3[], out: boolean) => (out === side > 0 ? m.quad(p[0], p[1], p[2], p[3]) : m.quad(p[3], p[2], p[1], p[0]));
      m.color(TILE);
      skin(four, true);
      m.color(RIB);
      skin(under, false);
      if (i === along - 1) { m.color("#ebe3d4"); const lip = [at(along, k), at(along, k, 0.8), at(along, k + 1, 0.8), at(along, k + 1)]; skin(lip, true); }
    }
    // Glass fills the mouth, a few metres behind the rim.
    m.color("glass");
    for (let k = 0; k < rows; k++) {
      const a = point(0.9, k / rows, side, 0.9), b = point(0.9, (k + 1) / rows, side, 0.9);
      const low: P3 = [a[0], a[1], 0], high: P3 = [b[0], b[1], 0];
      m.quad(low, high, b, a).quad(a, b, high, low);
    }
  }
}

export default monument({
  lat: -33.85706, lon: 151.21507, size: 400,
  mask: [[[-62, 96], [-70, 40], [-58, -78], [-30, -98], [30, -98], [60, -70], [66, 30], [62, 96]]],
  build(m) {
    // Local x is the axis of the halls, towards the harbour, some 10° east of north.
    m.at(0, 0, 0, () => {
      const deck: P2[] = [[-92, -54], [-60, -60], [30, -58], [66, -50], [92, -28], [96, 0], [90, 28], [64, 50], [20, 58], [-60, 60], [-92, 54]];
      m.color("#b8a08e").loft([{ ring: deck, y: -3 }, { ring: deck, y: 5 }]);
      const hall: P2[] = [[-62, -50], [40, -48], [74, -36], [82, -14], [82, 14], [72, 38], [40, 48], [-62, 50]];
      m.color(GRANITE).loft([{ ring: hall, y: 5 }, { ring: hall, y: 12 }]);
      // A dark band of windows under the edge of the podium.
      m.color("glass").loft([{ ring: hall.map(([x, z]): P2 => [x * 1.004, z * 1.006]), y: 8 }, { ring: hall.map(([x, z]): P2 => [x * 1.004, z * 1.006]), y: 9.4 }], { top: false });
      // The great staircase on the land side.
      m.color("#d9c0ac");
      for (let i = 0; i < 14; i++) m.box(-62.9 - i * 1.9, 5, 0, 1.9, 7 - i * 0.5, 86);

      const halls: [z: number, turn: number, size: number][] = [[-22, 0.06, 1], [24, -0.06, 0.84]];
      for (const [z, turn, k] of halls) {
        m.at(-2, 12, z, () => {
          m.color(GRANITE).loft([{ ring: [[-52, -15], [58, -13], [66, 0], [58, 13], [-52, 15]], y: 0 }, { ring: [[-50, -14], [56, -12], [64, 0], [56, 12], [-50, 14]], y: 4 }]);
          shell(m, [-22, 9], [22, 55], -4, 21, 1);
          shell(m, [6, 8], [50, 41], 24, 17, 1);
          shell(m, [34, 5], [74, 26], 49, 12, 1);
          m.at(0, 0, 0, () => shell(m, [6, 8], [50, 35], 24, 17, 1), Math.PI);
          // Small shells close the gaps between the big ones.
          m.color(TILE);
          for (const side of [1, -1]) m.at(-14, 0, 0, () => {
            const a: P3 = [-10, 1, 19 * side], b: P3 = [10, 1, 20 * side], c: P3 = [0, 24, 8 * side];
            if (side > 0) m.tri(a, b, c); else m.tri(b, a, c);
          });
        }, turn, k);
      }
      m.at(-66, 5, -40, () => {
        shell(m, [-13, 2], [11, 19], -1, 9, 0);
        m.at(0, 0, 0, () => shell(m, [-7, 2], [15, 14], 5, 8, 0), Math.PI);
      });
    }, (-80 * Math.PI) / 180);
  },
});

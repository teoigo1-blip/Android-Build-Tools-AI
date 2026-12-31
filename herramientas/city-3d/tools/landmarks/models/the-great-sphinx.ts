import { ball, block, carve, join, limb, sculpt, stack, type Shape } from "../asia";
import { monument } from "../landmark";
import type { P3 } from "../model";

const STRATA = ["#cdb388", "#c0a578", "#d6be95", "#c7ac80"];
/** The soft layers of the rock have worn away more than the hard ones. */
const worn = (f: Shape, deep: number): Shape => (x, y, z) => f(x, y, z) + (Math.sin(y * 2.6 + Math.sin(x * 0.21) * 0.7) * 0.5 + 0.5) * deep * (y > 3.4 ? 1 : 0.2);

export default monument({
  lat: 29.97528, lon: 31.13759, size: 600,
  mask: [[[-40, -12], [40, -12], [40, 12], [-40, 12]]],
  build(m) {
    // It looks east. Body, haunches and chest of living rock.
    const both = (make: (s: number) => Shape[]) => [-1, 1].flatMap(make);
    const body = join(2.4,
      worn(join(3, block(-11, 5, 0, 22, 6.4, 5.6, 3), stack([[0, 8, 11, 8.4], [4, 8.4, 9.6, 7.8], [8, 9, 7, 5.8], [10.4, 9.2, 4.7, 4.1], [13.5, 9.6, 3.6, 3.2]], 2.6)), 0.75),
      ...both((s) => [worn(ball(-24, 3.6, s * 5, 10.4, 7, 4.6), 0.4)]),
    );
    const paws = join(0.9, ...both((s) => [
      block(17.4, 2, s * 7, 18.6, 2.5, 2.35, 1.1), ball(33.4, 2, s * 7, 3.4, 2.9, 2.7),
      block(-17, 0.8, s * 7.4, 11, 2.2, 2.6, 0.9), ball(-7, 0.9, s * 8.2, 2.4, 1.9, 2),
    ]));
    const layer = ([, y]: P3) => STRATA[Math.floor(y / 1.15) % 4];
    sculpt(m, join(0.8, body, paws), [-38, 0, -12], [38, 13, 12], 1.12, (p) => (p[1] < 4.7 && (p[0] > 15 || Math.abs(p[2]) > 7) ? "#d3bc92" : layer(p)));

    // The head, small for the body, with its striped headcloth.
    const cloth = stack([[11, 8, 3.2, 3.2], [11.9, 7.7, 4.2, 4.8], [13, 7.6, 4.5, 5.2], [15.4, 8.1, 4.2, 4.8], [17.6, 8.8, 3.9, 4.1], [19.3, 9.4, 3.5, 3.4], [20, 9.7, 2.7, 2.6], [20.2, 9.7, 2, 2]], 3);
    // The cloth falls behind the cheeks and leaves room under the ears.
    const open = both((s) => [block(13.4, 13.4, s * 3.7, 2.6, 2.2, 0.8, 0.3)]);
    const face = join(0.7,
      stack([[11.3, 12.2, 2, 1.6], [12.2, 12.3, 2.7, 2.3], [14, 12.2, 2.9, 2.9], [16, 12, 2.9, 3], [17.8, 11.8, 2.8, 2.8], [18.8, 11.4, 2.4, 2.3]], 2.6),
      limb([14.9, 13.65, -0.9], [14.9, 13.65, 0.9], 0.36), limb([14.85, 12.95, -0.7], [14.85, 12.95, 0.7], 0.38), limb([14.3, 17.15, -2], [14.9, 17.05, -0.5], 0.35), limb([14.3, 17.15, 2], [14.9, 17.05, 0.5], 0.35),
      limb([14.8, 16.7, 0], [15.15, 14.75, 0], 0.35, 0.62), ball(13.9, 14.6, 1.7, 0.9, 1, 0.9), ball(13.9, 14.6, -1.7, 0.9, 1, 0.9),
    );
    const eyes = both((s) => [ball(14.95, 16.2, s * 1.35, 0.75, 0.42, 0.8)]);
    const ears = both((s) => [block(12.3, 15.7, s * 3.35, 0.65, 1.05, 0.5, 0.3)]);
    const head = join(0.25, join(0.4, carve(cloth, ...open), carve(face, ...eyes, limb([15.4, 13.3, -1], [15.4, 13.3, 1], 0.24)), limb([14, 18.2, 0], [12.9, 19.2, 0], 0.45)), ...ears);
    sculpt(m, join(0.5, head, (x, y, z) => Math.max(body(x, y, z), y - 12)), [3, 10.6, -5.8], [17, 20.8, 5.8], 0.38, ([x, y, z]) => {
      if (eyes.some((f) => f(x, y, z) < 0.2) && x > 14.2) return "#a58a60";
      if (x > 14.5 && Math.abs(y - 13.3) < 0.22 && Math.abs(z) < 1.2) return "#a88d63";
      if (x > 11.9 && Math.abs(z) < 3.3) return "#d2b88c";
      return Math.floor(y / 0.88) % 2 ? "#c9ad7f" : "#bfa273";
    });
    // Stele of the dream, between the paws, and the pavement in front.
    m.color("#b39a80").box(20.4, 0, 0, 0.9, 3.6, 2.2);
    m.color("#dccba8").box(27, 0, 0, 20, 0.35, 8.8);
  },
});

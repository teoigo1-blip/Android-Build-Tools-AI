import { project } from "../../../src/lib/city-maker/area";
import { monument } from "../landmark";
import type { P2, P3 } from "../model";

const AT = { lat: 40.94765, lon: -4.11763 };
const GRANITE = ["#c9bda8", "#c1b49e", "#d1c6b2"], DARK = "#a99d89";
/** Middle line of the arches, from the old town to the south-east, with their height: the ground rises at both ends. */
const LINE = ([[40.94885, -4.1186, 11], [40.94856, -4.11833, 15], [40.9481, -4.11798, 25], [40.94776, -4.11771, 28.5], [40.94737, -4.1174, 27], [40.94674, -4.11689, 19], [40.94645, -4.11664, 15], [40.94641, -4.1163, 14], [40.94632, -4.11467, 9]] as const).map(([lat, lon, h]) => ({ p: project(AT, { lat, lon }) as P2, h }));

export default monument({
  ...AT, size: 250, face: 60, long: true,
  mask: LINE.slice(1).map(({ p: b }, i): P2[] => {
    const a = LINE[i].p, l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (-(b[1] - a[1]) / l) * 2.6, v = ((b[0] - a[0]) / l) * 2.6;
    return [[a[0] + u, a[1] + v], [b[0] + u, b[1] + v], [b[0] - u, b[1] - v], [a[0] - u, a[1] - v]];
  }),
  build(m) {
    const TOP = 28.5, STEP = 6.1;
    LINE.slice(1).forEach(({ p: b, h: hb }, i) => {
      const { p: a, h: ha } = LINE[i], long = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(long / STEP)), w = long / n;
      m.at(a[0], 0, a[1], () => {
        for (let k = 0; k < n; k++) {
          const h = ha + (hb - ha) * ((k + 0.5) / n), x = (k + 0.5) * w, tint = GRANITE[(k * 5 + i) % 3];
          // The channel stays level: where the ground is higher in life, the piers are shorter here.
          const top = Math.min(TOP, h), two = top > 13, mid = top - 9.4;
          if (two) {
            // Lower tier: tall piers that step in as they go up.
            m.at(x, 0, 0, () => m.color(tint).arcade(w, mid, 2.7, [{ x: 0, w: w - 2.1, h: mid - 1.1 }]));
            m.color(GRANITE[(k + 1) % 3]);
            for (const [y, e] of [[0, 0.7], [mid * 0.33, 0.4], [mid * 0.62, 0.2]] as const) m.box(k * w, y, 0, 2.1 + e, mid * 0.31, 3 + e);
            for (const y of [mid * 0.31, mid * 0.6, mid - 2.6]) m.color(DARK).box(k * w, y, 0, 2.7, 0.4, 3.6);
          }
          const y = two ? mid : 0, rest = top - y;
          m.at(x, y, 0, () => m.color(tint).arcade(w, rest, 2.3, [{ x: 0, w: w - 1.5, h: rest - 2.4 }]));
          m.color(DARK).box(k * w, y + rest - 4.6, 0, 1.9, 0.35, 2.8);
          m.color(GRANITE[2]).box(x, top - 1.5, 0, w + 0.02, 0.35, 2.8).box(x, top - 0.3, 0, w + 0.02, 0.5, 2.7);
        }
      }, Math.atan2(b[1] - a[1], b[0] - a[0]));
    });
    // The niche of the Virgin over the highest arches.
    const { p } = LINE[3], q: P3 = [p[0], 0, p[1]];
    m.at(...q, () => m.color("#ded4c2").box(0, 19.5, 1.5, 1.4, 2.6, 0.4), Math.atan2(LINE[4].p[1] - p[1], LINE[4].p[0] - p[0]));
  },
});

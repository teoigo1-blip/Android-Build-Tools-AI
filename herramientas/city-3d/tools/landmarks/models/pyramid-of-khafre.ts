import { courses, dice, skin } from "../asia";
import { monument } from "../landmark";
import type { P2, P3 } from "../model";

const BASE = 215.25, HIGH = 139, TOP = 136.4;

export default monument({
  lat: 29.97599, lon: 31.13074, size: 600,
  mask: [[[-112, -112], [112, -112], [112, 112], [-112, 112]]],
  build(m) {
    m.color("#d9ccb0").box(0, 0, 0, 236, 0.5, 236);
    // The lowest course was of red granite.
    m.color("#b08a74").box(0, 0.5, 0, BASE + 1.4, 1.6, BASE + 1.4);
    courses(m, 0, 0, [BASE, BASE], HIGH, { from: 0.5, top: 105, n: 47, parts: 5, rough: 0.6, seed: 5, colors: ["#cdb58b", "#c6ae84", "#d2bc94"] });
    // The smooth casing is left on the top, with a ragged edge that hangs over the courses.
    const next = dice(91), at = (y: number, out: number) => (BASE / 2) * (1 - y / HIGH) + out;
    const row = (y: () => number, out: number): P3[] => {
      const sides: ((t: number, r: number) => P2)[] = [(t, r) => [r, t * r], (t, r) => [-t * r, r], (t, r) => [-r, -t * r], (t, r) => [t * r, -r]];
      return sides.flatMap((side) => Array.from({ length: 10 }, (_, i): P3 => { const h = y(), [x, z] = side(-1 + i / 5, at(h, out)); return [x, h, z]; }));
    };
    const edge = row(() => 101 + next() * 2.6, 2.6);
    m.color("#b39c74");
    skin(m, [edge.map(([x, y, z]): P3 => [x * 0.93, y + 0.4, z * 0.93]), edge]);
    m.color("#e2d5b8");
    skin(m, [edge, row(() => 116, 2)]);
    m.color("#e8dcc2");
    skin(m, [row(() => 116, 2), row(() => TOP, 0.4)]);
    m.flat(row(() => TOP, 0.4).map(([x, , z]): P2 => [x, z]), TOP);
  },
});

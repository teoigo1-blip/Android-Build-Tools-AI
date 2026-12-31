import { monument } from "../landmark";
import { rect, type P3 } from "../model";
import { bumps, terrain, wood } from "../terrain";

const BRICK = "#c3b59b", PALE = "#d3c7af", DARK = "#a79a82";
const REACH = 299;
const ridge = (x: number) => 58 * Math.sin(x / 62) + 22 * Math.sin(x / 27 + 1);
/** Height of the crest: the wall goes over every top instead of round it. */
const crest = (x: number) => 74 + 24 * Math.sin(x / 47 + 0.6) + 13 * Math.sin(x / 21);
const height = (x: number, z: number) => {
  const off = Math.abs(z - ridge(x)), y = crest(x) * Math.exp(-((Math.max(0, off - 7) / 78) ** 1.35)) + bumps(x, z, 34) * Math.min(7, off * 0.12) + bumps(x, z, 80, 4) * Math.min(14, off * 0.14);
  return Math.max(3, y + 6 + bumps(x, z, 110, 9) * 6);
};

export default monument({
  lat: 40.43139, lon: 116.56444, size: 600,
  mask: [rect(REACH * 2, REACH * 2)],
  build(m) {
    terrain(m, REACH, 11, height, (x, y, z, steep) => (steep > 0.5 && y > 25 ? "#9c9484" : bumps(x, z, 28, 3) > 0 ? "#7f9f5f" : "#8aa866"));
    wood(m, 12.5, REACH, height, (x, z) => Math.abs(z - ridge(x)) > 9 && bumps(x, z, 24, 7) > -0.45, 4.6);

    const from = -298, to = 298, step = 596 / 86;
    const mid = (x: number): P3 => [x, height(x, ridge(x)), ridge(x)];
    const across = (x: number) => { const s = (ridge(x + 1) - ridge(x - 1)) / 2, l = Math.hypot(1, s); return [-s / l, 1 / l]; };
    const edge = (x: number, off: number, up: number): P3 => { const [a, , b] = mid(x), [u, v] = across(x); return [a + u * off, mid(x)[1] + up, b + v * off]; };
    for (let x = from; x < to - 1; x += step) {
      const n = x + step;
      m.color(BRICK).quad(edge(x, 3, -6), edge(n, 3, -6), edge(n, 2.7, 6.4), edge(x, 2.7, 6.4));
      m.quad(edge(x, -2.7, 6.4), edge(n, -2.7, 6.4), edge(n, -3, -6), edge(x, -3, -6));
      m.color(PALE).quad(edge(x, 2.7, 6.4), edge(n, 2.7, 6.4), edge(n, -2.7, 6.4), edge(x, -2.7, 6.4));
      for (const s of [-1, 1]) {
        m.color(BRICK).beam(edge(x, s * 2.6, 6.9), edge(n, s * 2.6, 6.9), 0.6, 1.1);
        // Battlements.
        for (let k = 0; k < 2; k++) { const [a, b, c] = edge(x + (k + 0.5) * (step / 2), s * 2.6, 7.4); m.color(PALE).box(a, b, c, 1.4, 1.1, 0.8); }
      }
    }
    // Watchtowers, one on each top and some between.
    for (const x of [-281, -238, -172, -122, -58, -4, 52, 108, 170, 232, 280]) {
      const [a, y, c] = mid(x), [u, v] = across(x);
      m.at(a, y, c, () => {
        m.color(BRICK).loft([{ ring: rect(10.6, 11), y: -8 }, { ring: rect(9.6, 10), y: 13 }]);
        m.color(PALE).box(0, 6.8, 0, 10.6, 0.6, 11).box(0, 13, 0, 10.8, 0.7, 11.2);
        m.color("#4b453b").around(4, () => { for (const z of [-2.8, 0, 2.8]) m.box(5, 8.6, z, 0.5, 2.6, 1.3); });
        m.color(BRICK).around(4, () => { for (const z of [-4.4, -2.2, 0, 2.2, 4.4]) m.box(4.9, 13.7, z, 0.7, 1.5, 1.2); });
        if (x % 4 === 0) m.color(DARK).box(0, 13.7, 0, 5.6, 2.8, 4.6).color("#77736c").gable(0, 16.5, 0, 7, 6.2, 2);
      }, Math.atan2(-u, v));
    }
  },
});

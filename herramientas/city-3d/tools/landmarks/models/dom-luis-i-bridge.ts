import { strip, truss } from "../bridges";
import { monument } from "../landmark";

const IRON = "#8d979e", DARK = "#747e85", STONE = "#c9b896";
const HALF = 86, TOP = 60, LOW = 12;
/** The arch gets thinner towards the middle. */
const under = (x: number) => 45 - 43 * (x / HALF) ** 2, over = (x: number) => 52.5 - 34 * (Math.abs(x) / HALF) ** 2.1;

export default monument({
  lat: 41.13989, lon: -8.60942, size: 400, long: true,
  mask: [strip(196, 14, 76.8)],
  build(m) {
    m.at(0, 0, 0, () => {
      const n = 22, at = (i: number) => -HALF + (2 * HALF * i) / n;
      for (const z of [-4.4, 4.4]) for (let i = 0; i < n; i++) {
        const a = at(i), b = at(i + 1);
        // Both sides lean out towards the banks.
        const lean = (x: number) => z * (1 + (Math.abs(x) / HALF) * 0.75);
        m.color(IRON).beam([a, under(a), lean(a)], [b, under(b), lean(b)], 1.1).beam([a, over(a), lean(a)], [b, over(b), lean(b)], 1.1);
        m.color(DARK).beam([a, under(a), lean(a)], [a, over(a), lean(a)], 0.6);
        m.beam([a, i % 2 ? over(a) : under(a), lean(a)], [b, i % 2 ? under(b) : over(b), lean(b)], 0.55);
        if (z > 0) { m.beam([a, over(a), -lean(a)], [a, over(a), lean(a)], 0.5); m.beam([a, under(a), -lean(a)], [a, under(a), lean(a)], 0.5); }
        // Bars that hold the lower road.
        if (i % 3 === 0 && Math.abs(a) < 72) m.color(IRON).beam([a, LOW, z], [a, under(a), lean(a)], 0.45);
      }
      m.color(IRON).box(0, LOW - 1, 0, 172, 1, 8).color("#6f757a").box(0, LOW, 0, 172, 0.2, 6);
      m.color(IRON).box(0, TOP - 0.8, 0, 392, 0.8, 9).color("#6f757a").box(0, TOP, 0, 392, 0.2, 7);
      for (const z of [-4.2, 4.2]) {
        m.color(IRON);
        truss(m, -196, 196, TOP - 0.8, z, 4.6, 56, 0.6);
        truss(m, -HALF, HALF, LOW - 1, z, 1.8, 30, 0.35);
        m.box(0, TOP + 0.9, z * 1.05, 392, 0.25, 0.25).box(0, LOW + 1, z * 0.94, 172, 0.2, 0.2);
      }
      // Iron towers on the arch and granite ones at the banks.
      for (const x of [-140, -92, -56, 56, 92, 140]) {
        const foot = Math.abs(x) < HALF ? over(x) : Math.abs(x) > 100 ? 26 : 16;
        for (const a of [-1, 1]) for (const b of [-1, 1]) m.color(DARK).beam([x + a * 2.6, foot, b * 4.8], [x + a * 1.3, TOP - 5.4, b * 3.6], 0.8);
        for (let y = foot; y < TOP - 12; y += 7) m.beam([x - 2.4, y, 4.6], [x + 1.8, y + 7, 4], 0.45).beam([x - 2.4, y, -4.6], [x + 1.8, y + 7, -4], 0.45);
        if (Math.abs(x) > HALF) m.color(STONE).box(x, 0, 0, 9, foot, 14);
      }
      for (const side of [-1, 1]) {
        m.color(STONE).box(side * 94, -3, 0, 14, 11, 18);
        for (const z of [-6.5, 6.5]) m.box(side * 88, LOW - 4, z, 4, 11, 3).box(side * 88, LOW + 7, z, 5, 0.8, 4);
      }
    }, (76.8 * Math.PI) / 180);
  },
});

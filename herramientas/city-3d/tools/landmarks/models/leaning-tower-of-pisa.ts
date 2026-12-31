import { band, bay, range, sector, type Line } from "../europe";
import { monument } from "../landmark";
import type { P2, P3 } from "../model";

const MARBLE = "#ebe5d8", PALE = "#f5f0e6", WALL = "#dbd3c3", SHADE = "#c3baa9", GREY = "#a9b0b2", DARK = "#5f574d", FULL = Math.PI * 2;
/** It leans almost four degrees to the south. */
const LEAN = (3.97 * Math.PI) / 180;

export default monument({
  lat: 43.723011, lon: 10.3966346, size: 400,
  mask: [Array.from({ length: 12 }, (_, i): P2 => [Math.cos((i / 12) * FULL) * 10.5, Math.sin((i / 12) * FULL) * 10.5])],
  build(m) {
    // Sunken walk around its foot.
    m.color(PALE).loft([12.2, 12.2, 11.6, 11.6].map((r, k) => ({ y: [0, 0.9, 0.9, 0.1][k], ring: Array.from({ length: 32 }, (_, i): P2 => [Math.cos((i / 32) * FULL) * r, Math.sin((i / 32) * FULL) * r]) })), { top: false });
    m.color(SHADE).flat(Array.from({ length: 32 }, (_, i): P2 => [Math.cos((i / 32) * FULL) * 11.6, Math.sin((i / 32) * FULL) * 11.6]), 0.1);

    const from = m.triangles.length;
    /** Goes round with `s` in turns of `n` bays, to the right as seen from outside. */
    const around = (r: number, n: number): Line => (s, d) => { const a = (-s / n) * FULL; return [Math.cos(a) * (r - d), Math.sin(a) * (r - d)]; };
    const rim = (y: number, r: number, h: number, inner: number) => {
      sector(m.color(PALE), [[inner, y], [r - 0.25, y], [r, y + h * 0.5], [r, y + h], [inner, y + h]], 30, 0, FULL);
    };

    // Ground floor: fifteen blind arches on half columns, with lozenges of coloured marble.
    const base = around(7.75, 15);
    m.color(MARBLE).lathe(0, -1, 0, [[8.2, 0], [8.2, 1.4], [7.95, 1.6]], 30);
    for (let i = 0; i < 15; i++) {
      bay(m, base, i, i + 1, 0.6, 10.6, { w: 0.76, rise: 1.25, top: 9.4, depth: 0.55, steps: 6, fill: WALL }, MARBLE, PALE);
      const at = (s: number, y: number): P3 => { const [x, z] = base(s, 0.5); return [x, y, z]; };
      m.color(GREY).quad(at(i + 0.36, 7.5), at(i + 0.5, 6.7), at(i + 0.64, 7.5), at(i + 0.5, 8.3));
      const [x, z] = base(i, -0.1);
      m.at(x, 0, z, () => { sector(m.color(PALE), [[0.42, 0.5], [0.38, 7.4], [0.62, 8.1], [0, 8.4]], 6, 0, FULL); });
    }
    // The door looks to the west.
    m.at(-7.75, 0, 0, () => { m.color(PALE).box(0, 0.4, 0, 0.7, 4.6, 2.8); m.color(DARK).box(-0.2, 0.4, 0, 0.5, 3.6, 1.6); });
    rim(10.6, 8.15, 0.9, 6);

    // Six galleries of thirty columns in front of the cylinder.
    const H = 5.86, line = around(7.65, 30);
    m.color(WALL);
    sector(m, [[6.1, 11], [6.1, 47.4]], 30, 0, FULL);
    for (let k = 0; k < 6; k++) {
      const y = 11.5 + k * H;
      for (let i = 0; i < 30; i++) {
        const [x, z] = line(i, 0.25);
        m.at(x, 0, z, () => { sector(m.color(PALE), [[0.27, y], [0.23, y + 3.1], [0.38, y + 3.6], [0, y + 3.6]], 5, i, FULL); });
        // Arch between two columns: front, back and underside.
        const arc = range(4).map((j): [number, number] => { const t = -Math.cos((j / 4) * Math.PI); return [i + 0.5 + t * 0.38, y + 3.6 + 0.62 * Math.sqrt(Math.max(0, 1 - t * t))]; });
        const p = (s: number, h: number, d: number): P3 => { const [a, b] = line(s, d); return [a, h, b]; };
        const top = y + H - 0.9;
        m.color(MARBLE);
        m.quad(p(i, y + 3.6, 0), p(arc[0][0], y + 3.6, 0), p(arc[0][0], top, 0), p(i, top, 0));
        m.quad(p(arc[4][0], y + 3.6, 0), p(i + 1, y + 3.6, 0), p(i + 1, top, 0), p(arc[4][0], top, 0));
        for (let j = 0; j < 4; j++) {
          const [a, b] = [arc[j], arc[j + 1]];
          m.color(MARBLE).quad(p(a[0], a[1], 0), p(b[0], b[1], 0), p(b[0], top, 0), p(a[0], top, 0));
          m.color(SHADE).quad(p(b[0], b[1], 0), p(a[0], a[1], 0), p(a[0], a[1], 0.5), p(b[0], b[1], 0.5));
        }
        // Doors of the stairs in the inner wall.
        if ((i * 7 + k * 11) % 10 === 0) m.color(DARK).quad(...([[i + 0.25, y + 0.2], [i + 0.75, y + 0.2], [i + 0.75, y + 2.7], [i + 0.25, y + 2.7]] as P2[]).map(([s, h]): P3 => { const [a, b] = around(6.16, 30)(s, 0); return [a, h, b]; }) as [P3, P3, P3, P3]);
      }
      rim(y + H - 0.9, 8.05, 0.75, 6);
    }

    // Belfry, narrower, with six large arches for the bells and six small ones.
    const y = 46.7, bell = around(5.9, 12);
    m.color(MARBLE).lathe(0, y, 0, [[6.4, 0], [6.4, 0.4], [5.95, 0.4]], 24);
    for (let i = 0; i < 12; i++) {
      const big = i % 2 === 0;
      bay(m, bell, i, i + 1, y + 0.4, y + 7.4, big ? { w: 0.66, rise: 1, top: y + 5.6, depth: 1, back: true } : { w: 0.36, rise: 0.55, sill: y + 1.4, top: y + 4.4, depth: 1, back: true }, i % 2 ? MARBLE : PALE, WALL);
      const [x, z] = bell(i, -0.1);
      m.at(x, 0, z, () => sector(m.color(PALE), [[0.26, y + 0.4], [0.24, y + 5.4], [0.42, y + 5.9], [0, y + 6.1]], 6, 0, FULL));
      if (big) { const [a, b] = bell(i + 0.5, 1.4); m.color("#7d7a5c").lathe(a, y + 2.9, b, [[0.75, 0], [0.5, 0.5], [0.42, 1.1], [0.1, 1.4]], 8); }
    }
    m.color(PALE);
    band(m, bell, range(24, 0, 12), y + 7.4, y + 8.2, -0.45, 1, { ends: false });
    m.color(SHADE).lathe(0, y + 0.3, 0, [[4.9, 0], [4.9, 0.2]], 24);
    // Small gallery on the top, and the flag.
    m.color(WALL);
    band(m, bell, range(24, 0, 12), y + 8.2, y + 9.2, 0.25, 0.5, { ends: false, under: false });
    m.color(GREY).cylinder(0, y, 0, 0.12, 12, 4);
    m.color("#c9544c").quad([0.1, y + 10.2, 0.02], [2.4, y + 10.2, 0.02], [2.4, y + 11.8, 0.02], [0.1, y + 11.8, 0.02]);
    m.quad([2.4, y + 10.2, -0.02], [0.1, y + 10.2, -0.02], [0.1, y + 11.8, -0.02], [2.4, y + 11.8, -0.02]);

    const cos = Math.cos(LEAN), sin = Math.sin(LEAN);
    for (let i = from; i < m.triangles.length; i++) m.triangles[i].at = m.triangles[i].at.map(([x, h, z]): P3 => [x, h * cos - z * sin, z * cos + h * sin]) as [P3, P3, P3];
  },
});

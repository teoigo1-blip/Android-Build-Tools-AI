import { band, bay, range, type Line } from "../europe";
import { monument } from "../landmark";
import type { P2 } from "../model";

/** Half axes of the outer wall. The long one points 21 degrees south of the east. */
const A = 94.5, B = 78, BAYS = 80, TURN = (21 * Math.PI) / 180;
/** Where the vaults of the lower seats are still whole. */
const VAULTS = [14, 35, 56];
const STONE = "#dccfb2", TRIM = "#e6dbc2", BRICK = "#c39b7a", RUST = "#b2886a", FLOOR = "#cdb999", DARK = "#6f5c4b";

// Angles that split the ellipse in bays of the same width. Bay 0 starts at the eastern tip and they go on to the north.
const angles = (() => {
  const fine = 2880, sums = [0];
  for (let i = 1; i <= fine; i++) {
    const p = (k: number): P2 => [A * Math.cos((k / fine) * Math.PI * 2), B * Math.sin((k / fine) * Math.PI * 2)];
    const [a, b] = [p(i - 1), p(i)];
    sums.push(sums[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  return (s: number) => {
    const goal = (((s % BAYS) + BAYS) % BAYS / BAYS) * sums[fine], i = Math.max(1, sums.findIndex((v) => v >= goal));
    return ((i - 1 + (goal - sums[i - 1]) / (sums[i] - sums[i - 1])) / fine) * Math.PI * 2;
  };
})();
/** `s` counts bays and `d` is the distance to the outer wall. */
const line: Line = (s, d) => {
  const a = angles(s);
  return [Math.cos(a) * (A - d), -Math.sin(a) * (B - d)];
};
const inwards = (d: number): Line => (s, e) => line(s, d + e);
/** 0 in the south, where the outer wall fell, and 1 in the north. */
const north = (s: number) => Math.min(1, Math.max(0, 0.5 + Math.sin(angles(s)) * 1.6));
/** Uneven top of the ruined walls. */
const broken = (i: number) => (Math.sin(i * 2.7) + Math.sin(i * 1.3 + 2)) * 0.5;

export default monument({
  lat: 41.890205, lon: 12.492323, size: 600,
  mask: [Array.from({ length: 32 }, (_, i): P2 => {
    const a = (i / 32) * Math.PI * 2, x = Math.cos(a) * 97, z = Math.sin(a) * 80.5;
    return [x * Math.cos(TURN) - z * Math.sin(TURN), x * Math.sin(TURN) + z * Math.cos(TURN)];
  })],
  build(m) {
    m.at(0, 0, 0, () => {
      // The outer wall: three storeys of arches between half columns, and the attic with its small windows.
      const FROM = 2, TO = 38, floors = [[0, 12.6], [12.6, 24.6], [24.6, 36.4]];
      const thick = 2.4;
      for (let s = FROM; s < TO; s++) {
        // At the western end Valadier rebuilt the arches as steps.
        const left = TO - s, storeys = left > 3 ? 4 : left;
        floors.forEach(([y0, y1], k) => {
          if (k < storeys) bay(m, line, s, s + 1, y0, y1, { w: 4.2 / 6.8, rise: 2.1, sill: k ? y0 + 1.3 : 0, top: y0 + (k ? 8.6 : 8.4), depth: thick, back: k === 2 || left < 5, cap: left < 4 && k === storeys - 1, end: left < 4 }, STONE);
        });
        if (storeys === 4) {
          if (s % 2) bay(m, line, s, s + 1, 36.4, 48, { w: 0.3, sill: 40.6, top: 43, depth: thick, shape: "flat", back: true, cap: true, end: left === 4 }, STONE);
          else { m.color(STONE); band(m, line, [s, s + 1], 36.4, 48, 0, thick, { ends: left === 4, under: false }); }
        }
      }
      m.color(TRIM);
      for (const [y, end] of [[11.2, TO], [23.2, TO - 1], [35, TO - 2], [46.5, TO - 3]]) band(m, line, range(end - FROM, FROM, end), y, y + 1.5, -0.9, 0.05, { back: false, under: false });
      for (let s = FROM; s <= TO; s++) band(m, line, [s - 0.085, s + 0.085], 0, [11.2, 23.2, 35, 46.5][Math.min(3, TO - s)], -0.65, 0.05, { under: false, top: false, back: s > TO - 4 });
      // The brick spur that Stern built to hold the eastern end.
      m.color("#cfb294");
      band(m, line, [FROM - 2.6, FROM - 1.3, FROM], 0, (s) => 6 + ((s - FROM + 2.6) / 2.6) * 41, 0.2, 3.4);
      // The gallery behind the outer wall.
      m.color(FLOOR);
      band(m, line, range(TO - 3 - FROM, FROM, TO - 3), 0, 25.2, thick, 8.2, { back: false, front: false, under: false });

      // The second wall goes all the way round, and is the front of the building in the south.
      const inner = inwards(7.6), top = (s: number) => 24.4 + north(s) * 7 + broken(s) * 1.1;
      for (let s = 0; s < BAYS; s++) {
        const hidden = s > FROM + 1 && s < TO - 3;
        // Behind the outer wall it is only a shadow through the arches.
        if (hidden) { m.color(RUST); band(m, inner, [s, s + 1], 0, 22.6, 0, 1.8, { ends: false, under: false, top: false }); }
        else for (const [y0, y1] of [[0, 12], [12, 22.6]]) {
          bay(m, inner, s, s + 1, y0, y1, { w: 0.6, rise: 2, sill: y0 ? y0 + 1.2 : 0, top: y0 + 8.2, depth: 1.8, fill: DARK }, STONE, TRIM);
        }
        if (!hidden) { m.color(RUST); band(m, inner, [s, s + 1], 14, 22.6, 0, 1.8, { ends: false, under: false, front: false, top: false }); }
        m.color(s % 3 ? BRICK : STONE);
        band(m, inner, [s, s + 1], 22.6, (v) => top(Math.round(v)), 0, 1.8, { ends: false, under: false });
        if (!hidden) {
          m.color(TRIM);
          band(m, inner, [s - 0.08, s + 0.08], 0, 22.6, -0.6, 0.05, { back: false, under: false, top: false });
        }
      }
      m.color(TRIM);
      for (const y of [10.7, 21.8]) for (const [a, b] of [[TO - 4, BAYS + FROM + 2]]) band(m, inner, range(b - a, a, b), y, y + 1.3, -0.9, 0.05, { back: false, under: false });

      // Radial walls that held the seats, in two belts with a gallery between them.
      const belt = (d0: number, d1: number, out: (s: number) => number, inside: (s: number) => number, floor0: number, floor1: number, skip: (s: number) => boolean = () => false) => {
        for (let s = 0; s < BAYS; s++) {
          if (skip(s)) continue;
          const a = line(s, d0), b = line(s, d1), c = line(s + 1, d1), d = line(s + 1, d0);
          m.color(DARK).quad([a[0], floor0, a[1]], [d[0], floor0, d[1]], [c[0], floor1, c[1]], [b[0], floor1, b[1]]);
          const h0 = out(s) + broken(s * 1.7), h1 = inside(s) + broken(s * 2.3) * 0.8, w = 0.13;
          const [p, q, r, t] = [line(s - w, d0), line(s + w, d0), line(s + w, d1), line(s - w, d1)];
          m.color(s % 4 ? BRICK : RUST);
          m.quad([q[0], floor0, q[1]], [r[0], floor1, r[1]], [r[0], h1, r[1]], [q[0], h0, q[1]]);
          m.quad([t[0], floor1, t[1]], [p[0], floor0, p[1]], [p[0], h0, p[1]], [t[0], h1, t[1]]);
          m.quad([r[0], floor1, r[1]], [t[0], floor1, t[1]], [t[0], h1, t[1]], [r[0], h1, r[1]]);
          m.color(FLOOR).quad([p[0], h0, p[1]], [q[0], h0, q[1]], [r[0], h1, r[1]], [t[0], h1, t[1]]);
        }
      };
      const round = range(BAYS, 0, BAYS), smooth = range(BAYS / 2, 0, BAYS);
      belt(9.4, 20.5, (s) => 22.6 + north(s) * 7, (s) => 20.4 + north(s) * 3, 15, 13.5);
      // Its inner wall with doors, and the gallery at its foot.
      const drum = inwards(20.5);
      for (let s = 0; s < BAYS; s += 2) {
        const line2: Line = (v, d) => drum(v, 1.4 - d);
        // Seen from the arena the bays run the other way.
        bay(m, (v, d) => line2(-v, d), -(s + 2), -s, 14, 20.4 + broken(s) * 0.6, { w: 0.8, top: 18, depth: 1.2, shape: "flat", fill: DARK }, BRICK);
        m.color(FLOOR);
        band(m, drum, [s, s + 1, s + 2], 14, 20.4 + broken(s) * 0.6, 0, 1.38, { ends: false, under: false, back: false });
      }
      m.color(FLOOR);
      band(m, line, round, 0, 14, 21, 27.5, { ends: false, under: false, front: false });
      belt(27.5, 39, () => 14.4, () => 9.6, 8.6, 6, (s) => VAULTS.some((v) => s > v && s < v + 9));
      m.color(STONE);
      // Some rows of marble seats were put back at the eastern end; the rest is bare vault.
      band(m, line, smooth, 0, 8.6, 38.6, 43.4, { ends: false, under: false, front: false });
      m.color(FLOOR);
      band(m, line, smooth, 0, 6.8, 43, 47.5, { ends: false, under: false, front: false });
      m.color(TRIM);
      band(m, line, smooth, 0, 5.2, 47.5, 53.2, { ends: false, under: false, front: false });
      m.color(TRIM);
      for (let k = 0; k < 6; k++) band(m, line, range(4, -9, -2), 6 + k * 1.15, 7.2 + k * 1.15, 44 - k * 1.7, 45.8 - k * 1.7, { back: true, under: false });
      m.color(BRICK);
      for (const v of VAULTS) band(m, line, range(9, v, v + 9), 6, 14.3, 27, 39.5, { under: false, front: false });

      // The arena: cellars open to the sky, and a piece of floor at the eastern end.
      const a = A - 53.2, b = B - 53.2, half = (z: number) => a * Math.sqrt(Math.max(0, 1 - (z / b) ** 2)) - 0.6;
      m.color(DARK).flat(Array.from({ length: 40 }, (_, i): P2 => [Math.cos((i / 20) * Math.PI) * a, Math.sin((i / 20) * Math.PI) * b]), 0.4);
      for (const [i, z] of [-19.5, -16, -12.4, -8.6, -5, -2, 2, 5, 8.6, 12.4, 16, 19.5].entries()) {
        const end = Math.min(half(Math.abs(z) + 0.6), 17 + Math.abs(z) * 0.1), start = -half(Math.abs(z) + 0.6), n = 4;
        for (let k = 0; k < n; k++) {
          const x0 = start + ((end - start) * k) / n, x1 = start + ((end - start) * (k + 0.8)) / n;
          m.color(i % 2 ? BRICK : RUST).box((x0 + x1) / 2, 0.4, z, x1 - x0, 3.6 + broken(i + k * 3) * 0.8, 1.2);
        }
      }
      m.color("#e0d3b8").prism([[17.5, -b * 0.9], ...Array.from({ length: 13 }, (_, i): P2 => { const t = (-0.36 + (0.72 * i) / 12) * Math.PI; return [Math.cos(t) * (a - 0.1), Math.sin(t) * (b - 0.1)]; }), [17.5, b * 0.9]], 4, 4.8);
    }, TURN);
  },
});

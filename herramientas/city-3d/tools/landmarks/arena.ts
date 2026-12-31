import type { Model, P2, P3 } from "./model";

/** Rounded rectangle through the middle of its sides: `e` of 2 is an ellipse, and more is squarer. */
export const oval = (w: number, d: number, e: number, n = 64): P2[] => Array.from({ length: n }, (_, i): P2 => {
  const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
  return [(Math.sign(c) * Math.abs(c) ** (2 / e) * w) / 2, (Math.sign(s) * Math.abs(s) ** (2 / e) * d) / 2];
});
/** Band between two rings of the same length, facing up and in when `a` is the outer or higher one. */
export function band(m: Model, a: P2[], ya: number, b: P2[], yb: number, color: (i: number) => string) {
  a.forEach((p, i) => {
    const j = (i + 1) % a.length, at = (q: P2, y: number): P3 => [q[0], y, q[1]];
    m.color(color(i)).quad(at(p, ya), at(b[i], yb), at(b[j], yb), at(a[j], ya));
  });
}
/** Football pitch with its stripes and lines, the long side along x. */
export function pitch(m: Model, y: number) {
  const L = 105, W = 68, line = (x: number, z: number, w: number, d: number) => m.box(x, y + 0.1, z, w, 0.12, d);
  m.color("#5f9a58").box(0, y - 0.5, 0, L + 14, 0.5, W + 12);
  for (let i = 0; i < 14; i++) m.color(i % 2 ? "#69a661" : "#78b56c").box((i - 6.5) * (L / 14), y, 0, L / 14, 0.1, W);
  m.color("#eef2ea");
  for (const s of [-1, 1]) {
    line(0, (s * W) / 2, L, 0.5); line((s * L) / 2, 0, 0.5, W);
    line(s * (L / 2 - 16.5), 0, 0.5, 40); for (const z of [-20, 20]) line(s * (L / 2 - 8.25), z, 16.5, 0.5);
    m.beam([(s * L) / 2, y, -3.7], [(s * L) / 2, y + 2.6, -3.7], 0.3).beam([(s * L) / 2, y, 3.7], [(s * L) / 2, y + 2.6, 3.7], 0.3).beam([(s * L) / 2, y + 2.6, -3.7], [(s * L) / 2, y + 2.6, 3.7], 0.3);
  }
  line(0, 0, 0.5, W);
  const r = oval(18.8, 18.8, 2, 24), q = oval(17.8, 17.8, 2, 24);
  band(m, r, y + 0.2, q, y + 0.2, () => "#eef2ea");
}
export type Stand = { inner: [w: number, d: number]; outer: [w: number, d: number]; low: number; high: number; color: (i: number) => string };
/** Tiers of seats from the pitch outwards, each with its rows. */
export function stands(m: Model, tiers: Stand[], e: number, rows = 5) {
  tiers.forEach(({ inner, outer, low, high, color }, k) => {
    for (let r = 0; r < rows; r++) {
      const ring = (t: number) => oval(inner[0] + (outer[0] - inner[0]) * t, inner[1] + (outer[1] - inner[1]) * t, e), y0 = low + ((high - low) * r) / rows, y1 = low + ((high - low) * (r + 1)) / rows;
      const a = ring((r + 1) / rows), b = ring(r / rows);
      band(m, a, y1, b, y1, color);
      band(m, b, y1, b, y0, color);
    }
    const under = tiers[k - 1];
    if (under) { const b = oval(...inner, e); band(m, b, low, b, under.high - 0.5, () => "#b9b4aa"); }
  });
}

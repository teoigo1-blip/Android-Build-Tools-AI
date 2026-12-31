import type { Pt } from "./tiles";

/** A line beside another, `by` metres to its right on the map, with mitred corners. */
export function offset(pts: Pt[], by: number): Pt[] {
  const normal = (a: Pt, b: Pt): Pt => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(a[1] - b[1]) / l, (b[0] - a[0]) / l];
  };
  return pts.map((p, i) => {
    const before = i ? normal(pts[i - 1], p) : normal(p, pts[1] ?? p);
    const after = i < pts.length - 1 ? normal(p, pts[i + 1]) : before;
    // Sharp turns would throw the corner far away: it stops at twice the distance.
    const reach = by / Math.max(0.5, 1 + before[0] * after[0] + before[1] * after[1]);
    return [p[0] + (before[0] + after[0]) * reach, p[1] + (before[1] + after[1]) * reach];
  });
}

const past = (p: Pt, a: Pt, b: Pt) => {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t);
};

/**
 * The rings of a building with every side moved into it, each by its own metres. Holes turn the
 * other way round, so the same step makes them grow. Nothing if the shape has no room for it.
 */
export function inset(rings: Pt[][], by: number[][]): Pt[][] | undefined {
  const out = rings.map((pts, r) => pts.map((p, i): Pt | undefined => {
    const before = (i || pts.length) - 1, a = pts[before], b = pts[(i + 1) % pts.length];
    const l = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, m = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
    // Into the building, from the side before the corner and from the one after it.
    const n: Pt = [(a[1] - p[1]) / l, (p[0] - a[0]) / l], o: Pt = [(p[1] - b[1]) / m, (b[0] - p[0]) / m];
    const d = by[r][before], e = by[r][i], cross = n[0] * o[1] - n[1] * o[0];
    if (Math.abs(cross) < 0.08) return d === e ? [p[0] + n[0] * d, p[1] + n[1] * d] : undefined;
    return [p[0] + (d * o[1] - e * n[1]) / cross, p[1] + (e * n[0] - d * o[0]) / cross];
  }));
  const fits = out.every((pts, r) => pts.every((p, i) => {
    const q = pts[(i + 1) % pts.length], a = rings[r][i], b = rings[r][(i + 1) % pts.length];
    // No side may turn round or vanish, and no corner may come near another wall.
    return p && q && (q[0] - p[0]) * (b[0] - a[0]) + (q[1] - p[1]) * (b[1] - a[1]) > 0.15 * Math.hypot(b[0] - a[0], b[1] - a[1]) &&
      rings.every((ring, k) => ring.every((c, j) => past(p, c, ring[(j + 1) % ring.length]) > by[k][j] * 0.9 - 0.01));
  }));
  return fits ? (out as Pt[][]) : undefined;
}

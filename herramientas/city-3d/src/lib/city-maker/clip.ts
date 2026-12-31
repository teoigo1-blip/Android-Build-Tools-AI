import type { Pt } from "./tiles";

type Box = { x0: number; y0: number; x1: number; y1: number };

/** Sutherland-Hodgman against a rectangle, in tile units. */
export function clip(ring: Pt[], box: Box): Pt[] {
  const sides: [0 | 1, number, 1 | -1][] = [[0, box.x0, 1], [0, box.x1, -1], [1, box.y0, 1], [1, box.y1, -1]];
  let out = ring;
  for (const [axis, limit, sign] of sides) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const a = input[i], b = input[(i + 1) % input.length];
      const da = (a[axis] - limit) * sign, db = (b[axis] - limit) * sign;
      if (da >= 0) out.push(a);
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db);
        const cut: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        cut[axis] = limit;
        out.push(cut);
      }
    }
  }
  return out.filter((p, i) => {
    const q = out[(i + 1) % out.length];
    return p[0] !== q[0] || p[1] !== q[1];
  });
}

/** The stretches of a line inside a rectangle. */
export function slice(pts: Pt[], box: Box): Pt[][] {
  const pieces: Pt[][] = [];
  let piece: Pt[] = [];
  const close = () => {
    if (piece.length > 1) pieces.push(piece);
    piece = [];
  };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    // Liang-Barsky: the part of a-b, from 0 to 1, that is inside.
    let from = 0, to = 1;
    for (const [axis, low, high] of [[0, box.x0, box.x1], [1, box.y0, box.y1]] as const) {
      const d = b[axis] - a[axis];
      if (d === 0) {
        if (a[axis] < low || a[axis] > high) to = -1;
        continue;
      }
      const u = (low - a[axis]) / d, v = (high - a[axis]) / d;
      from = Math.max(from, Math.min(u, v));
      to = Math.min(to, Math.max(u, v));
    }
    if (to <= from) {
      close();
      continue;
    }
    const at = (t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    if (from > 0) close();
    if (!piece.length) piece.push(at(from));
    piece.push(at(to));
    if (to < 1) close();
  }
  close();
  return pieces;
}

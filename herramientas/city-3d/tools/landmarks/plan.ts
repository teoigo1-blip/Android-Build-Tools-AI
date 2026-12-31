/** Helpers for models that start from outlines on the ground. */
import { exact, rect, type Model, type P2 } from "./model";

const turnOf = (r: P2[]) => r.reduce((s, [x, z], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * z; }, 0);
export const middle = (r: P2[]): P2 => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
/** The walls of an outline, each one with the outside on its left. */
export const sides = (r: P2[]) => { const o = turnOf(r) < 0 ? r : [...r].reverse(); return o.map((a, i): [P2, P2] => [a, o[(i + 1) % o.length]]); };

/** Draws on a wall from `a` to `b`: x along it from its middle, z outwards. */
export function on(m: Model, [a, b]: [P2, P2], y: number, make: (length: number) => void) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  m.at((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, () => make(exact(Math.hypot(dx, dz))), Math.atan2(dz, dx));
}
/** The rectangle around an outline, turned like its longest wall, or the first of them. */
export function box(r: P2[]) {
  const [a, b] = sides(r).reduce((p, q) => (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) > Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) + 1e-6 ? q : p));
  const turn = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(turn), s = Math.sin(turn);
  const u = r.map(([x, z]) => x * c + z * s), v = r.map(([x, z]) => z * c - x * s);
  const u0 = Math.min(...u), u1 = Math.max(...u), v0 = Math.min(...v), v1 = Math.max(...v), p = (u0 + u1) / 2, q = (v0 + v1) / 2;
  return { x: p * c - q * s, z: p * s + q * c, w: u1 - u0, d: v1 - v0, turn };
}
/** Moves every wall of an outline inwards. */
export function inset(r: P2[], by: number): P2[] {
  const all = sides(r).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.3);
  const moved = all.map(([a, b]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n: P2 = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; return { p: [a[0] + n[0] * by, a[1] + n[1] * by], d: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; });
  return moved.map(({ p, d }, i): P2 => {
    const { p: q, d: e } = moved[(i + moved.length - 1) % moved.length], cross = e[0] * d[1] - e[1] * d[0];
    // Two walls in a line have no corner.
    if (Math.abs(cross) < 0.1) return [p[0], p[1]];
    const t = ((p[0] - q[0]) * d[1] - (p[1] - q[1]) * d[0]) / cross;
    return [q[0] + e[0] * t, q[1] + e[1] * t];
  });
}

/** The four corners around an outline that has more points than it needs. */
export function square(r: P2[]): P2[] {
  const { x, z, w, d, turn } = box(r), c = Math.cos(turn), s = Math.sin(turn);
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]): P2 => [x + u * c - v * s, z + u * s + v * c]);
}
/** A block without its hidden base. */
export const block = (m: Model, x: number, y: number, z: number, w: number, h: number, d: number) =>
  m.at(x, y, z, () => m.prism(rect(w, d), 0, h));
/** Whether a point is inside an outline or closer to it than `reach`. */
export const near = ([x, z]: P2, r: P2[], reach: number) => {
  let within = false;
  for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
    const [ax, az] = r[k], [bx, bz] = r[i], l = (bx - ax) ** 2 + (bz - az) ** 2;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (l || 1)));
    if (Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z) < reach) return true;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) within = !within;
  }
  return within;
};

/** Roof of four slopes over a building that is nearly a rectangle. */
export function hip(m: Model, r: P2[], y: number, pitch = 0.27, over = 0.4) {
  const b = box(r), turned = b.d > b.w, w = Math.max(b.w, b.d) + over * 2, d = Math.min(b.w, b.d) + over * 2;
  m.at(b.x, y, b.z, () => m.gable(0, 0, 0, w, d, d * pitch, d / 2 - 0.01), b.turn + (turned ? Math.PI / 2 : 0));
}
/** The same for any outline: slopes along the walls and a flat top. */
export function eaves(m: Model, r: P2[], y: number, wide = 1.6, over = 0.4) {
  m.loft([{ ring: inset(r, -over), y }, { ring: inset(r, wide), y: y + wide * 0.5 }]);
}
/** A flat arch or door on a wall: see `on`. */
export function door(m: Model, x: number, w: number, h: number, color = "#4d372b", y = 0) {
  const r = w / 2, spring = h - r;
  m.color(color).quad([x - r, y, 0.06], [x + r, y, 0.06], [x + r, y + spring, 0.06], [x - r, y + spring, 0.06]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI, b = ((i + 1) / 6) * Math.PI;
    m.tri([x, y + spring, 0.06], [x + Math.cos(a) * r, y + spring + Math.sin(a) * r, 0.06], [x + Math.cos(b) * r, y + spring + Math.sin(b) * r, 0.06]);
  }
}
/** A row of small windows on every long wall. */
export function windows(m: Model, r: P2[], y: number, every = 4, w = 0.8, h = 1.4) {
  for (const side of sides(r)) on(m, side, y, (l) => {
    const n = l < 3.5 ? 0 : Math.max(1, Math.floor(l / every));
    m.color("glass");
    for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * l; m.quad([x - w / 2, 0, 0.05], [x + w / 2, 0, 0.05], [x + w / 2, h, 0.05], [x - w / 2, h, 0.05]); }
  });
}
/** Walls that follow the ground, for a `long` piece: short stretches, each a little into it. `merlons` is the distance between them. */
export function rampart(m: Model, lines: [P2, P2][], h: number, { skip, merlons = 0, thick = 1.8, step = 8 }: { skip?: (p: P2) => boolean; merlons?: number; thick?: number; step?: number } = {}) {
  for (const [a, b] of lines) {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let i = 0; i < n; i++) {
      const at = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (skip?.(at((i + 0.5) / n))) continue;
      on(m, [at(i / n), at((i + 1) / n)], 0, (l) => {
        block(m, 0, -3, -thick / 2, l + 0.3, h + 3, thick);
        if (!merlons) return;
        const k = Math.max(1, Math.round(l / merlons));
        for (let j = 0; j < k; j++) block(m, ((j + 0.5) / k - 0.5) * l, h, -0.35, 1.4, 1.1, 0.7);
      });
    }
  }
}

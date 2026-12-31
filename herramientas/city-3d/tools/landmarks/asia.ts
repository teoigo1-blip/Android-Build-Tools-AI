/** Shapes that several Asian monuments share: pointed arches, walls with niches, kiosks and curved roofs. */
import { ShapeUtils, Vector2 } from "three";
import { circle, type Model, type P2, type P3 } from "./model";

/** Where a point `lat`, `lon` lies from another, in metres: x east, z south. */
export const metres = (from: [number, number], to: [number, number]): P2 => [(to[1] - from[1]) * 111320 * Math.cos((from[0] * Math.PI) / 180), (from[0] - to[0]) * 111320];

export type Hole = { ring: P2[]; depth: number; color: string };

/** Pointed arch as an outline in x, y. `point` is how much taller than half its width the curve is. */
export function pointed(x: number, w: number, sill: number, top: number, steps = 4, point = 1.25): P2[] {
  const r = w / 2, c = (point * point - 1) / 2, spring = top - r * point;
  const side = Array.from({ length: steps }, (_, i): P2 => {
    const a = (i / steps) * Math.acos(c / (1 + c));
    return [r * ((1 + c) * Math.cos(a) - c), spring + r * (1 + c) * Math.sin(a)];
  });
  return [[x + r, sill], ...side.map(([a, b]): P2 => [x + a, b]), [x, top], ...side.reverse().map(([a, b]): P2 => [x - a, b]), [x - r, sill]];
}
/** Round arch as an outline in x, y. */
export function round(x: number, w: number, sill: number, top: number, steps = 8): P2[] {
  const r = w / 2;
  return [[x + r, sill], ...Array.from({ length: steps + 1 }, (_, i): P2 => [x + r * Math.cos((i / steps) * Math.PI), top - r + r * Math.sin((i / steps) * Math.PI)]), [x - r, sill]];
}
export const square = (x: number, w: number, sill: number, top: number): P2[] => [[x + w / 2, sill], [x + w / 2, top], [x - w / 2, top], [x - w / 2, sill]];

/** Flat shape in x, y that looks south, at `z`. */
export function panel(m: Model, ring: P2[], z = 0, holes: P2[][] = []) {
  const flat = [ring, ...holes].map((r) => r.map(([x, y]) => new Vector2(x, y))), points = flat.flat();
  for (const face of ShapeUtils.triangulateShape(flat[0], flat.slice(1))) {
    const [p, b, c] = face.map((i) => points[i]);
    const [q, r] = (b.x - p.x) * (c.y - p.y) - (b.y - p.y) * (c.x - p.x) < 0 ? [c, b] : [b, c];
    m.tri([p.x, p.y, z], [q.x, q.y, z], [r.x, r.y, z]);
  }
}
/** One face of a wall, looking south, with niches sunk in it. The sill of a niche has to be above the foot of the wall. */
export function facade(m: Model, outline: P2[], holes: Hole[], color: string, z = 0) {
  m.color(color);
  panel(m, outline, z, holes.map((h) => h.ring));
  for (const { ring, depth, color: back } of holes) {
    m.color(color);
    const turn = ShapeUtils.area(ring.map(([x, y]) => new Vector2(x, y))) < 0 ? [...ring].reverse() : ring;
    turn.forEach(([ax, ay], i) => {
      const [bx, by] = turn[(i + 1) % turn.length];
      m.quad([ax, ay, z], [bx, by, z], [bx, by, z - depth], [ax, ay, z - depth]);
    });
    m.color(back);
    panel(m, turn, z - depth);
  }
  m.color(color);
}
/** Flat band around an outline, `wide` across, a little in front of the wall. `outer` and `inner` have the same number of points. */
export function band(m: Model, outer: P2[], inner: P2[], z: number) {
  for (let i = 1; i < outer.length; i++) {
    const [a, b, c, d] = [outer[i - 1], outer[i], inner[i], inner[i - 1]].map(([x, y]): P3 => [x, y, z]);
    m.quad(a, b, c, d);
  }
}
/** Skin over rows of points in space, from the bottom up; each row turns from east to south. */
export function skin(m: Model, rows: P3[][], closed = true) {
  for (let k = 1; k < rows.length; k++) {
    const low = rows[k - 1], high = rows[k];
    for (let i = 0; i < low.length - (closed ? 0 : 1); i++) {
      const j = (i + 1) % low.length;
      m.quad(low[i], high[i], high[j], low[j]);
    }
  }
}
/** The metal pin on top of a dome. */
export function finial(m: Model, x: number, y: number, z: number, h: number, r = h * 0.09, sides = 6) {
  m.lathe(x, y, z, [[r * 1.2, 0], [r * 0.45, h * 0.14], [r * 1.4, h * 0.28], [r * 0.4, h * 0.44], [r, h * 0.56], [0, h]], sides);
}
/** Domed kiosk on slender columns. */
export function chhatri(m: Model, x: number, y: number, z: number, r: number, { sides = 8, stone, dome, tall = 1.35 }: { sides?: number; stone: string; dome: string; tall?: number }) {
  m.color(stone).cylinder(x, y, z, r * 1.08, r * 0.14, sides);
  m.at(x, y, z, () => m.around(sides, () => m.at(r * 0.88, r * 0.14, 0, () => m.cylinder(0, 0, 0, r * 0.1, r * tall, 4))));
  m.lathe(x, y + r * (0.14 + tall), z, [[r * 0.98, 0], [r * 1.36, r * 0.08], [r * 0.96, r * 0.3], [r * 0.96, r * 0.42]], sides);
  underside(m, x, y + r * (0.14 + tall), z, r * 0.98, sides);
  m.color(dome).lathe(x, y + r * (0.55 + tall), z, [[r * 0.85, 0], [r, r * 0.32], [r * 0.82, r * 0.68], [r * 0.3, r * 1.02], [0, r * 1.4]], Math.max(8, sides));
}
/** Closes a solid of revolution from below. */
export const underside = (m: Model, x: number, y: number, z: number, r: number, sides: number) => m.at(x, y, z, () => m.flat(circle(r, sides), 0, [], true));

/**
 * Curved hipped roof, as in China and Japan: `w` along x and `d` along z at the eaves, up to a flat top of `tw` by `td`.
 * Its slope is hollow, and its corners rise by `lift`.
 */
export function eaves(m: Model, y: number, [w, d]: P2, [tw, td]: P2, h: number, { lift = h * 0.2, thick = 0.4, rows = 4, side = 8, sag = 0.45, under = "#8a7a66", roof = "#6b6e70" } = {}) {
  m.color(roof);
  const row = (t: number, drop = 0, inset = 0): P3[] => {
    // `t` goes from the eaves to the top; the slope is gentle at first and steep in the end.
    const a = (w * (1 - t) + tw * t) / 2 - inset, b = (d * (1 - t) + td * t) / 2 - inset;
    const high = y + h * (t * (1 - sag) + t * t * sag) - drop, corners: P2[] = [[a, -b], [a, b], [-a, b], [-a, -b]];
    return corners.flatMap(([x, z], k) => {
      const [ex, ez] = corners[(k + 1) % 4];
      return Array.from({ length: side }, (_, i): P3 => {
        const s = i / side, up = Math.abs(2 * s - 1) ** 3 * lift * (1 - t) ** 2;
        return [x + (ex - x) * s, high + up, z + (ez - z) * s];
      });
    });
  };
  skin(m, [row(0, thick), ...Array.from({ length: rows + 1 }, (_, i) => row(i / rows))]);
  m.color(under);
  skin(m, [row(0.32, thick * 1.2 + h * 0.2), row(0, thick)]);
  m.color(roof);
}

/** The same numbers every time, between -1 and 1. */
export function dice(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
}
/** Weathered pyramid in courses of stone, up to `top` metres of the `h` it had when finished. */
export function courses(m: Model, x: number, z: number, [w, d]: P2, h: number, { top = h, from = 0, n = 50, parts = 4, rough = 0.5, seed = 7, colors = ["#d3bd94", "#cdb78e", "#d8c49c"] } = {}) {
  const next = dice(seed), rows: { ring: P3[]; y: number }[] = [];
  const heights = Array.from({ length: n + 1 }, (_, i) => (i === 0 || i === n ? from + ((top - from) * i) / n : from + ((top - from) * (i + next() * 0.28)) / n));
  for (let k = 0; k < n; k++) {
    const y = heights[k], s = 1 - y / h, a = (w / 2) * s, b = (d / 2) * s;
    const corners: P2[] = [[a, -b], [a, b], [-a, b], [-a, -b]], jog = next() * rough * 0.5;
    rows.push({ y, ring: corners.flatMap(([cx, cz], i) => {
      const [ex, ez] = corners[(i + 1) % 4];
      return Array.from({ length: parts }, (_, j): P3 => {
        const t = j / parts, off = jog + next() * rough * (j ? 1 : 0.4), px = cx + (ex - cx) * t, pz = cz + (ez - cz) * t;
        return [px + (j ? [1, 0, -1, 0][i] : Math.sign(cx)) * off, 0, pz + (j ? [0, 1, 0, -1][i] : Math.sign(cz)) * off];
      });
    }) });
  }
  m.at(x, 0, z, () => {
    const lift = (r: P3[], y: number) => r.map(([a, , c]): P3 => [a, y, c]);
    rows.forEach(({ ring, y }, k) => {
      const up = heights[k + 1], line = [lift(ring, y), lift(ring, up), ...(rows[k + 1] ? [lift(rows[k + 1].ring, up)] : [])];
      ring.forEach((_, i) => {
        m.color(colors[Math.floor((next() * 0.5 + 0.5) * colors.length)]);
        skin(m, line.map((r) => [r[i], r[(i + 1) % r.length]]), false);
      });
      if (!rows[k + 1]) m.flat(ring.map(([a, , c]): P2 => [a, c]), up);
    });
  });
}

/** How far a point is from a shape; below zero inside it. For what no prism can draw: beasts and weathered rock. */
export type Shape = (x: number, y: number, z: number) => number;
export const ball = (cx: number, cy: number, cz: number, rx: number, ry = rx, rz = rx): Shape => (x, y, z) => (Math.hypot((x - cx) / rx, (y - cy) / ry, (z - cz) / rz) - 1) * Math.min(rx, ry, rz);
export const block = (cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, r = 0.5): Shape => (x, y, z) => {
  const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r, c = Math.abs(z - cz) - hz + r;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r;
};
/** Thick line from one point to another, with a radius at each end. */
export const limb = (a: P3, b: P3, ra: number, rb = ra): Shape => (x, y, z) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = Math.min(1, Math.max(0, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
  return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - ra - (rb - ra) * t;
};
/** Ovals on top of each other, from the bottom up: height, centre in x, half its length in x and in z. `power` 2 is an oval, 4 nearly a box. */
export const stack = (rows: [y: number, cx: number, hx: number, hz: number][], power = 2): Shape => (x, y, z) => {
  const k = Math.min(rows.length - 1, Math.max(1, rows.findIndex((r) => r[0] >= y) === -1 ? rows.length - 1 : rows.findIndex((r) => r[0] >= y)));
  const [a, b] = [rows[k - 1], rows[k]], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))), [cx, hx, hz] = [1, 2, 3].map((i) => a[i] + (b[i] - a[i]) * t);
  const flat = ((Math.abs((x - cx) / hx) ** power + Math.abs(z / hz) ** power) ** (1 / power) - 1) * Math.min(hx, hz);
  return Math.max(flat, rows[0][0] - y, y - rows.at(-1)![0]);
};
/** Joins shapes, with a soft fold `k` metres wide. */
export const join = (k: number, ...all: Shape[]): Shape => (x, y, z) => all.map((f) => f(x, y, z)).reduce((a, b) => {
  const h = Math.max(k - Math.abs(a - b), 0) / (k || 1);
  return Math.min(a, b) - (h * h * k) / 4;
});
export const carve = (from: Shape, ...away: Shape[]): Shape => (x, y, z) => away.reduce((d, f) => Math.max(d, -f(x, y, z)), from(x, y, z));

/** Covers a shape with a net of about `cell` metres. The bottom stays open. */
export function sculpt(m: Model, shape: Shape, min: P3, max: P3, cell: number, paint: (p: P3) => string) {
  const n = min.map((v, i) => Math.ceil((max[i] - v) / cell) + 1), at = (i: number, j: number, k: number) => (i * n[1] + j) * n[2] + k;
  const value = new Float32Array(n[0] * n[1] * n[2]), corner = (i: number, j: number, k: number): P3 => [min[0] + i * cell, min[1] + j * cell, min[2] + k * cell];
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) value[at(i, j, k)] = shape(...corner(i, j, k));
  const net = new Map<number, P3>();
  for (let i = 0; i < n[0] - 1; i++) for (let j = 0; j < n[1] - 1; j++) for (let k = 0; k < n[2] - 1; k++) {
    const sum = [0, 0, 0];
    let hits = 0;
    for (let e = 0; e < 12; e++) {
      const axis = e >> 2, u = e & 1, v = (e >> 1) & 1, p = [i, j, k], q = [i, j, k];
      p[(axis + 1) % 3] += u; p[(axis + 2) % 3] += v; q[(axis + 1) % 3] += u; q[(axis + 2) % 3] += v; q[axis]++;
      const a = value[at(p[0], p[1], p[2])], b = value[at(q[0], q[1], q[2])];
      if (a < 0 === b < 0) continue;
      const t = a / (a - b), c = corner(p[0], p[1], p[2]);
      c[axis] += t * cell;
      c.forEach((w, s) => (sum[s] += w));
      hits++;
    }
    if (hits) net.set(at(i, j, k), [sum[0] / hits, j ? sum[1] / hits : min[1], sum[2] / hits]);
  }
  for (let i = 0; i < n[0] - 1; i++) for (let j = 0; j < n[1] - 1; j++) for (let k = 0; k < n[2] - 1; k++) for (let axis = 0; axis < 3; axis++) {
    const q = [i, j, k], u = [0, 0, 0], v = [0, 0, 0];
    q[axis]++; u[(axis + 1) % 3] = 1; v[(axis + 2) % 3] = 1;
    const a = value[at(i, j, k)] < 0, b = value[at(q[0], q[1], q[2])] < 0;
    if (a === b) continue;
    const four = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([s, t]) => net.get(at(i - s * u[0] - t * v[0], j - s * u[1] - t * v[1], k - s * u[2] - t * v[2])));
    if (four.some((p) => !p)) continue;
    const [p, r, s, t] = four as P3[];
    m.color(paint([(p[0] + s[0]) / 2, (p[1] + s[1]) / 2, (p[2] + s[2]) / 2]));
    if (a) m.quad(p, r, s, t);
    else m.quad(p, t, s, r);
  }
}

/** Upright shape in x, y with a thickness: from `z0` at the back to `z1`, which looks south. */
export function slab(m: Model, outline: P2[], z0: number, z1: number) {
  const ring = ShapeUtils.area(outline.map(([x, y]) => new Vector2(x, y))) < 0 ? [...outline].reverse() : outline;
  panel(m, ring, z1);
  m.at(0, 0, 0, () => panel(m, ring.map(([x, y]): P2 => [-x, y]), -z0), Math.PI);
  ring.forEach(([ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length];
    m.quad([ax, ay, z1], [ax, ay, z0], [bx, by, z0], [bx, by, z1]);
  });
}

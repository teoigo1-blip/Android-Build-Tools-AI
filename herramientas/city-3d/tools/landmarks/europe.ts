/** Helpers for the monuments of Europe in models/: walls with arches along any line, colonnades, windows. */
import type { Model, P2, P3 } from "./model";

/** A line on the ground: `s` runs to the right as seen from outside, `d` goes into the building. */
export type Line = (s: number, d: number) => P2;
export type Opening = {
  /** Width, bottom and top of the opening. */
  w: number; sill?: number; top: number;
  shape?: "round" | "pointed" | "flat";
  /** Height of the arch itself, for lines where `s` is not in metres. */
  rise?: number;
  depth: number;
  /** Colour of what closes the opening at the back. Without it one sees through. */
  fill?: string;
  /** Whether to draw the inner face of the wall. */
  back?: boolean;
  /** Top of the wall, and its end on the right, where they are in sight. */
  cap?: boolean; end?: boolean;
  steps?: number;
};

/** One bay of wall from s0 to s1 and y0 to y1 with an opening in the middle. Cheaper than `arcade`, and it can follow a curve. */
export function bay(m: Model, line: Line, s0: number, s1: number, y0: number, y1: number, o: Opening, wall: string, reveal = wall) {
  const c = (s0 + s1) / 2, r = o.w / 2, sill = o.sill ?? y0, shape = o.shape ?? "round", steps = shape === "flat" ? 1 : (o.steps ?? 4);
  const rise = shape === "flat" ? 0 : o.rise ? o.rise : shape === "round" ? r : r * 1.45, spring = o.top - rise;
  // From left to right over the opening.
  const arch = Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const t = -Math.cos((i / steps) * Math.PI);
    return [c + r * t, spring + (shape === "pointed" ? rise * (1 - Math.abs(t) ** 1.7) : rise * Math.sqrt(Math.max(0, 1 - t * t)))];
  });
  const p = (s: number, y: number, d: number): P3 => { const [x, z] = line(s, d); return [x, y, z]; };
  const face = (d: number) => {
    const quad = (a: number, ya: number, yb: number, b: number, yc: number, yd: number) => {
      if (d === 0) m.quad(p(a, ya, d), p(b, yb, d), p(b, yc, d), p(a, yd, d));
      else m.quad(p(b, yb, d), p(a, ya, d), p(a, yd, d), p(b, yc, d));
    };
    quad(s0, y0, y0, c - r, y1, y1);
    quad(c + r, y0, y0, s1, y1, y1);
    if (sill > y0) quad(c - r, y0, y0, c + r, sill, sill);
    for (let i = 0; i < steps; i++) quad(arch[i][0], arch[i][1], arch[i + 1][1], arch[i + 1][0], y1, y1);
  };
  m.color(wall);
  face(0);
  if (o.back) face(o.depth);
  m.color(reveal);
  const rim: [number, number][] = [[c - r, sill], ...arch, [c + r, sill]];
  for (let i = 1; i < rim.length; i++) {
    const [a, b] = [rim[i - 1], rim[i]];
    m.quad(p(b[0], b[1], 0), p(a[0], a[1], 0), p(a[0], a[1], o.depth), p(b[0], b[1], o.depth));
  }
  if (sill > y0) m.quad(p(c - r, sill, 0), p(c + r, sill, 0), p(c + r, sill, o.depth), p(c - r, sill, o.depth));
  if (o.cap) m.color(wall).quad(p(s0, y1, 0), p(s1, y1, 0), p(s1, y1, o.depth), p(s0, y1, o.depth));
  if (o.end) m.color(wall).quad(p(s1, y0, 0), p(s1, y0, o.depth), p(s1, y1, o.depth), p(s1, y1, 0));
  // The wall in front hides the corners of the pane.
  if (o.fill) m.color(o.fill).quad(p(c - r, sill, o.depth), p(c + r, sill, o.depth), p(c + r, o.top, o.depth), p(c - r, o.top, o.depth));
}
/** Solid that follows a line, such as a cornice: `d0` in front (negative sticks out) and `d1` behind. */
export function band(m: Model, line: Line, stops: number[], y0: number | ((s: number) => number), y1: number | ((s: number) => number), d0: number, d1: number, { ends = true, under = true, back = true, front = true, top = true } = {}) {
  const low = typeof y0 === "number" ? () => y0 : y0, high = typeof y1 === "number" ? () => y1 : y1;
  const p = (s: number, y: number, d: number): P3 => { const [x, z] = line(s, d); return [x, y, z]; };
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1], b = stops[i];
    if (front) m.quad(p(a, low(a), d0), p(b, low(b), d0), p(b, high(b), d0), p(a, high(a), d0));
    if (top) m.quad(p(a, high(a), d0), p(b, high(b), d0), p(b, high(b), d1), p(a, high(a), d1));
    if (back) m.quad(p(b, low(b), d1), p(a, low(a), d1), p(a, high(a), d1), p(b, high(b), d1));
    if (under) m.quad(p(a, low(a), d1), p(b, low(b), d1), p(b, low(b), d0), p(a, low(a), d0));
  }
  if (!ends) return;
  const a = stops[0], b = stops.at(-1)!;
  m.quad(p(a, low(a), d1), p(a, low(a), d0), p(a, high(a), d0), p(a, high(a), d1));
  m.quad(p(b, low(b), d0), p(b, low(b), d1), p(b, high(b), d1), p(b, high(b), d0));
}
export const range = (n: number, from = 0, to = n) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

/** Straight line whose outside looks to +z, from the middle of the wall at (x, z). */
export const straight = (x: number, z: number): Line => (s, d) => [x + s, z - d];
/** Sides of a box, each turned so that it can be drawn as a wall that looks to +z: `draw(width, side)`. */
export function sides(m: Model, x: number, z: number, w: number, d: number, draw: (width: number, side: number) => void, which = [0, 1, 2, 3]) {
  // 0 looks south, 1 west, 2 north and 3 east.
  for (const k of which) m.at(x, 0, z, () => m.at(0, 0, (k % 2 ? w : d) / 2, () => draw(k % 2 ? d : w, k)), (k * Math.PI) / 2);
}
/** Panes stuck on a wall that looks to +z, for windows too small to be carved. */
export function pane(m: Model, x: number, y: number, z: number, w: number, h: number, round = false, color = "glass") {
  m.color(color);
  const r = w / 2, top = round ? y + h - r : y + h;
  m.quad([x - r, y, z], [x + r, y, z], [x + r, top, z], [x - r, top, z]);
  if (!round) return;
  const a = Array.from({ length: 5 }, (_, i): P3 => [x + r * Math.cos((i * Math.PI) / 4), top + r * Math.sin((i * Math.PI) / 4), z]);
  for (let i = 1; i < 4; i++) m.tri(a[0], a[i], a[i + 1]);
}
/** Offset in latitude and longitude of a point some metres to the east and to the south. */
export const shift = (lat: number, lon: number, x: number, z: number) => ({ lat: lat - z / 111132, lon: lon + x / (111320 * Math.cos((lat * Math.PI) / 180)) });
/** Part of a solid of revolution, from the angle `from` (east towards south) over `arc`: half domes and apses. */
export function sector(m: Model, profile: [r: number, y: number][], sides: number, from: number, arc: number) {
  const at = (i: number, [r, y]: [number, number]): P3 => { const a = from + (arc * i) / sides; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  for (let k = 1; k < profile.length; k++) for (let i = 0; i < sides; i++) m.quad(at(i, profile[k - 1]), at(i, profile[k]), at(i + 1, profile[k]), at(i + 1, profile[k - 1]));
}
/** Profile of a dome from its foot to its top. */
export const domeProfile = (r: number, h: number, y = 0, rows = 6): [number, number][] =>
  Array.from({ length: rows + 1 }, (_, i) => { const a = ((i / rows) * Math.PI) / 2; return [i === rows ? 0 : r * Math.cos(a), y + h * Math.sin(a)]; });
/** Round wall full of windows with buttresses between them, under a dome. `from` and `arc` as in `sector`. */
export function drum(m: Model, y: number, r: number, h: number, n: number, wall: string, { from = 0, arc = Math.PI * 2, fins = 0.5, cap = "", round = true } = {}) {
  m.color(wall);
  sector(m, [[r, y], [r, y + h]], n, from, arc);
  const step = arc / n, half = r * Math.tan(step / 2), inner = r * Math.cos(step / 2);
  for (let i = 0; i < n; i++) m.at(0, 0, 0, () => pane(m, 0, y + h * 0.16, inner + 0.05, half * 0.95, h * 0.7, round), from + step * (i + 0.5) - Math.PI / 2);
  if (fins) for (let i = 0; i <= (arc > 6.28 ? n - 1 : n); i++) m.at(0, 0, 0, () => {
    m.color(wall);
    const w = half * 0.3, a = r - 0.2, b = r + fins, top = y + h * 0.92;
    m.quad([-w, y, b], [w, y, b], [w, top, b], [-w, top, b]);
    m.quad([w, y, b], [w, y, a], [w, top, a], [w, top, b]);
    m.quad([-w, y, a], [-w, y, b], [-w, top, b], [-w, top, a]);
    if (cap) m.color(cap);
    m.quad([-w, top, b], [w, top, b], [w, top + 0.5, a], [-w, top + 0.5, a]);
  }, from + step * i - Math.PI / 2);
}
/** Minaret from the ground up: `balconies` are the heights of its galleries. */
export function minaret(m: Model, { r, y = 0, balconies, eaves, top, wall, lead, trim = wall, sides = 10 }: { r: number; y?: number; balconies: number[]; eaves: number; top: number; wall: string; lead: string; trim?: string; sides?: number }) {
  const skin = (color: string, profile: [number, number][]) => sector(m.color(color), profile, sides, 0, Math.PI * 2);
  let from = y, wide = r;
  for (const b of balconies) {
    skin(wall, [[wide, from], [wide, b - 1.6]]);
    skin(trim, [[wide, b - 1.6], [wide + 1.1, b], [wide + 1.1, b + 1.1], [wide * 0.8, b + 0.5]]);
    from = b;
    wide *= 0.86;
  }
  skin(wall, [[wide, from], [wide, eaves]]);
  skin(lead, [[wide * 0.9, eaves - 0.3], [wide + 0.35, eaves], [wide * 0.55, eaves + (top - eaves) * 0.45], [0.12, top]]);
  m.color("#d9b250").lathe(0, 0, 0, [[0.14, top - 0.3], [0.35, top + 0.4], [0.1, top + 1], [0, top + 2.6]], 5);
}
/** Round bar along a path whose radius changes: limbs, necks and branches. */
export function limb(m: Model, path: P3[], radii: number[], sides = 5) {
  const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const ways = path.map((_, i) => unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)])));
  // One axis for the whole path, the most across it, so that the bar does not twist.
  const lean = (k: number) => Math.max(...ways.map((w) => Math.abs(w[k])));
  const axis = [1, 0, 2].reduce((a, b) => (lean(b) < lean(a) - 0.01 ? b : a)), across: P3 = [axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0];
  const rings = path.map((p, i) => {
    const side = unit(cross(ways[i], across)), up = cross(side, ways[i]);
    return Array.from({ length: sides }, (_, k): P3 => {
      const t = ((k + 0.5) / sides) * Math.PI * 2, s = Math.cos(t) * radii[i], u = Math.sin(t) * radii[i];
      return [p[0] + side[0] * s + up[0] * u, p[1] + side[1] * s + up[1] * u, p[2] + side[2] * s + up[2] * u];
    });
  });
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < sides; k++) m.quad(rings[i - 1][k], rings[i][k], rings[i][(k + 1) % sides], rings[i - 1][(k + 1) % sides]);
  const [a, b] = [rings[0], rings.at(-1)!];
  for (let k = 1; k < sides - 1; k++) { m.tri(a[0], a[k], a[k + 1]); m.tri(b[0], b[k + 1], b[k]); }
}
/** Robed statue of height 1 that looks to +z. Each arm is a path from its shoulder. */
export function figure(m: Model, arms: P3[][] = [[[0.13, 0.78, 0], [0.18, 0.6, 0.03], [0.13, 0.46, 0.1]], [[-0.13, 0.78, 0], [-0.18, 0.6, 0.03], [-0.13, 0.46, 0.1]]], sides = 7) {
  const ring = (rx: number, rz: number) => Array.from({ length: sides }, (_, i): P2 => [Math.cos((i / sides) * Math.PI * 2) * rx, Math.sin((i / sides) * Math.PI * 2) * rz]);
  m.loft(([[0, 0.17, 0.14], [0.3, 0.13, 0.11], [0.52, 0.13, 0.1], [0.63, 0.1, 0.075], [0.79, 0.14, 0.08], [0.85, 0.045, 0.045]] as const).map(([y, a, b]) => ({ y, ring: ring(a, b) })), { top: false });
  m.lathe(0, 0, 0.01, [[0.035, 0.84], [0.066, 0.9], [0.055, 0.96], [0, 1]], 6);
  for (const arm of arms) limb(m, arm, arm.map((_, i) => 0.042 - i * 0.008), 4);
}
/** Trotting horse that looks to +x, two metres and a half high up to its ears. */
export function horse(m: Model) {
  limb(m, [[-1, 1.28, 0], [-0.65, 1.32, 0], [0, 1.24, 0], [0.55, 1.32, 0], [0.86, 1.42, 0]], [0.16, 0.37, 0.35, 0.38, 0.2], 7);
  limb(m, [[0.55, 1.42, 0], [0.92, 1.88, 0], [1, 2.3, 0]], [0.32, 0.21, 0.13]);
  limb(m, [[0.92, 2.36, 0], [1.22, 2.18, 0], [1.44, 1.9, 0]], [0.12, 0.15, 0.08]);
  limb(m, [[-1, 1.4, 0], [-1.28, 1.1, 0], [-1.3, 0.5, 0]], [0.06, 0.12, 0.03], 4);
  for (const s of [-1, 1]) {
    limb(m, s > 0 ? [[0.6, 1.15, 0.2], [0.98, 0.95, 0.2], [0.86, 0.45, 0.2]] : [[0.6, 1.15, -0.2], [0.62, 0.55, -0.2], [0.64, 0, -0.2]], [0.16, 0.09, 0.08], 4);
    limb(m, [[-0.7, 1.2, s * 0.2], [-0.92 + s * 0.12, 0.62, s * 0.2], [-0.8 + s * 0.2, 0, s * 0.2]], [0.22, 0.1, 0.08], 4);
    m.tri([0.94, 2.36, s * 0.09], [1.02, 2.34, s * 0.02], [0.96, 2.56, s * 0.07]);
    m.tri([1.02, 2.34, s * 0.02], [0.94, 2.36, s * 0.09], [0.96, 2.56, s * 0.07]);
  }
}

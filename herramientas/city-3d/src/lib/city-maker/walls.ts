import type { mesher } from "./mesh";

type Mesh = ReturnType<typeof mesher>;
/** A wall seen from outside, between two heights of the model. `windows`: its uv rectangle, see mesh.ts. */
type Wall = { a: number[]; b: number[]; low: number; high: number; tag: number; windows: number[] };
/** Part of a wall: metres along it, and heights. */
type Patch = { from: number; to: number; low: number; high: number };

/** Walls closer than this are the same one for the depth buffer, from as far as the camera goes. */
const SAME = 0.15;
/** Cut pieces go this far under what covers them, or the sky would show through the seam. */
const LAP = 0.02;
const CELL = 25;

/** What is left of a patch without the part that another one covers. */
function without(p: Patch, q: Patch): Patch[] {
  const from = Math.max(p.from, q.from), to = Math.min(p.to, q.to), low = Math.max(p.low, q.low), high = Math.min(p.high, q.high);
  if (to - from <= LAP * 2 || high - low <= LAP * 2) return [p];
  const left: Patch[] = [];
  if (from - p.from > LAP) left.push({ ...p, to: from + LAP });
  if (p.to - to > LAP) left.push({ ...p, from: to - LAP });
  if (low - p.low > LAP) left.push({ from, to, low: p.low, high: low + LAP });
  if (p.high - high > LAP) left.push({ from, to, low: high - LAP, high: p.high });
  return left;
}

/**
 * Holds back what goes into a mesh until `finish`, which draws it in the same order. Parts of a building that overlap, and
 * all that the border of the model cuts, have walls on the same plane, which flicker as the view
 * turns. Only the one that reaches higher is drawn there.
 */
export function wallsOf(mesh: Mesh) {
  const walls: Wall[] = [], jobs: (() => void)[] = [];
  let elevation = 0;
  const later = (job: () => void) => {
    const y = elevation;
    jobs.push(() => {
      mesh.setElevation(y);
      job();
    });
  };
  const collector: Mesh = {
    ...mesh,
    setElevation(y) { elevation = y; },
    face(...args) { later(() => mesh.face(...args)); },
    roof(...args) { later(() => mesh.roof(...args)); },
    wall(a, b, y0, y1, tag, inward = false, windows = [0, 0, 0, 0]) {
      if (inward) [a, b] = [b, a];
      const wall = { a, b, low: y0 + elevation, high: y1 + elevation, tag, windows }, i = walls.push(wall) - 1;
      jobs.push(() => draw(wall, i));
    },
  };
  const cells = new Map<number, number[]>();
  const around = ({ a, b }: Wall, visit: (key: number) => void) => {
    const at = (v: number) => Math.floor(v / CELL);
    for (let col = at(Math.min(a[0], b[0]) - SAME); col <= at(Math.max(a[0], b[0]) + SAME); col++) {
      for (let row = at(Math.min(a[1], b[1]) - SAME); row <= at(Math.max(a[1], b[1]) + SAME); row++) visit(col * 4096 + row);
    }
  };
  const draw = (wall: Wall, i: number) => {
    const { a, b, low, high, tag, windows: [u0, v0, u1, v1] } = wall;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.0001) return;
    const dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    const rivals = new Set<number>();
    around(wall, (key) => cells.get(key)!.forEach((k) => rivals.add(k)));
    let patches: Patch[] = [{ from: 0, to: l, low, high }];
    for (const k of rivals) {
      const other = walls[k];
      // One of the two always stays: the higher, or the first of two alike.
      if (k === i || other.high < high || (other.high === high && k > i) || other.low >= high) continue;
      const along = (p: number[]) => (p[0] - a[0]) * dx + (p[1] - a[1]) * dz, off = (p: number[]) => (p[0] - a[0]) * dz - (p[1] - a[1]) * dx;
      const s = along(other.a), t = along(other.b);
      // Back to back, only one of them faces the camera.
      if (t <= s) continue;
      const from = Math.max(0, s), to = Math.min(l, t);
      if (to <= from) continue;
      const o = off(other.a), slope = (off(other.b) - o) / (t - s);
      if (Math.abs(o + (from - s) * slope) > SAME || Math.abs(o + (to - s) * slope) > SAME) continue;
      patches = patches.flatMap((p) => without(p, { from, to, low: other.low, high: other.high }));
      if (!patches.length) return;
    }
    mesh.setElevation(0);
    for (const p of patches) {
      // The ends stay exactly where they were, to meet the next wall.
      const at = (d: number) => (d === 0 ? a : d === l ? b : [a[0] + dx * d, a[1] + dz * d]);
      const u = (d: number) => u0 + ((u1 - u0) * d) / l, v = (y: number) => v0 + ((v1 - v0) * (y - low)) / (high - low || 1);
      mesh.wall(at(p.from), at(p.to), p.low, p.high, tag, false, [u(p.from), v(p.low), u(p.to), v(p.high)]);
    }
  };
  const finish = () => {
    walls.forEach((wall, i) => around(wall, (key) => {
      const cell = cells.get(key);
      if (cell) cell.push(i);
      else cells.set(key, [i]);
    }));
    for (const job of jobs) job();
  };
  return { mesh: collector, finish };
}

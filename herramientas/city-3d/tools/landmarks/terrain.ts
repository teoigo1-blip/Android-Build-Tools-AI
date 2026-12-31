import type { Model, P3 } from "./model";

/** Same place, same bumps: about -1 to 1, some `size` metres apart. */
export function bumps(x: number, z: number, size: number, seed = 0) {
  const at = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7 + seed * 74.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const u = x / size, v = z / size, i = Math.floor(u), k = Math.floor(v);
  const ease = (t: number) => t * t * (3 - 2 * t), a = ease(u - i), b = ease(v - k);
  return (at(i, k) * (1 - a) + at(i + 1, k) * a) * (1 - b) + (at(i, k + 1) * (1 - a) + at(i + 1, k + 1) * a) * b;
}
/** Falls to nothing towards the rim, for hills that stand on the flat map. */
export const fade = (x: number, z: number, from: number, to: number) => {
  const t = Math.min(1, Math.max(0, (to - Math.max(Math.abs(x), Math.abs(z))) / (to - from)));
  return t * t * (3 - 2 * t);
};
const SOIL = ["#8d6b4b", "#7a5b40"];

/**
 * A square of ground with relief, `reach` metres to each side: the model is cut out of the land, so
 * its sides show the soil. The weave is hexagonal to hide the grid. `color` gets the middle of each
 * triangle and its slope, 0 to 1.
 */
export function terrain(m: Model, reach: number, step: number, height: (x: number, z: number) => number, color: (x: number, y: number, z: number, steep: number) => string) {
  const rows = Math.round(reach / (step * 0.866)), cols = Math.ceil(reach / step), deep = reach / rows;
  const at = (i: number, k: number): P3 => {
    const x = Math.min(reach, Math.max(-reach, (i + (k & 1) / 2) * step)), z = k * deep;
    return [x, height(x, z), z];
  };
  const face = (a: P3, b: P3, c: P3) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
    if (l < 0.01) return;
    m.color(color((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3, 1 - Math.abs(n[1]) / l)).tri(a, b, c);
  };
  for (let k = -rows; k < rows; k++) for (let i = -cols - 1; i < cols; i++) {
    const a = at(i, k), b = at(i + 1, k), c = at(i, k + 1), d = at(i + 1, k + 1);
    if (k & 1) { face(a, d, b); face(a, c, d); } else { face(a, c, b); face(b, c, d); }
  }
  // The cut: a band of topsoil over the rest.
  const side = (a: P3, b: P3) => {
    const top = (p: P3): P3 => [p[0], Math.max(0, p[1] - 4), p[2]], foot = (p: P3): P3 => [p[0], 0, p[2]];
    m.color(SOIL[1]).quad(top(a), top(b), b, a).color(SOIL[0]).quad(foot(a), foot(b), top(b), top(a));
  };
  for (let i = -cols - 1; i < cols; i++) {
    side(at(i, rows), at(i + 1, rows));
    side(at(i + 1, -rows), at(i, -rows));
  }
  for (let k = -rows; k < rows; k++) {
    side(at(cols, k + 1), at(cols, k));
    side(at(-cols - 1, k), at(-cols - 1, k + 1));
  }
}
/** Trees on a slope, planted by the page. */
export function wood(m: Model, step: number, reach: number, height: (x: number, z: number) => number, grows: (x: number, z: number) => boolean, size = 4) {
  for (let i = -reach + step; i < reach - 4; i += step) for (let k = -reach + step; k < reach - 4; k += step) {
    const x = i + bumps(i * 7.3, k * 3.1, 1, 1) * step * 0.45, z = k + bumps(i * 2.9, k * 5.7, 1, 2) * step * 0.45;
    if (grows(x, z)) m.trees.push([x, height(x, z) - size * 0.2, z, size * (0.85 + 0.3 * bumps(i * 1.7, k * 9.1, 1, 3))]);
  }
}

import type { Model, P2, P3 } from "./model";

/** Points of a hanging cable between two ends, `sag` metres under the straight line at its middle. */
export function hang(a: P3, b: P3, sag: number, steps = 24): P3[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, down = sag * 4 * t * (1 - t);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - down, a[2] + (b[2] - a[2]) * t];
  });
}
/** Hangers from a cable down to a deck at `y`. */
export function hangers(m: Model, cable: P3[], y: number, width: number) {
  for (const [x, top, z] of cable) if (top - y > 1.2) m.beam([x, y, z], [x, top, z], width);
}
/** Girder with crossed bars along x, from x0 to x1, its top at `y`. */
export function truss(m: Model, x0: number, x1: number, y: number, z: number, high: number, panels: number, bar: number) {
  m.beam([x0, y, z], [x1, y, z], bar).beam([x0, y - high, z], [x1, y - high, z], bar);
  for (let i = 0; i < panels; i++) {
    const a = x0 + ((x1 - x0) * i) / panels, b = x0 + ((x1 - x0) * (i + 1)) / panels;
    m.beam([a, i % 2 ? y : y - high, z], [b, i % 2 ? y - high : y, z], bar * 0.7);
    m.beam([a, y - high, z], [a, y, z], bar * 0.6);
  }
}
/** Footprint of a bridge on the ground, turned by `degrees` from the east towards the south. */
export function strip(long: number, wide: number, degrees: number): P2[] {
  const cos = Math.cos((degrees * Math.PI) / 180), sin = Math.sin((degrees * Math.PI) / 180);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]): P2 => { const x = (a * long) / 2, z = (b * wide) / 2; return [x * cos - z * sin, x * sin + z * cos]; });
}

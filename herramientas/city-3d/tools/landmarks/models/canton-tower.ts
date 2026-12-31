import { monument } from "../landmark";
import type { P3 } from "../model";

const WHITE = "#e8e6e1", HIGH = 454, N = 24;

export default monument({
  lat: 23.10901, lon: 113.31915, size: 600,
  mask: [[[-48, -48], [48, -48], [48, 48], [-48, 48]]],
  build(m) {
    // Two ellipses, one on the ground and one on the sky, turned against each other: straight columns make the waist.
    const foot = (a: number): P3 => [Math.cos(a) * 30, 0, Math.sin(a) * 40], head = (a: number): P3 => { const b = a + 2.75, x = Math.cos(b) * 20.5, z = Math.sin(b) * 27, c = Math.cos(-0.785), s = Math.sin(-0.785); return [x * c - z * s, HIGH, x * s + z * c]; };
    const at = (i: number, t: number): P3 => { const a = (i / N) * Math.PI * 2, p = foot(a), q = head(a); return [p[0] + (q[0] - p[0]) * t, HIGH * t - (t > 0.9 ? (1 - Math.cos((i / N) * Math.PI * 2)) * 9 * (t - 0.9) * 10 : 0), p[2] + (q[2] - p[2]) * t]; };
    m.color("#cbc6bb").cylinder(0, 0, 0, 46, 1.2, 40).color("#d9d4c9").cylinder(0, 1.2, 0, 38, 4, 40);
    const rings = 40;
    for (let i = 0; i < N; i++) m.color(WHITE).beam(at(i, 0), at(i, 0.5), 2.1).beam(at(i, 0.5), at(i, 1), 1.7);
    for (let k = 1; k <= rings; k++) for (let i = 0; i < N; i++) m.color("#d5d2cb").beam(at(i, k / rings), at((i + 1) % N, k / rings), 0.8);
    for (let k = 0; k < 20; k++) for (let i = 0; i < N; i += 2) m.color("#c7cdd2").beam(at(i, k / 20), at((i + N - 1) % N, (k + 1) / 20), 0.8);
    // Floors hang inside in five groups, around the core.
    m.color("#b7bcc0").cylinder(0, 0, 0, 7.5, HIGH - 14, 16);
    const inside = (y: number, k: number) => Array.from({ length: N }, (_, i): [number, number] => { const p = at(i, y / HIGH); return [p[0] * k, p[2] * k]; });
    for (const [y0, y1] of [[4, 34], [84, 116], [147, 168], [334, 356], [376, 436]]) for (let y = y0; y < y1; y += 5.2) {
      m.color("glass").loft([{ ring: inside(y, 0.86), y }, { ring: inside(y + 4, 0.86), y: y + 4 }], { top: false });
      m.color("#dfe1e0").loft([{ ring: inside(y + 4, 0.88), y: y + 4 }, { ring: inside(y + 5.2, 0.88), y: y + 5.2 }]);
    }
    // Mast.
    m.color("#d8d5ce").lathe(0, HIGH - 16, 0, [[8, 0], [6.5, 14], [4.2, 16], [3.6, 50], [2.4, 51], [2, 90], [1.2, 91], [0.9, 130], [0.4, 131], [0, 162]], 8);
  },
});

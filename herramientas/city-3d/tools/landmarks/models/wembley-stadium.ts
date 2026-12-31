import { band, oval, pitch, stands } from "../arena";
import { monument } from "../landmark";
import type { P2, P3 } from "../model";

const E = 2.5, RED = "#b8404a", WHITE = "#eceae4";

export default monument({
  lat: 51.55607, lon: -0.2796, size: 600, face: 170,
  mask: [oval(306, 292, 2.3, 32)],
  build(m) {
    m.at(0, 0, 0, () => {
      m.color("#cfcbc2").prism(oval(296, 284, E), 0, 0.6);
      pitch(m, 1.2);
      const seat = (i: number) => (i % 9 === 4 ? "#d9d3c9" : i % 2 ? RED : "#a93841");
      stands(m, [
        { inner: [126, 90], outer: [168, 134], low: 2, high: 14, color: seat },
        { inner: [164, 130], outer: [186, 154], low: 18, high: 26, color: seat },
        { inner: [182, 150], outer: [232, 206], low: 29, high: 39, color: seat },
      ], E);
      const n = 96, wall = (w: number): P2[] => oval(276 + w, 262 + w, E, n);
      for (let k = 0; k < 6; k++) {
        band(m, wall(k), k * 7, wall(k + 1), k * 7 + 4.6, () => "glass");
        band(m, wall(k + 1), k * 7 + 4.6, wall(k + 1.4), k * 7 + 7, () => (k % 2 ? "#d9d8d3" : WHITE));
      }
      // The roof reaches over all the seats, higher on the side of the arch.
      const up = ([, z]: P2) => 46 - z * 0.045, out = wall(8), inn = oval(150, 104, 3.2, n), mid = out.map(([x, z], i): P2 => [(x + inn[i][0]) / 2, (z + inn[i][1]) / 2]);
      const lay = (a: P2[], b: P2[], dy: number, color: (i: number) => string, flip = false) => a.forEach((p, i) => {
        const j = (i + 1) % n, at = (q: P2): P3 => [q[0], up(q) + dy, q[1]];
        m.color(color(i));
        if (flip) m.quad(at(a[j]), at(b[j]), at(b[i]), at(p)); else m.quad(at(p), at(b[i]), at(b[j]), at(a[j]));
      });
      lay(out, mid, 3, (i) => (i % 4 < 2 ? "#e4e3de" : "#d8d7d2"));
      lay(mid, inn, 3, (i) => (i % 4 < 2 ? "#cfd5d8" : "#c3cacd"));
      lay(out, inn, 0, () => "#b4b2ab", true);
      const rim = (r: P2[]) => r.forEach((p, i) => { const q = r[(i + 1) % n]; m.color("#cfcdc6").quad([p[0], up(p), p[1]], [p[0], up(p) + 3, p[1]], [q[0], up(q) + 3, q[1]], [q[0], up(q), q[1]]); });
      out.forEach((p, i) => { const q = out[(i + 1) % n]; m.color(WHITE).quad([p[0], 38, p[1]], [p[0], up(p), p[1]], [q[0], up(q), q[1]], [q[0], 38, q[1]]); });
      rim(out); rim([...inn].reverse());
      // The arch: a lattice tube 315 metres long that leans over the north stand.
      const arch = (t: number): P3 => { const h = 4 * t * (1 - t); return [(t - 0.5) * 315, h * 133, -94 + h * 46]; };
      const steps = 44, sides = 6;
      const node = (i: number, k: number): P3 => {
        const t = i / steps, [x, y, z] = arch(t), [u, v] = [arch(Math.min(1, t + 0.01)), arch(Math.max(0, t - 0.01))], l = Math.hypot(u[0] - v[0], u[1] - v[1]);
        const r = 3.7 * Math.min(1, Math.min(t, 1 - t) * 9 + 0.12), a = (k / sides) * Math.PI * 2 + i * 0.26, c = Math.cos(a) * r;
        return [x - ((u[1] - v[1]) / l) * c, y + ((u[0] - v[0]) / l) * c, z + Math.sin(a) * r];
      };
      m.color("#f4f3ef");
      for (let i = 0; i < steps; i++) for (let k = 0; k < sides; k++) m.beam(node(i, k), node(i + 1, k), 0.75).beam(node(i + 1, k), node(i + 1, (k + 1) % sides), 0.5);
      for (let i = 6; i <= 38; i += 2) { const [x, y, z] = arch(i / steps); m.color("#dcdad4").beam([x, y, z], [x * 0.72, up([0, -78]) + 3, -78], 0.4).beam([x, y, z], [x * 0.5, up([0, 60]) + 3, 62], 0.35); }
    }, (3 * Math.PI) / 180);
  },
});

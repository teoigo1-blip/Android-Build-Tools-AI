import { monument } from "../landmark";
import type { P3 } from "../model";

export default monument({
  lat: 38.62469, lon: -90.18476, size: 600,
  mask: [[[-12, -105], [12, -105], [12, 105], [-12, 105]]],
  build(m) {
    // A weighted catenary 192 m high and wide: the section is a triangle that shrinks towards the top.
    m.at(0, 0, 0, () => {
      const n = 48, L = 91.2, C = 3.0022, A = 20.96;
      const at = (i: number) => {
        const x = -L + (2 * L * i) / n, y = 190.5 - A * (Math.cosh((C * x) / L) - 1);
        const slope = (-A * C * Math.sinh((C * x) / L)) / L, l = Math.hypot(1, slope), side = 5.2 + (Math.max(0, 190.5 - y) / 190.5) * 11.3;
        // One flat face looks out; the edge looks into the arch.
        const out = side * 0.29, into = side * 0.577, nx = -slope / l, ny = 1 / l;
        return ([[out, side / 2], [out, -side / 2], [-into, 0]] as const).map(([d, z]): P3 => [x + nx * d, Math.max(0, y + ny * d), z]);
      };
      for (let i = 0; i < n; i++) {
        const a = at(i), b = at(i + 1);
        for (let k = 0; k < 3; k++) {
          m.color(["#cfd6d9", "#bcc5c9", "#c6ced2"][k]);
          const j = (k + 1) % 3;
          m.quad(a[k], b[k], b[j], a[j]);
        }
      }
      m.color("glass");
      for (let k = -4; k <= 4; k++) for (const z of [-1, 1]) m.box(k * 1.6, 189.4 - k * k * 0.05, z * 2, 0.9, 0.7, 1.2);
      m.color("#c9c2b4").box(-91, 0, 0, 26, 0.6, 26).box(91, 0, 0, 26, 0.6, 26);
    }, (-76 * Math.PI) / 180);
  },
});

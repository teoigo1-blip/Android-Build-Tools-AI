import { monument } from "../landmark";
import { rect, type P2 } from "../model";

const STONE = "#d8c8ab", SHADE = "#bba98a", TILE = "#b9694a", WOOD = "#8a6240", TURN = (9.6 * Math.PI) / 180, MID: P2 = [0.2, -5.6];
const turned = (r: P2[]) => r.map(([x, z]): P2 => [MID[0] + x * Math.cos(TURN) - z * Math.sin(TURN), MID[1] + x * Math.sin(TURN) + z * Math.cos(TURN)]);

export default monument({
  lat: 41.60805, lon: 2.2877, size: 250,
  mask: [turned(rect(26, 18))],
  build(m) {
    // The corn market of 1587: fifteen Tuscan columns under one great roof.
    m.at(MID[0], 0, MID[1], () => {
      m.color(SHADE).box(0, 0, 0, 25.6, 0.25, 17.6).color(STONE).box(0, 0.25, 0, 24.8, 0.25, 16.8);
      for (const x of [-10.4, -5.2, 0, 5.2, 10.4]) for (const z of [-6.6, 0, 6.6]) {
        const high = z || Math.abs(x) > 10 ? 5 : 7.4;
        m.color(SHADE).box(x, 0.5, z, 1.5, 0.45, 1.5);
        m.color(STONE).lathe(x, 0.95, z, [[0.66, 0], [0.66, 0.22], [0.52, 0.3], [0.52, 1.6], [0.43, high - 1.3], [0.52, high - 1.25], [0.52, high - 1.1], [0.62, high - 0.95]], 14);
        m.color(SHADE).box(x, high, z, 1.4, 0.35, 1.4);
      }
      m.color(WOOD);
      for (const z of [-6.6, 6.6]) m.box(0, 5.35, z, 24, 0.55, 0.7);
      m.box(0, 7.75, 0, 16, 0.5, 0.6);
      for (const x of [-10.4, 10.4]) m.box(x, 5.35, 0, 0.7, 0.55, 14);
      for (let x = -11; x <= 11; x += 1.1) for (const s of [-1, 1]) m.beam([x, 5.7, s * 8.4], [x * 0.68, Math.min(9, 4.9 + 0.479 * (13 - Math.abs(x) * 0.68)), s * 0.4], 0.22);
      // Hipped roof with its rows of tiles, seen from below too.
      const w = 26, d = 18.2, r = 9.4, y = 5.7, top = 10.2;
      const roof = (o: number, up: boolean) => {
        const e = [[-w / 2, y + o, -d / 2], [w / 2, y + o, -d / 2], [w / 2, y + o, d / 2], [-w / 2, y + o, d / 2]] as [number, number, number][], a: [number, number, number] = [-w / 2 + r, top + o, 0], b: [number, number, number] = [w / 2 - r, top + o, 0];
        const q = (...p: [number, number, number][]) => { const l = up ? p : [...p].reverse(); if (l.length === 4) m.quad(l[0], l[1], l[2], l[3]); else m.tri(l[0], l[1], l[2]); };
        q(e[3], e[2], b, a); q(e[1], e[0], a, b); q(e[2], e[1], b); q(e[0], e[3], a);
      };
      m.color(TILE); roof(0.35, true);
      m.color(WOOD); roof(0, false);
      m.color("#a85c3f");
      for (const s of [-1, 1]) m.box(0, y, (s * d) / 2, w, 0.35, 0.12).box((s * w) / 2, y, 0, 0.12, 0.35, d);
      m.color("#c97a58");
      for (let x = -w / 2 + 0.7; x < w / 2; x += 0.95) for (const s of [-1, 1]) {
        const t = Math.min(1, (w / 2 - Math.abs(x)) / r);
        m.beam([x, y + 0.42, (s * d) / 2], [x, y + 0.42 + (top - y) * t, (s * d) / 2 * (1 - t)], 0.15);
      }
      for (let z = -d / 2 + 0.6; z < d / 2; z += 0.95) for (const s of [-1, 1]) {
        const t = 1 - Math.abs(z) / (d / 2);
        m.beam([(s * w) / 2, y + 0.42, z], [s * (w / 2 - r * t), y + 0.42 + (top - y) * t, z], 0.15);
      }
      m.color("#cf8463").beam([-w / 2 + r, top + 0.5, 0], [w / 2 - r, top + 0.5, 0], 0.5);
      for (const x of [-1, 1]) for (const z of [-1, 1]) m.beam([(x * w) / 2, y + 0.5, (z * d) / 2], [x * (w / 2 - r), top + 0.5, 0], 0.45);
    }, TURN);
  },
});

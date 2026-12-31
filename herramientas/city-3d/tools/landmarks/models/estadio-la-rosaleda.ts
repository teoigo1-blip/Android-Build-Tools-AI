/**
 * Estadio La Rosaleda (Málaga). Añadido para el juego Málaga Nocturna; no forma parte de city-3d original.
 * Planta, giro y alturas (25 m los laterales, 20 m los fondos) salen del modelo de OpenStreetMap de data/extracts/spain.
 * Cuatro gradas de dos anillos, hormigón visto, y cubierta solo en los laterales.
 */
import { oval } from "../arena";
import { monument } from "../landmark";
import type { P2, P3 } from "../model";

/** Como `oval`, pero con los puntos repartidos por igual a lo largo del borde: así los pasillos salen todos del mismo ancho. */
const N = 96, FINE = 4096;
const at = (a: number, w: number, d: number, e: number): P2 => { const c = Math.cos(a), s = Math.sin(a); return [(Math.sign(c) * Math.abs(c) ** (2 / e) * w) / 2, (Math.sign(s) * Math.abs(s) ** (2 / e) * d) / 2]; };
// muestras muy juntas cerca de los ejes, donde la curva corre más
const fine = Array.from({ length: FINE }, (_, i) => { const q = Math.floor((i * 4) / FINE), t = (i * 4) / FINE - q, k = t ** 4 / (t ** 4 + (1 - t) ** 4); return ((q + k) * Math.PI) / 2; });
const step = fine.map((a, i) => { const p = at(a, 150, 105, 6), q = at(fine[Math.max(0, i - 1)], 150, 105, 6); return Math.hypot(p[0] - q[0], p[1] - q[1]); });
const total = step.reduce((a, b) => a + b);
const angles: number[] = [];
for (let i = 0, d = 0; i < FINE; i++) { d += step[i]; while (angles.length < N && d >= (total * angles.length) / N) angles.push(fine[i]); }
const even = (w: number, d: number, e: number): P2[] => angles.map((a) => at(a, w, d, e));

const TURN = Math.atan2(0.9975, -0.07), X = 1.2, Z = 60.6, L = 181.5, W = 131.4;
export const LIT = { seat: "#6b90c0", seat2: "#d9dfe6", aisle: "#8f9299", roofUnder: "#c9ced4", apron: "#4a6f57", board: "#101622" };
export const LAMP = "#fffdf5", WASH = { concrete: "#b7b0a4", dark: "#5f5b57", blue: "#5b84bd", roof: "#d9dde0" };

export default monument({
  lat: 36.73479, lon: -4.42656, size: 400,
  mask: [oval(L, W, 6, 40).map(([a, b]): P2 => [X + a * Math.cos(TURN) - b * Math.sin(TURN), Z + a * Math.sin(TURN) + b * Math.cos(TURN)])],
  build(m) {
    m.at(X, 0, Z, () => {
      const ring = (l: number, w: number, e = 6) => even(l, w, e);
      // 1 en los fondos, 0 en los laterales, con las esquinas de transición
      const end = ring(L, W).map(([a, b]) => { const t = Math.min(1, Math.max(0, (Math.abs(a) / L - 0.31) / 0.10)); return t * t * (3 - 2 * t); });
      const top = end.map((t) => 17.5 + 2.5 * t);
      const skin = (a: P2[], ya: (i: number) => number, b: P2[], yb: (i: number) => number, color: (i: number) => string) => a.forEach((p, i) => {
        const j = (i + 1) % N, up = (q: P2, y: number): P3 => [q[0], y, q[1]];
        m.color(color(i)).quad(up(p, ya(i)), up(b[i], yb(i)), up(b[j], yb(j)), up(a[j], ya(j)));
      });
      const c = (y: number) => () => y, mix = (a: number, b: number, t: number) => a + (b - a) * t;
      // foso y valla alrededor del césped
      skin(ring(122, 83), c(0.05), ring(107, 70, 14), c(0.05), () => LIT.apron);
      skin(ring(122, 83), c(1.6), ring(122, 83), c(0.05), () => LIT.seat2);
      const tier = (li: number, wi: number, lo: number, wo: number, y0: (i: number) => number, y1: (i: number) => number, rows: number, white: (i: number, r: number) => boolean) => {
        for (let r = 0; r < rows; r++) {
          const a = ring(mix(li, lo, (r + 1) / rows), mix(wi, wo, (r + 1) / rows)), b = ring(mix(li, lo, r / rows), mix(wi, wo, r / rows));
          const h = (i: number) => mix(y0(i), y1(i), (r + 1) / rows), g = (i: number) => mix(y0(i), y1(i), r / rows);
          const col = (i: number) => (i % 6 === 0 ? LIT.aisle : white(i, r) ? LIT.seat2 : LIT.seat);
          skin(a, h, b, h, col);
          skin(b, h, b, g, col);
        }
      };
      tier(122, 83, 146, 104, c(1.6), c(8.2), 6, (i, r) => r === 2 && i % 6 > 1 && i % 6 < 5);
      // pasillo y antepecho entre los dos anillos
      skin(ring(142, 101), c(10.4), ring(142, 101), c(8.0), () => LIT.seat2);
      tier(142, 101, 176, 126, c(10.4), (i) => top[i], 7, (i, r) => (r === 3 || r === 4) && i % 6 > 1 && i % 6 < 5);
      // coronación
      const out = ring(L, W), back = ring(L - 5, W - 5);
      skin(out, (i) => top[i] + 1.2, ring(176, 126), (i) => top[i] + 1.2, () => WASH.concrete);
      skin(ring(176, 126), (i) => top[i] + 1.2, ring(176, 126), (i) => top[i], () => LIT.seat2);
      // fachada: galerías oscuras tras pilares y losas de hormigón, con una franja azul arriba
      const wall = (a: P2[], y0: (i: number) => number, y1: (i: number) => number, color: (i: number) => string) => skin(a, y0, a, y1, color);
      wall(out, c(-3.5), c(0.1), () => WASH.concrete);      // zócalo, por si la acera queda más baja
      wall(back, c(0), (i) => top[i], () => WASH.dark);
      for (const y of [0, 5.2, 10.4]) {
        wall(out, c(y === 0 ? 0 : y), c(y === 0 ? 1.1 : y + 1.3), () => WASH.concrete);
        skin(out, c(y === 0 ? 1.1 : y + 1.3), back, c(y === 0 ? 1.1 : y + 1.3), () => WASH.concrete);
        if (y) skin(back, c(y), out, c(y), () => WASH.dark);
      }
      wall(out, (i) => top[i] - 2.6, (i) => top[i] + 1.2, () => WASH.blue);
      skin(back, (i) => top[i] - 2.6, out, (i) => top[i] - 2.6, () => WASH.dark);
      out.forEach(([x, z], i) => { if (i % 2 === 0) m.color(WASH.concrete).beam([x * 0.992, 0, z * 0.99], [x * 0.992, top[i] - 1, z * 0.99], 1.0, 1.0); });
      // cubiertas en voladizo de los dos laterales, con cerchas por encima y focos en el borde
      for (const s of [-1, 1]) {
        const half = 53, zo = s * (W / 2 + 0.5), zi = s * 42.5, yo = 22.6, yi = 25.0;
        const p = (x: number, z: number, y: number): P3 => [x, y, z], flip = (a: P3, b: P3, c_: P3, d: P3) => (s > 0 ? m.quad(a, b, c_, d) : m.quad(a, d, c_, b));
        m.color(WASH.roof); flip(p(-half, zo, yo + 0.5), p(half, zo, yo + 0.5), p(half, zi, yi + 0.4), p(-half, zi, yi + 0.4));
        m.color(LIT.roofUnder); flip(p(-half, zo, yo), p(-half, zi, yi), p(half, zi, yi), p(half, zo, yo));
        m.color(WASH.blue); flip(p(-half, zi, yi - 0.5), p(-half, zi, yi + 0.7), p(half, zi, yi + 0.7), p(half, zi, yi - 0.5));
        flip(p(-half, zo, yo - 0.4), p(half, zo, yo - 0.4), p(half, zo, yo + 0.9), p(-half, zo, yo + 0.9));
        for (let k = 0; k <= 10; k++) {
          const x = -half + (2 * half * k) / 10;
          m.color(WASH.roof).beam([x, yo + 0.6, zo * 0.995], [x, yi + 3.4, s * (W / 2 - 9)], 0.55).beam([x, yi + 3.4, s * (W / 2 - 9)], [x, yi + 0.6, zi], 0.45);
          m.color(WASH.concrete).beam([x, 15, zo * 0.985], [x, yo + 0.4, zo * 0.985], 0.8);
          if (k < 10) m.color(LAMP).box(x + half / 10, yi - 0.9, zi - s * 0.1, 6.2, 0.5, 0.7);
        }
      }
      // videomarcador en un fondo y torres de focos en las cuatro esquinas de los fondos
      m.color(LIT.board).box(L / 2 - 6, 21.2, 0, 1.2, 7, 17); m.color(WASH.concrete).box(L / 2 - 5.6, 14, -6, 0.8, 7.2, 0.8).box(L / 2 - 5.6, 14, 6, 0.8, 7.2, 0.8);
      m.color("#3f7fe0").box(L / 2 - 6.7, 22, 0, 0.2, 5.4, 15);
    }, TURN);
  },
});

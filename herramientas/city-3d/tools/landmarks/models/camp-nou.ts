import { band, oval, pitch, stands } from "../arena";
import { monument } from "../landmark";
import type { P2 } from "../model";

const RED = "#a8324f", BLUE = "#2f4f94", GOLD = "#e3b23c", WHITE = "#e9e4da", E = 2.7, TURN = (69 * Math.PI) / 180;

export default monument({
  lat: 41.38088, lon: 2.12282, size: 400,
  mask: [oval(240, 236, 2, 32)],
  build(m) {
    m.at(0, 0, 0, () => {
      m.color("#d9d2c4").prism(oval(228, 190, E), 0, 0.5);
      pitch(m, 1.2);
      const seat = (from: number) => (i: number) => (i % 32 === from || i % 32 === from + 1 ? GOLD : Math.floor(i / 4) % 2 ? RED : BLUE);
      stands(m, [
        { inner: [122, 86], outer: [156, 122], low: 2, high: 13, color: seat(50) },
        { inner: [152, 118], outer: [186, 152], low: 18, high: 31, color: seat(15) },
        { inner: [180, 146], outer: [214, 178], low: 36, high: 52, color: seat(50) },
      ], E);
      // Open galleries behind slender columns, floor over floor.
      const n = 64, ring = (w: number): P2[] => oval(214 + w, 176 + w, E, n);
      m.color("#c9c2b4").loft([{ ring: ring(-5), y: 0 }, { ring: ring(-5), y: 54 }], { top: false });
      for (let y = 7; y < 50; y += 7.5) {
        band(m, ring(3), y, ring(3), y + 1.6, () => WHITE);
        band(m, ring(3), y + 1.6, ring(-5), y + 1.6, () => "#d8d1c3");
        band(m, ring(-5), y, ring(3), y, () => "#a9a294");
      }
      ring(2).forEach(([x, z], i) => m.color(WHITE).beam([x, 0, z], [x, 52, z], i % 2 ? 0.9 : 1.6));
      // The new roof: a white ring of spokes over the seats.
      const out = ring(6), inn = oval(136, 98, E, n);
      band(m, out, 52, out, 56, () => WHITE);
      band(m, out, 56, inn, 60, (i) => (i % 2 ? "#eeeae2" : "#e2ddd2"));
      band(m, inn, 60, inn, 58, () => "#cfc9bd");
      band(m, inn, 58, out, 53, () => "#c4beb2");
    }, TURN);
  },
});

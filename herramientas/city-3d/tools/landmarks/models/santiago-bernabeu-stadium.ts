import { band, oval, pitch, stands } from "../arena";
import { monument } from "../landmark";
import { rect, type P2 } from "../model";

const STEEL = ["#c3c8cc", "#aeb5ba", "#d0d4d7", "#b8bfc4"], E = 4.2;

export default monument({
  lat: 40.45304, lon: -3.6882, size: 400,
  mask: [rect(236, 222)],
  build(m) {
    // The long side of the pitch runs from north to south.
    m.at(0, 0, -1, () => {
      m.color("#cfcac0").prism(oval(238, 214, 6), 0, 0.5);
      pitch(m, 1.2);
      const seat = (i: number) => (i % 16 === 3 || i % 16 === 4 ? "#3f5fa8" : i % 2 ? "#e6eaf2" : "#d5dbe8");
      stands(m, [
        { inner: [124, 86], outer: [156, 118], low: 2, high: 13, color: seat },
        { inner: [152, 114], outer: [178, 142], low: 17, high: 30, color: seat },
        { inner: [172, 136], outer: [200, 166], low: 34, high: 50, color: seat },
      ], E);
      // The new skin: bands of steel that ripple around it and catch the light.
      const n = 128, rows = 13, skin = (k: number): [P2[], number] => {
        const t = k / rows, y = 5 + t * 51;
        return [oval(208 + 14 * Math.sin(t * 2.6), 176 + 14 * Math.sin(t * 2.6), E, n).map(([x, z], i): P2 => { const w = 1 + 0.018 * Math.sin((i / n) * Math.PI * 10 + t * 5); return [x * w, z * w]; }), y];
      };
      for (let k = 0; k < rows; k++) {
        const [a, ya] = skin(k), [b, yb] = skin(k + 1);
        band(m, a, ya, b, yb - 0.9, (i) => STEEL[(Math.floor(i / 5) + k * 3) % 4]);
        band(m, b, yb - 0.9, b, yb, () => "glass");
      }
      m.color("#8b9196").loft([{ ring: oval(202, 170, E), y: 0 }, { ring: oval(202, 170, E), y: 5.5 }], { top: false });
      // Roof, open over the pitch.
      const [edge, top] = skin(rows), hole = oval(118, 80, 7, n), mid = oval(166, 128, 5, n);
      band(m, edge, top, mid, top + 4, (i) => (i % 4 < 2 ? "#dfe2e4" : "#d3d7da"));
      band(m, mid, top + 4, hole, top + 1, (i) => (i % 4 < 2 ? "#e8eaeb" : "#dcdfe1"));
      band(m, hole, top + 1, hole, top - 3, () => "#aab0b5");
      band(m, hole, top - 3, edge, top - 3, () => "#a4aaaf");
    }, Math.PI / 2 + 0.07);
  },
});

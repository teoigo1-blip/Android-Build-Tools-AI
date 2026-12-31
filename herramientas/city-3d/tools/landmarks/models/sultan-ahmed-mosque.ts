import { bay, domeProfile, drum, minaret, pane, sector, sides, straight } from "../europe";
import { monument } from "../landmark";
import { circle, rect, type Model, type P2 } from "../model";

const STONE = "#d8d3c7", PALE = "#e5e1d6", SHADE = "#c3beb2", LEAD = "#95a1ac", DARK = "#838f9b", GOLD = "#d9b250", DEEP = "#6f6b66";
/** It faces Mecca, 43 degrees south of the east: here along x. */
const TURN = (43.2 * Math.PI) / 180;

/** Small dome on a low drum, as those that cover the porticoes. */
function cupola(m: Model, x: number, y: number, z: number, r: number, h = r * 0.62) {
  m.at(x, y, z, () => {
    sector(m.color(STONE), [[r, 0], [r, 0.7]], 8, 0, Math.PI * 2);
    sector(m.color(LEAD), domeProfile(r + 0.15, h, 0.7, 3), 8, 0, Math.PI * 2);
  });
}
const finial = (m: Model, y: number, s: number) => m.color(GOLD).lathe(0, y, 0, [[0.4 * s, 0], [0.7 * s, 0.7 * s], [0.25 * s, 1.3 * s], [0.5 * s, 1.8 * s], [0.1 * s, 2.3 * s], [0, 4 * s]], 6);

export default monument({
  lat: 41.0052515, lon: 28.9768792, size: 600,
  mask: [([[-86, -35.5], [33, -35.5], [33, 35.5], [-86, 35.5]] as P2[]).map(([x, z]): P2 => [x * Math.cos(TURN) - z * Math.sin(TURN), x * Math.sin(TURN) + z * Math.cos(TURN)])],
  build(m) {
    m.at(0, 0, 0, () => {
      // Prayer hall: three rows of windows.
      sides(m, 0.7, 0, 53.8, 56.4, (w, side) => {
        m.color(STONE).quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, 17.4, 0], [-w / 2, 17.4, 0]);
        for (let i = 0; i < 9; i++) {
          const x = (i - 4) * (w / 9.6);
          for (const s of [-1.05, 1.05]) pane(m, x + s, 12.6, 0.1, 1.1, 3.2, true);
          // The galleries hide the rest on the flanks.
          if (side % 2 === 0) continue;
          m.color(PALE).quad([x - 1.2, 1.4, 0.06], [x + 1.2, 1.4, 0.06], [x + 1.2, 5.2, 0.06], [x - 1.2, 5.2, 0.06]);
          pane(m, x, 1.8, 0.12, 1.7, 3);
          pane(m, x, 7.2, 0.1, 1.7, 3.8, true);
        }
        m.color(PALE).box(0, 16.6, 0.1, w + 0.6, 0.9, 0.9);
      });
      m.color(LEAD).at(0.7, 0, 0, () => m.loft([{ ring: rect(54, 56.6), y: 17.4 }, { ring: rect(46, 48), y: 19 }]));

      // Galleries of two storeys along both flanks, with their arches.
      m.mirror("z", () => {
        const line = straight(0.7, 32.4);
        for (let i = 0; i < 11; i++) {
          const a = -22.1 + i * 4.02;
          bay(m, line, a, a + 4.02, 0, 5, { w: 3, top: 4.3, depth: 0.6, steps: 2, shape: "pointed", fill: DEEP }, STONE, PALE);
          bay(m, line, a, a + 4.02, 5, 9.4, { w: 2.9, sill: 5.9, top: 8.7, depth: 0.6, steps: 2, shape: "pointed", fill: "glass" }, STONE, PALE);
        }
        for (const x of [-21.4, 22.8]) m.color(STONE).quad([x, 0, x < 0 ? 28.2 : 32.4], [x, 0, x < 0 ? 32.4 : 28.2], [x, 9.4, x < 0 ? 32.4 : 28.2], [x, 9.4, x < 0 ? 28.2 : 32.4]);
        m.color(LEAD).quad([-21.8, 9.4, 32.9], [23.2, 9.4, 32.9], [23.2, 11.4, 28.2], [-21.8, 11.4, 28.2]);
      });

      // The four great arches climb in steps to the foot of the dome.
      m.around(4, (k) => {
        const out = k % 2 ? 28 : 26.6;
        m.at(0, 0, 15.2, () => {
          m.color(STONE);
          m.box(0, 18, 0, out * 2 - 1, 5, 2.6);
          for (const [w, y, h] of [[24.6, 23, 2.3], [21.6, 25.3, 2.2], [18.6, 27.5, 2.2]]) m.box(0, y, 0, w * 2, h, 2.5);
          m.color(LEAD);
          for (const [w, n, y] of [[out - 0.5, 24.6, 23], [24.6, 21.6, 25.3], [21.6, 18.6, 27.5]]) for (const s of [1, -1]) m.flat(rect(w - n, 2.9).map(([x, z]): P2 => [x + (s * (w + n)) / 2, z]), y + 0.2);
        });
        // A half dome on each side, with three smaller ones around it.
        m.at(0, 0, 15.6, () => {
          drum(m, 19.4, 11, 2.7, 14, STONE, { from: 0, arc: Math.PI, fins: 0, round: false });
          m.color(LEAD);
          sector(m, [[11.6, 22], ...domeProfile(11.2, 6.9, 22.4, 5)], 16, 0, Math.PI);
          for (const a of [0.14, 0.5, 0.86]) m.at(Math.cos(a * Math.PI) * 10, 0, Math.sin(a * Math.PI) * 7.9, () => {
            const from = (a - 0.5) * Math.PI;
            drum(m, 17.6, 4.5, 1.8, 7, STONE, { from, arc: Math.PI, fins: 0, round: false });
            m.color(LEAD);
            sector(m, [[4.9, 19.3], ...domeProfile(4.7, 3.2, 19.5, 3)], 9, from, Math.PI);
          });
        });
      });
      m.color(STONE).box(0, 18, 0, 31, 11.8, 31);
      m.color(LEAD).loft([{ ring: rect(32, 32), y: 29.7 }, { ring: rect(27, 27), y: 31 }]);

      // Turrets that weigh on the corners of the arches, and domes over the corners of the hall.
      for (const x of [-15.4, 15.4]) for (const z of [-15.4, 15.4]) m.at(x, 0, z, () => {
        m.color(STONE).lathe(0, 18, 0, [[3, 0], [3, 14]], 8, Math.PI / 8);
        m.color(PALE).lathe(0, 31.4, 0, [[3, 0], [3.4, 0.5], [3.4, 0.9]], 8, Math.PI / 8);
        m.around(8, () => pane(m, 0, 26.6, 3 * Math.cos(Math.PI / 8) + 0.05, 0.9, 3.2, true));
        m.color(LEAD).lathe(0, 32.2, 0, domeProfile(3.3, 2.9, 0, 4), 12);
        finial(m, 35, 0.55);
      });
      for (const x of [-20.6, 21.6]) for (const z of [-22.6, 22.6]) m.at(x, 0, z, () => {
        m.color(STONE).lathe(0, 17.4, 0, [[4, 0], [4, 2.4]], 12);
        m.around(12, () => pane(m, 0, 17.9, 3.92, 0.9, 1.6));
        m.color(LEAD).lathe(0, 19.8, 0, [[4.3, 0], ...domeProfile(4.1, 3.3, 0.3, 4)], 14);
        finial(m, 23.3, 0.55);
      });

      // The dome.
      drum(m, 30.6, 12.9, 3.6, 24, STONE, { fins: 1.1, cap: LEAD });
      const ribs = (r: number, y: number, dent = 0.975) => ({ y, ring: Array.from({ length: 48 }, (_, i): P2 => { const a = (i / 48) * Math.PI * 2, f = r * (i % 2 ? 1 : dent); return [Math.cos(a) * f, Math.sin(a) * f]; }) });
      m.color(LEAD).loft([ribs(13.6, 34, 1), ribs(13.4, 34.5, 1), ...domeProfile(12.7, 9, 34.6, 7).slice(0, -1).map(([r, y]) => ribs(r, y))]);
      m.color(DARK).dome(0, 43.1, 0, 2.9, 0.8, 16, 2);
      finial(m, 43.7, 1.15);

      // Courtyard: a wall with two rows of windows, and inside it a portico under thirty small domes.
      const X0 = -83, X1 = -27.4, Z = 32.6;
      for (const [x, z, w, turn] of [[(X0 + X1) / 2, Z, X1 - X0, 0], [(X0 + X1) / 2, -Z, X1 - X0, Math.PI], [X0, 0, Z * 2, Math.PI / 2]]) m.at(x, 0, z, () => {
        m.color(STONE).quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, 9.6, 0], [-w / 2, 9.6, 0]);
        const n = Math.round(w / 6.7);
        for (let i = 0; i < n * 2; i++) {
          const s = -w / 2 + (w * (i + 0.5)) / (n * 2);
          if (Math.abs(s) < 5) continue;
          pane(m, s, 1.6, 0.06, 1.5, 2.8);
          pane(m, s, 5.8, 0.06, 1.3, 2.2);
        }
        m.color(PALE).box(0, 9, 0, w, 0.7, 0.7);
        // Gates in the middle of the three sides.
        const h = turn === Math.PI / 2 ? 14.5 : 12;
        m.color(PALE).box(0, 0, 0.4, 8.6, h, 3);
        m.color(LEAD).box(0, h, 0.4, 9.2, 0.5, 3.6);
        pane(m, 0, 0.2, 1.96, 4.6, h * 0.72, true, SHADE);
        pane(m, 0, 0.2, 2.02, 2.6, 4.6, true, DEEP);
      }, turn);
      m.color(LEAD);
      const inner: P2[] = [[-74, -23.4], [-35.6, -23.4], [-35.6, 23.4], [-74, 23.4]];
      m.flat([[X0, -Z], [X1, -Z], [X1, Z], [X0, Z]], 9.7, [inner]);
      for (const [x, z, w, turn, n] of [[-54.8, -23.4, 38.4, 0, 6], [-54.8, 23.4, 38.4, Math.PI, 6], [-74, 0, 46.8, -Math.PI / 2, 7], [-35.6, 0, 46.8, Math.PI / 2, 7]]) m.at(x, 0, z, () => {
        for (let i = 0; i < n; i++) bay(m, straight(0, 0), -w / 2 + (w * i) / n, -w / 2 + (w * (i + 1)) / n, 0, 9.7, { w: (w / n) * 0.84, top: 7.6, depth: 0.8, steps: 4, shape: "pointed", fill: SHADE }, PALE, STONE);
      }, turn);
      for (let i = 0; i < 9; i++) for (const z of [-28, 28]) cupola(m, -78.4 + i * 5.92, 9.7, z, 2.45);
      for (let i = 1; i < 8; i++) for (const x of [-78.4, -31.4]) {
        const mid = i === 4;
        cupola(m, x, mid ? 11 : 9.7, -28 + i * 7, mid ? 3 : 2.6, mid ? 2.6 : 1.8);
        if (mid) m.color(PALE).box(x, 9.7, 0, 7, 1.6, 6.6);
      }
      // The fountain in the middle.
      m.at(-54.8, 0, 0, () => {
        m.color("#ddd6c6").flat(circle(23, 4, 23, Math.PI / 4).map(([x, z]): P2 => [x * 1.18, z * 1.43]), 0.15);
        m.color(PALE).around(6, () => m.box(2.6, 0, 0, 0.5, 3.8, 0.5));
        m.color(SHADE).cylinder(0, 0, 0, 1.7, 2.4, 6);
        m.color(PALE).lathe(0, 3.8, 0, [[3.1, 0], [3.1, 0.9]], 6);
        m.color(LEAD).lathe(0, 4.7, 0, domeProfile(2.9, 1.8, 0, 3), 12);
      });

      // Six minarets: four with three balconies at the hall, two with two at the far end of the courtyard.
      for (const [x, z, tall] of [[-26.4, -31.2, 1], [28.6, -31, 1], [28.8, 31.2, 1], [-26.2, 31.4, 1], [-82, -31.6, 0], [-82.2, 31.4, 0]]) m.at(x, 0, z, () => {
        m.color(STONE).box(0, 0, 0, 5, tall ? 13 : 10, 5);
        m.loft([{ ring: circle(3.53, 4, 3.53, Math.PI / 4), y: tall ? 13 : 10 }, { ring: circle(2.2, 4, 2.2, Math.PI / 4), y: tall ? 16 : 13 }]);
        minaret(m, { r: 1.95, y: 11, balconies: tall ? [27.5, 37, 45.5] : [26, 35.5], eaves: tall ? 52 : 43, top: tall ? 63 : 53, wall: STONE, trim: PALE, lead: LEAD });
      });
    }, TURN);
  },
});

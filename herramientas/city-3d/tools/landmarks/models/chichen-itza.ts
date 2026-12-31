import { monument } from "../landmark";
import { rect } from "../model";

const STONE = "#cfc3a7", PALE = "#ddd3ba", DARK = "#a99c80";

export default monument({
  lat: 20.68291, lon: -88.56863, size: 400,
  mask: [[[-34, -34], [34, -34], [34, 34], [-34, 34]]],
  build(m) {
    // Turned some 20° so that at each equinox the corner throws a snake of shadow down the north stairs.
    m.at(0, 0, 0, () => {
      const TIERS = 9, HIGH = 24, step = HIGH / TIERS;
      for (let i = 0; i < TIERS; i++) {
        const w = 55.3 - i * 3.85, y = i * step;
        m.color(i % 2 ? STONE : "#c8bb9e").loft([{ ring: rect(w, w), y }, { ring: rect(w - 1.5, w - 1.5), y: y + step - 0.35 }]);
        m.color(PALE).loft([{ ring: rect(w - 1, w - 1), y: y + step - 0.35 }, { ring: rect(w - 1, w - 1), y: y + step }], { bottom: true });
        // Sunken panels: 52 on each side in all, the years of the Mayan cycle.
        const panels = Math.max(2, 7 - Math.floor(i * 0.6));
        m.color(DARK).around(4, () => {
          for (const side of [-1, 1]) for (let k = 0; k < panels; k++) {
            const from = 6.4, z = side * (from + ((w / 2 - 1.6 - from) * (k + 0.5)) / panels), wide = ((w / 2 - 1.6 - from) / panels) * 0.55;
            const lean = 0.75 / (step - 0.35), x = (y0: number) => w / 2 - y0 * lean + 0.07;
            m.quad([x(0.6), y + 0.6, z + wide / 2], [x(0.6), y + 0.6, z - wide / 2], [x(1.7), y + 1.7, z - wide / 2], [x(1.7), y + 1.7, z + wide / 2]);
          }
        });
      }
      m.around(4, (side) => {
        // 91 steps a side, drawn as 30.
        const run = 32.5, top = 11.4, n = 30;
        m.color(PALE);
        for (let i = 0; i < n; i++) {
          const x = run - ((run - top) * i) / n, y = (HIGH * (i + 1)) / n, next = x - (run - top) / n;
          m.quad([x, y - HIGH / n, 4.4], [x, y - HIGH / n, -4.4], [x, y, -4.4], [x, y, 4.4]);
          m.quad([x, y, 4.4], [x, y, -4.4], [next, y, -4.4], [next, y, 4.4]);
        }
        m.color(STONE);
        for (const z of [-5, 5]) {
          const a = z - 0.6, b = z + 0.6;
          m.quad([run + 0.7, 0.8, b], [run + 0.7, 0.8, a], [top, HIGH + 0.6, a], [top, HIGH + 0.6, b]);
          m.quad([run + 0.7, 0, b], [run + 0.7, 0, a], [run + 0.7, 0.8, a], [run + 0.7, 0.8, b]);
          m.tri([run + 0.7, 0, b], [top, 0, b], [top, HIGH + 0.6, b]);
          m.tri([run + 0.7, 0, a], [top, HIGH + 0.6, a], [top, 0, a]);
          // Heads of the feathered serpent at the foot of the north stairs.
          if (side === 3) m.color(PALE).box(run + 1.8, 0, z, 2.6, 1.5, 1.5).color(STONE);
        }
      });
      m.color(PALE).box(0, HIGH, 0, 17, 0.6, 17);
      m.at(0, HIGH + 0.6, 0, () => {
        m.color(STONE).box(0, 0, 0, 13.4, 5.2, 15.4);
        m.color(PALE).box(0, 3.1, 0, 14, 0.5, 16).box(0, 5.2, 0, 14.2, 0.7, 16.2);
        m.color("#4e463a");
        for (const z of [-2.6, 0, 2.6]) m.box(0, 0, z, 13.7, 2.7, 1.7);
        m.box(0, 0, 0, 1.8, 2.7, 15.7);
        m.color(PALE);
        for (const z of [-7, -4, -1.3, 1.3, 4, 7]) m.box(6.2, 5.9, z, 0.5, 1.1, 0.8).box(-6.2, 5.9, z, 0.5, 1.1, 0.8);
      });
    }, -0.32);
  },
});

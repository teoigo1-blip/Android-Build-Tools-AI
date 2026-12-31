import { courses } from "../asia";
import { monument } from "../landmark";

export default monument({
  lat: 29.97251, lon: 31.12826, size: 600,
  mask: [[[-54, -54], [54, -54], [54, 54], [-54, 54]], [[-108, 76], [26, 76], [26, 122], [-108, 122]]],
  build(m) {
    m.color("#d9ccb0").box(0, 0, 0, 110, 0.4, 112);
    // The lower quarter still wears red granite; above it, bare limestone.
    courses(m, 0, 0, [104, 106], 66.5, { from: 0.4, top: 15, n: 9, parts: 6, rough: 0.45, seed: 3, colors: ["#bb9880", "#c1a087", "#b49179"] });
    courses(m, 0, 0, [101, 103], 66.2, { from: 15, top: 61.5, n: 28, parts: 5, rough: 0.5, seed: 9 });
    // The breach that a sultan opened in the north face.
    m.color("#9c8560");
    m.at(-2, 0, 0, () => m.loft([{ ring: [[-3, -45], [3, -45], [3, -36], [-3, -36]], y: 10 }, { ring: [[-2, -25], [2, -25], [2, -18], [-2, -18]], y: 34 }]));
    // Pyramids of the queens: one was finished, the other two are in steps.
    courses(m, 4, 98.8, [44, 44], 28.4, { top: 24.5, n: 14, rough: 0.6, seed: 13 });
    for (const [x, seed] of [[-43.5, 17], [-88.8, 29]]) {
      for (let i = 0; i < 4; i++) {
        const w = 32 - i * 7.4;
        courses(m, x, 98.6, [w, w], 48, { from: i * 5.2, top: (i + 1) * 5.2 - (i === 3 ? 1.6 : 0), n: 3, rough: 0.35, seed: seed + i });
      }
    }
  },
});

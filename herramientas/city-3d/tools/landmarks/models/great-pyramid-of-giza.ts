import { courses, facade } from "../asia";
import { monument } from "../landmark";

export default monument({
  lat: 29.97917, lon: 31.13422, size: 600,
  mask: [[[-120, -120], [120, -120], [120, 120], [-120, 120]], [[164, 6], [221, 6], [221, 172], [164, 172]]],
  build(m) {
    // It lost its casing and its top: 138.5 of the 146.6 m are left, and a small platform.
    courses(m, 0, 0, [230.3, 230.3], 146.6, { top: 138.5, n: 58, parts: 5, rough: 0.55 });
    // Paved court and what is left of the smooth casing at its foot.
    m.color("#d9ccb0").box(0, 0, 0, 243, 0.5, 243);
    m.color("#e6dcc4");
    for (const [x, w] of [[-20, 40], [34, 22]]) m.at(x, 0.5, -115.6, () => m.loft([{ ring: [[-w / 2, -1.6], [w / 2, -1.6], [w / 2, 2], [-w / 2, 2]], y: 0 }, { ring: [[-w / 2, -0.5], [w / 2, -0.5], [w / 2, 2], [-w / 2, 2]], y: 1.5 }]));
    // The way in, on the north face, under its great gabled stones.
    m.at(-7.3, 0, -101, () => {
      m.color("#c4ac82").box(0, 12, 1, 13, 10, 9);
      facade(m, [[-6.5, 12], [6.5, 12], [6.5, 22], [-6.5, 22]], [{ ring: [[4, 14], [4, 17], [0, 20.6], [-4, 17], [-4, 14]], depth: 0.6, color: "#6d5b41" }], "#cfb98f", 3.6);
    }, Math.PI);
    // Pyramids of the queens, in ruins.
    const ruin = { n: 9, parts: 4, rough: 1.1 };
    courses(m, 192.6, 33.8, [48, 48], 30.5, { ...ruin, top: 16, seed: 11 });
    courses(m, 192.8, 92.3, [48, 48], 30, { ...ruin, top: 15, seed: 23 });
    courses(m, 191.8, 144, [46.5, 46.5], 29.6, { ...ruin, top: 20, n: 11, seed: 37 });
    m.color("#d6c39c").box(189.6, 0, 170, 20, 4.2, 10);
  },
});

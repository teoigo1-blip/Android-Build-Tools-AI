import { monument } from "../landmark";
import { circle } from "../model";

const STONE = "#d9d1c0", GOLD = "#e2b13f", BRONZE = "#6f7d6c";
export default monument({
  lat: 19.42698, lon: -99.16771, size: 250, face: 60,
  mask: [circle(26, 16)],
  build(m) {
    m.color("#9dbd78").prism(circle(30, 48), 0, 0.5);
    m.color("#cfc6b4");
    for (let i = 0; i < 9; i++) m.lathe(0, 0.5 + i * 0.42, 0, [[21 - i * 0.75, 0], [21 - i * 0.75, 0.42]], 40);
    m.color(STONE).lathe(0, 4.3, 0, [[10.5, 0], [10.5, 1], [9.4, 1.2], [9.4, 5.6], [10, 6], [10, 6.7]], 4, Math.PI / 4);
    // Law, Justice, War and Peace sit at the corners.
    m.around(4, () => {
      m.color(STONE).box(10.6, 4.3, 0, 3.4, 2.6, 3.4);
      m.color(BRONZE).lathe(10.6, 6.9, 0, [[1.3, 0], [1.35, 1.2], [0.8, 2.4], [0.35, 2.9], [0.5, 3.5], [0, 4]], 9);
    }, Math.PI / 4);
    m.around(4, () => m.color("#f1ede2").lathe(7.2, 4.4, 0, [[0.9, 0], [0.7, 2.4], [0.3, 3], [0.4, 3.6], [0, 4]], 8));
    m.color(STONE).lathe(0, 11, 0, [[4.4, 0], [4.4, 2.6], [3.4, 3], [2.2, 3.6], [2, 5], [1.75, 21.6], [2.1, 22], [2.9, 23.4], [2.9, 24.2]], 24);
    m.color("#c3b9a5");
    for (let k = 0; k < 4; k++) m.lathe(0, 17 + k * 4, 0, [[2.15, 0], [2.15, 0.7]], 24);
    m.around(16, () => m.box(2.02, 15.8, 0, 0.18, 16, 0.3));
    m.color(STONE).lathe(0, 35.2, 0, [[3, 0], [3, 0.8], [1.6, 1], [1.4, 3]], 20);
    // Winged Victory, with a laurel in one hand and a broken chain in the other. She looks to the city centre.
    m.at(0, 38.2, 0, () => {
      m.color(GOLD).lathe(0, 0, 0, [[0.9, 0], [1.15, 0.8], [0.85, 2.6], [0.72, 3.4], [0.95, 4.4], [0.7, 5.2], [0.28, 5.5], [0.5, 6], [0.42, 6.6], [0, 7]], 14);
      m.tube([[0.2, 5, 0.8], [0.8, 6, 1.6], [1, 7.2, 1.9]], 0.24, 6).tube([[0.2, 5, -0.8], [0.7, 4.3, -1.6], [1.2, 4, -2]], 0.24, 6);
      m.lathe(1, 7.2, 1.9, [[0.5, 0], [0.5, 0.25]], 8);
      m.mirror("z", () => {
        const feather = (tip: [number, number], root: number) => { m.tri([-0.4, root, 0.4], [-0.8, tip[1], tip[0]], [-0.4, root - 1.3, 0.5]).tri([-0.75, root, 0.4], [-0.75, root - 1.3, 0.5], [-0.95, tip[1], tip[0]]); };
        for (let i = 0; i < 7; i++) feather([1.9 + i * 0.36 - i * i * 0.04, 8.4 - i * 0.95], 5.6 - i * 0.3);
      });
    }, -0.65, 1.15);
  },
});

import { monument } from "../landmark";
import { rect, type P2, type P3 } from "../model";
import { bumps, terrain, wood } from "../terrain";

const SOAP = "#e3ddd0", FOLD = "#d3ccbd", ROCK = "#8d8576";
const HILL = 92;
const REACH = 199;
/** The east side falls as a wall of bare rock. */
function height(x: number, z: number) {
  const a = Math.atan2(z, x), r = Math.hypot(x, z), low = 9 + bumps(x, z, 75, 1) * 6 + bumps(x, z, 24, 4) * 1.5;
  const rough = 1 + 0.1 * bumps(Math.cos(a) * 3, Math.sin(a) * 3, 1, 3) * Math.min(1, r / 60);
  const far = (r / rough / (1 - 0.3 * Math.max(0, Math.cos(a)) * Math.min(1, r / 50)) - 21) / 135;
  return far <= 0 ? HILL : low + (HILL - low) * Math.max(0, 1 - far ** 0.62) ** 1.1;
}

export default monument({
  lat: -22.95192, lon: -43.21046, size: 400, face: 100,
  mask: [rect(REACH * 2, REACH * 2)],
  build(m) {
    // Corcovado, much lower than in life, with the forest of Tijuca up to the terrace.
    terrain(m, REACH, 7, height, (x, y, z, steep) => {
      if (y > 14 && steep > 0.22 && Math.cos(Math.atan2(z, x)) > 0.3 + 0.4 * bumps(x, z, 24, 2)) return bumps(x, z, 13, 5) > 0 ? ROCK : "#958c7c";
      return bumps(x, z, 26, 8) > 0 ? "#6a965f" : "#74a066";
    });
    wood(m, 8.6, REACH, height, (x, z) => Math.hypot(x, z) > 27 && !(x > 12 && height(x, z) > 16 && Math.abs(z) < x * 1.5) && bumps(x, z, 30, 6) > -0.6, 3.7);
    // The terrace where everyone opens their arms, and its stairs to the west.
    m.color("#cfc5b2").at(2, 0, 0, () => m.prism([[-22, -9], [14, -10], [20, -5], [20, 5], [14, 10], [-22, 9]], HILL - 6, HILL + 0.6));
    m.color("#efe9dc");
    for (const z of [-9.4, 9.4]) m.box(-4, HILL + 0.6, z, 36, 1.1, 0.5);
    for (let i = 0; i < 9; i++) m.box(-22 - i * 1.6, HILL - 6, 0, 1.7, 6 - i * 0.65, 7);

    // Somewhat bigger than in life, as on every postcard.
    m.at(0, HILL + 0.6, 0, () => {
      m.color("#5d564c").box(0, 0, 0, 9, 1.4, 9);
      m.color("#8f8676").lathe(0, 1.4, 0, [[4.6, 0], [4.3, 5.8], [4.7, 5.9], [4.7, 6.6]], 8, Math.PI / 8);
      m.at(0, 8, 0, () => {
        const robe: [y: number, deep: number, wide: number][] = [[0, 2.7, 3.2], [3, 2.5, 3], [8, 2.35, 2.9], [13, 2.3, 2.95], [17, 2.2, 3.1], [20, 2.1, 3.4], [22.4, 1.9, 3.7], [24, 1.5, 3], [24.9, 0.9, 1.1], [25.8, 0.85, 0.9]];
        m.color(SOAP).loft(robe.map(([y, d, w]) => ({
          y, ring: Array.from({ length: 40 }, (_, i): P2 => {
            const a = (i / 40) * Math.PI * 2, fold = 1 + Math.max(0, 0.075 - y * 0.003) * Math.sin(a * 10);
            return [Math.cos(a) * d * fold, Math.sin(a) * w * fold];
          }),
        })), { top: false });
        m.color(FOLD);
        for (const z of [-1.7, -0.6, 0.6, 1.7]) m.beam([2.55, 0.4, z], [2.25, 16, z * 0.7], 0.42);
        m.beam([2.3, 15.5, -2.6], [2.35, 21.5, 1.2], 0.6).beam([2.35, 13.6, -2.4], [2.4, 19, 2.4], 0.5);
        // Head, bent a little towards the city.
        m.color(SOAP).lathe(0.35, 25.4, 0, [[0.8, 0], [1.25, 0.9], [1.35, 2.1], [1.15, 3.3], [0.6, 4], [0, 4.2]], 14);
        m.color(FOLD).lathe(-0.25, 25.1, 0, [[1.2, 0], [1.5, 1], [1.5, 2.6], [1, 3.9], [0, 4.4]], 12);
        m.beam([1.5, 25.6, 0], [1.75, 26.6, 0], 0.7);
        // Arms: 28 metres from hand to hand, with wide sleeves that hang open.
        m.mirror("z", () => {
          m.color(SOAP);
          const cut = (z: number, y: number, h: number, d: number): P3[] => [[-d, y - h, z], [d, y - h, z], [d * 1.05, y + h * 0.2, z], [0, y + h * 0.75, z], [-d * 1.05, y + h * 0.2, z]];
          const steps = [cut(2, 21.3, 2.5, 1.9), cut(5, 21.7, 2.1, 1.65), cut(8.5, 22, 1.8, 1.4), cut(11.2, 22.2, 1.75, 1.3)];
          for (let i = 1; i < steps.length; i++) for (let k = 0; k < 5; k++) { const n = (k + 1) % 5; m.quad(steps[i - 1][n], steps[i][n], steps[i][k], steps[i - 1][k]); }
          const end = steps[3];
          m.color(FOLD);
          for (let k = 1; k < 4; k++) m.tri(end[0], end[k], end[k + 1]);
          m.color(SOAP).tube([[0, 22.3, 11], [0.05, 22.4, 12.3]], 0.62, 8).box(0.1, 22, 13.1, 0.55, 0.75, 1.9);
        });
      });
    }, 0, 1.6);
  },
});

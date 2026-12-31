import { monument } from "../landmark";
import { circle, rect, type Model, type P2 } from "../model";
import { block, middle, on, sides } from "../plan";
/** Outlines from OpenStreetMap, © its contributors and under the ODbL, in metres from the origin below. */
import plan from "../outlines/prambanan.json";

const STONE = "#8b857b", PALE = "#a39c90", DARK = "#736d64", FLOOR = "#b5ad9d", DOOR = "#2f2b28";

/** The small bells that stand in rows on every terrace of a roof. */
const ratna = (m: Model, x: number, y: number, z: number, r: number) => m.lathe(x, y, z, [[r, 0], [r * 1.05, r * 0.9], [r * 0.45, r * 1.7], [0, r * 2.9]], 5);

/** Temple on a stepped plan. The outline gives its plinth and `high` is the tip of the roof. */
function temple(m: Model, outline: P2[], high: number, doors: number[], tiers = 5) {
  const [cx, cz] = middle(outline), scaled = (k: number): P2[] => outline.map(([x, z]) => [(x - cx) * k, (z - cz) * k]);
  const wide = Math.max(...outline.map(([x]) => Math.abs(x - cx)));
  m.at(cx, 0.4, cz, () => {
    const h = high - 0.4;
    // Plinth with a gallery behind a balustrade.
    m.color(DARK).loft([{ ring: scaled(1), y: 0 }, { ring: scaled(0.97), y: h * 0.02 }, { ring: scaled(0.94), y: h * 0.07 }, { ring: scaled(0.97), y: h * 0.09 }]);
    for (const [a, b] of sides(scaled(0.93))) on(m, [a, b], h * 0.09, (l) => { if (l > 1) block(m.color(PALE), 0, 0, -0.3, l, h * 0.025, 0.6); });
    // Body with a band half way up.
    m.color(STONE).loft([{ ring: scaled(0.68), y: h * 0.09 }, { ring: scaled(0.63), y: h * 0.12 }, { ring: scaled(0.61), y: h * 0.22 }, { ring: scaled(0.65), y: h * 0.23 }, { ring: scaled(0.61), y: h * 0.24 }, { ring: scaled(0.61), y: h * 0.345 }, { ring: scaled(0.7), y: h * 0.375 }]);
    // Roof: each terrace smaller than the last, with a bell on every corner.
    let y = h * 0.375;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, k = 0.62 * (1 - t) ** 0.85 + 0.03, step = (h * 0.44) / tiers;
      m.color(i % 2 ? PALE : STONE).loft([{ ring: scaled(k), y }, { ring: scaled(k * 0.94), y: y + step * 0.75 }, { ring: scaled(k * 1.04), y: y + step }]);
      m.color(PALE);
      const corners = outline.length > 8 ? scaled(k * 1.02) : [...scaled(k * 1.02), ...sides(scaled(k * 1.02)).map(([a, b]): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])];
      corners.forEach(([x, z], j) => { if (outline.length < 20 || j % 2 === i % 2) ratna(m, x, y - 0.1, z, wide * 0.055 * (1.15 - t * 0.5)); });
      y += step;
    }
    m.color(PALE).lathe(0, y - 0.2, 0, [[wide * 0.17, 0], [wide * 0.19, h * 0.03], [wide * 0.13, h * 0.08], [wide * 0.05, h * 0.11], [0, h * 0.185 + 0.2]], 8);
    // Porches and stairs.
    for (const turn of doors) m.at(0, 0, 0, () => {
      block(m.color(STONE), wide * 0.66, h * 0.09, 0, wide * 0.3, h * 0.2, wide * 0.34);
      m.at(wide * 0.66, h * 0.29, 0, () => m.color(PALE).pyramid(0, 0, 0, wide * 0.34, wide * 0.38, h * 0.09));
      m.color(DOOR).quad([wide * 0.815, h * 0.09, wide * 0.08], [wide * 0.815, h * 0.09, -wide * 0.08], [wide * 0.815, h * 0.21, -wide * 0.08], [wide * 0.815, h * 0.21, wide * 0.08]);
      const foot = wide * 1.12, top = wide * 0.86, half = wide * 0.13, up = h * 0.092;
      for (let s = 0; s < 6; s++) block(m.color(s % 2 ? FLOOR : PALE), (foot + top) / 2 - ((foot - top) * (s - 5)) / 12 - (foot - top) / 2 + (foot - top) * 0.04, 0, 0, ((foot - top) * (6 - s)) / 6 + 0.4, (up * (s + 1)) / 6, half * 2);
    }, turn);
  });
}

export default monument({
  lat: -7.752, lon: 110.49122, size: 250, face: 90,
  mask: [plan.court as P2[], ...(plan.shrines as P2[]).map(([x, z]) => rect(7.6, 7.6).map(([a, b]): P2 => [a + x, b + z]))],
  build(m) {
    const court = plan.court as P2[], E = 0, S = Math.PI / 2, W = Math.PI, N = -Math.PI / 2;
    m.color(FLOOR).prism(court, 0, 0.4);
    // The elevation data has a bump where the temples are. These points under the floor make the court stand over it.
    for (const [x, z] of [...(["shiva", "vishnu", "brahma", "nandi"] as const).map((name) => middle(plan[name] as P2[])), [22, 0]]) { for (const r of [0, 9]) m.flat(circle(r + 0.5, 6).map(([a, b]): P2 => [a + x, b + z]), 0); }
    // Wall around the court, with a gate on each side.
    for (const [a, b] of [[[-42.8, -52.8], [69.4, -53.8]], [[69.4, -53.8], [69.5, 56.6]], [[69.5, 56.6], [-41.7, 57.8]], [[-41.7, 57.8], [-42.8, -52.8]]] as [P2, P2][]) on(m, [b, a], 0.4, (l) => {
      for (const s of [-1, 1]) block(m.color(STONE), (s * (l / 2 + 3)) / 2, 0, -0.6, l / 2 - 3, 2.2, 1.2);
      for (const s of [-1, 1]) { block(m.color(PALE), s * 3.2, 0, -0.6, 1.8, 4.2, 2.2); m.pyramid(s * 3.2, 4.2, -0.6, 2, 2.4, 1.6); }
    });
    temple(m, plan.shiva as P2[], 47, [E, S, W, N]);
    temple(m, plan.vishnu as P2[], 33, [E]);
    temple(m, plan.brahma as P2[], 33, [E]);
    // The temples of the three mounts look back at the gods. Their heights are estimates.
    for (const name of ["nandi", "angsa", "garuda"] as const) temple(m, plan[name] as P2[], name === "nandi" ? 25 : 22, [W], 4);
    for (const name of ["apitNorth", "apitSouth"] as const) temple(m, plan[name] as P2[], 14, [name === "apitNorth" ? S : N], 3);
  },
  // Most of the 224 shrines around the court are still heaps of stones.
  more: [{ mask: [], long: true, build(m) {
    (plan.shrines as P2[]).forEach(([x, z], i) => m.at(x, 0, z, () => {
      block(m.color(DARK), 0, -1, 0, 6.4, 1.9, 6.4);
      const n = 2 + (i % 3);
      for (let k = 0; k < n; k++) { const a = i * 2.4 + k * 2.1; block(m.color(k % 2 ? STONE : PALE), Math.cos(a) * 1.5, 0.8, Math.sin(a) * 1.5, 1.7 + (k % 2), 0.7 + ((i + k) % 4) * 0.45, 1.6); }
      if (i % 5 === 0) m.color(STONE).loft([{ ring: circle(2.6, 6), y: 0.8 }, { ring: circle(1.4, 6), y: 2.6 }]);
    }, (i % 4) * 0.05));
  } }],
});

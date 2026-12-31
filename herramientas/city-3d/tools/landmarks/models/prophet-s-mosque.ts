import { monument } from "../landmark";
import { circle, rect, type Model, type P2 } from "../model";
import { block, box, door, middle, on, sides, square } from "../plan";
/** Outlines from OpenStreetMap, © its contributors and under the ODbL, in metres from the origin below. */
import plan from "../outlines/prophet-s-mosque.json";

const STONE = "#d3c6b6", GRANITE = "#a89a8f", WHITE = "#f4f1ea", ROOF = "#e6e1d8", LEAD = "#a5abab", DARK = "#5b4a3f", GREEN = "#2f8a5b", GOLD = "#c9a24a", FLOOR = "#efece6", SAND = "#cdbba0";
/** Height of the walls. The published ones are those of the minarets; this one and the domes are estimates. */
const H = 13, OLD = 10.5;
const outline = plan.mosque as P2[], courts = [plan.court1, plan.court2].map((r) => square(r as P2[]));
/** Where the old prayer hall of the south begins. */
const SOUTH = 88;

/** Balcony with its brackets around a shaft. */
const balcony = (m: Model, y: number, r: number, wide: number, n = 8) => m.color(WHITE).lathe(0, y, 0, [[r, -wide], [r + wide, 0], [r + wide, 1.3], [r + wide - 0.3, 1.3], [r + wide - 0.3, 0.2], [r, 0.2]], n, Math.PI / 8);
function crescent(m: Model, y: number, h: number) {
  m.color(GOLD).lathe(0, y, 0, [[0.5, 0], [0.9, h * 0.14], [0.25, h * 0.28], [0.55, h * 0.42], [0.15, h * 0.55], [0, h]], 6);
}
/** The six of the last expansion are 104 m tall, and the four around the older mosque about 70. */
function minaret(m: Model, x: number, z: number, high: number) {
  m.at(x, 0, z, () => {
    const k = high / 104, w = 5.6 * (0.55 + 0.45 * k);
    m.color(STONE).prism(rect(w, w), 0.2, 27 * k);
    for (const side of sides(rect(w, w))) on(m, side, 0, () => { door(m, 0, w * 0.5, 7 * k, WHITE, 16 * k); m.at(0, 0, 0.05, () => door(m, 0, w * 0.3, 5.4 * k, DARK, 16.4 * k)); });
    m.color(WHITE).loft([{ ring: rect(w, w), y: 26 * k }, { ring: rect(w + 2.4, w + 2.4), y: 28 * k }, { ring: rect(w + 2.4, w + 2.4), y: 29.4 * k }]);
    const oct = (r: number) => circle(r, 8, r, Math.PI / 8);
    m.color(STONE).loft([{ ring: oct(w * 0.5), y: 28 * k }, { ring: oct(w * 0.46), y: 53 * k }], { top: false });
    for (let y = 33; y < 50; y += 6) m.color(GRANITE).loft([{ ring: oct(w * 0.5), y: y * k }, { ring: oct(w * 0.5), y: (y + 1.2) * k }]);
    balcony(m, 54 * k, w * 0.46, 1.4 * k + 0.2);
    m.color(WHITE).cylinder(0, 54 * k, 0, w * 0.38, 20 * k, 12, w * 0.35);
    for (let y = 60; y < 72; y += 6) m.color(SAND).cylinder(0, y * k, 0, w * 0.4, 0.9 * k, 12);
    balcony(m, 75 * k, w * 0.35, 1.2 * k + 0.2);
    // Open lantern of columns under the last cone.
    m.color(WHITE).around(8, () => block(m, w * 0.28, 75 * k, 0, 0.45, 8 * k, 0.45));
    m.color(WHITE).lathe(0, 83 * k, 0, [[w * 0.34, 0], [w * 0.42, 1 * k], [w * 0.3, 1.4 * k], [w * 0.3, 4 * k], [w * 0.36, 6 * k], [w * 0.2, 9 * k], [0.3, 12 * k]], 10);
    crescent(m, 94 * k, 10 * k);
  });
}
/** One of the 27 domes that slide over the roof to open the hall below, on its square of 18 m. */
function slidingDome(m: Model, x: number, z: number) {
  m.at(x, H, z, () => {
    m.color(WHITE).box(0, 0, 0, 18, 1.5, 18);
    m.color(LEAD).loft([{ ring: rect(18.6, 18.6), y: 1.5 }, { ring: rect(16.6, 16.6), y: 2 }]);
    m.color(WHITE).cylinder(0, 2, 0, 7.8, 1.6, 16);
    m.color(SAND).dome(0, 3.6, 0, 7.4, 6.4, 16, 5);
    crescent(m, 9.8, 2.6);
  });
}
/** Umbrella that shades the courts: a white star over a slim column. */
function umbrella(m: Model, x: number, z: number, w: number, d: number) {
  m.at(x, 0.4, z, () => {
    m.color(FLOOR).cylinder(0, 0, 0, 0.8, 2, 8); m.color(WHITE).cylinder(0, 2, 0, 0.45, 9.5, 6);
    // The cloth hangs from its edges down to the column, like an upturned bell.
    m.loft([{ ring: rect(1, 1), y: 10 }, { ring: rect(w * 0.45, d * 0.45), y: 12.4 }, { ring: rect(w, d), y: 14.2 }], { top: false });
    m.color(ROOF).loft([{ ring: rect(w, d), y: 14.21 }, { ring: rect(w * 0.45, d * 0.45), y: 12.9 }, { ring: rect(1, 1), y: 12.2 }], { top: false });
    m.color(GOLD).cylinder(0, 12, 0, 0.3, 3.4, 5, 0.05);
  });
}
function hall(m: Model) {
  // Only some of the walls reach down: the elevation data still has the building in it, and has the ground at the height of its roof.
  for (const [a, b] of sides(outline)) {
    const deep = !HIGH.some(([x0, z0, x1, z1]) => [a, b].some(([x, z]) => x >= x0 && x <= x1 && z >= z0 && z <= z1));
    on(m, [a, b], 0, (l) => {
      const h = Math.min(a[1], b[1]) >= SOUTH - 1 && Math.max(a[0], b[0]) < 46 && Math.min(a[0], b[0]) > -51 ? OLD : H;
      m.color(GRANITE).quad([-l / 2, deep ? 0 : 0.2, 0], [l / 2, deep ? 0 : 0.2, 0], [l / 2, 0.6, 0], [-l / 2, 0.6, 0]);
      m.quad([-l / 2, 0.6, 0], [l / 2, 0.6, 0], [l / 2, 2.4, 0], [-l / 2, 2.4, 0]);
      m.color(STONE).quad([-l / 2, 2.4, 0], [l / 2, 2.4, 0], [l / 2, h, 0], [-l / 2, h, 0]);
      if (l < 7) return;
      const n = Math.max(1, Math.floor(l / 8.5));
      for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * l; door(m, x, 4.6, 8.6, WHITE, 0.6); m.at(0, 0, 0.06, () => { door(m, x, 3.4, 7.4, i % 3 === 1 ? DARK : "glass", 0.7); }); }
      block(m.color(WHITE), 0, h - 0.6, 0, l, 1.7, 0.6);
    });
  }
  const old = ([x, z]: P2) => z >= SOUTH && x < 46 && x > -52, first = outline.findIndex(old);
  const main = outline.flatMap((p, i): P2[] => (i === first ? [[-50.6, SOUTH], [44.4, SOUTH]] : old(p) ? [] : [p]));
  m.color(ROOF).flat(main, H, courts);
  m.color(ROOF).flat([[-50.7, SOUTH], [44, SOUTH], [44, 144.2], [-50.7, 144.2]], OLD);
  // The step down to the old hall.
  m.color(STONE).quad([-50.7, OLD, SOUTH], [44, OLD, SOUTH], [44, H, SOUTH], [-50.7, H, SOUTH]);
  for (const court of courts) {
    m.color(FLOOR).flat(court, 0.4);
    for (const [a, b] of sides(court)) on(m, [b, a], 0.4, (l) => {
      const n = Math.round(l / 6);
      m.color(WHITE).arcade(l, H - 0.4 + 1, 0.8, Array.from({ length: n }, (_, i) => ({ x: ((i + 0.5) / n - 0.5) * l, w: 4.6, h: 9 })));
      m.color(DARK).quad([-l / 2, 0, -2.4], [l / 2, 0, -2.4], [l / 2, 11, -2.4], [-l / 2, 11, -2.4]);
    });
    const { x, z, w, d } = box(court);
    for (let i = 0; i < 3; i++) for (const k of [-1, 1]) umbrella(m, x + ((i - 1) * w) / 3, z + (k * d) / 4, w / 3 - 0.6, d / 2 - 0.6);
  }
  // The sliding domes, in groups of three.
  for (const x of [-153.5, -128.5, -103.8]) for (const z of [-91, -41, 14, 65]) slidingDome(m, x, z);
  for (const x of [95.5, 121, 146]) for (const z of [-91, -40, 16, 67]) slidingDome(m, x, z);
  for (const x of [-28, -3.5, 21]) slidingDome(m, x, -91);
}
/** The Ottoman prayer hall under its rows of lead domes, with the tomb of the Prophet at its south-east corner. */
function ottoman(m: Model) {
  const [gx, gz] = middle(plan.green as P2[]), [wx, wz] = middle(plan.white as P2[]);
  for (let i = 0; i < 15; i++) for (let k = 0; k < 9; k++) {
    const x = -47.5 + i * 6.2, z = SOUTH + 3.4 + k * 6.15;
    if (Math.hypot(x - gx, z - gz) < 14 || Math.hypot(x - wx, z - wz) < 8.5) continue;
    m.color(LEAD).lathe(x, OLD, z, [[2.8, 0], [2.7, 0.8], [1.8, 2.3], [0, 2.9]], 7);
  }
  m.at(gx, OLD, gz, () => {
    m.color(WHITE).box(0, 0, 0, 19, 2.4, 19);
    m.color(GREEN).cylinder(0, 2.4, 0, 8.2, 4, 16);
    m.around(16, () => m.color("glass").quad([8.24, 3.4, 0.6], [8.24, 3.4, -0.6], [8.24, 5.4, -0.6], [8.24, 5.4, 0.6]), Math.PI / 16);
    m.color(GREEN).lathe(0, 6.4, 0, [[8.5, 0], [8.3, 1.8], [7.3, 4.6], [5.2, 7.2], [2.6, 9], [0.5, 10]], 24);
    crescent(m, 16.2, 4.2);
  });
  m.at(wx, OLD, wz, () => { m.color(WHITE).cylinder(0, 0, 0, 5.2, 3, 12); m.color("#c9cdca").dome(0, 3, 0, 5, 5, 16, 5); crescent(m, 7.8, 2.6); });
}
/** Stretches where the elevation data is higher than the floor, on the north and on the west. */
const HIGH: [number, number, number, number][] = [[-125, -148, 80, -130], [-210, -5, -190, 45]];

export default monument({
  lat: 24.46864, lon: 39.61116, size: 600, face: 180,
  mask: [outline],
  build(m) {
    hall(m);
    ottoman(m);
    // King Fahd's gate, between its two minarets.
    m.at(-2.4, 0, -140, () => {
      m.color(STONE).prism(rect(56, 13), 0.2, 19);
      for (const turn of [Math.PI]) m.at(0, 0, 0, () => m.at(0, 0, 6.5, () => { for (let i = -2; i <= 2; i++) { door(m, i * 10, 7.6, 14, WHITE, 0.6); m.at(0, 0, 0.06, () => door(m, i * 10, 6, 12, DARK, 0.6)); } }), turn);
      m.color(WHITE).loft([{ ring: rect(56, 13), y: 18.4 }, { ring: rect(57.4, 14.4), y: 19 }, { ring: rect(57.4, 14.4), y: 20.2 }]);
      for (let i = -3; i <= 3; i++) { m.color(WHITE).cylinder(i * 7.4, 20.2, 0, 3, 1.2, 10); m.color(SAND).dome(i * 7.4, 21.4, 0, 2.8, 2.8, 10, 4); }
    });
    for (const [x, z] of [[-193.4, 74.2], [193.6, 76], [-192.5, -120.8], [193.7, -122], [32.3, -132], [-32.3, -133]]) minaret(m, x, z, 104);
    for (const [x, z] of [[-46.1, -30.3], [43.2, -30.1], [39.6, 135.9], [-40.4, 137]]) minaret(m, x, z, 70);
  },
});

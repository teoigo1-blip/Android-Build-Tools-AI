import { monument } from "../landmark";
import { exact, circle, type Model, type P2, type P3 } from "../model";
import { block, inset, near, on, sides } from "../plan";
/** Outlines from OpenStreetMap, © its contributors and under the ODbL, in metres from the origin below. */
import plan from "../outlines/potala-palace.json";

const WHITE = "#f1ece1", RED = "#8e2f2a", FRIEZE = "#5e2320", YELLOW = "#dba33f", GOLD = "#dfae3c", ROOF = "#c9b99c", STONE = "#cfc5b2", GLASS = "glass";

/**
 * A battered block on the hillside. Only the points of the front, south of `front`, touch the ground, so the block
 * takes its height from the foot of its façade and its back goes into the hill.
 */
function massif(m: Model, r: P2[], h: number, front: number, { wall = WHITE, from = 0, lean = 0.07, first = 5, frieze = 2.4 } = {}) {
  const top = inset(r, (h - from) * lean), walls = sides(r), upper = sides(top);
  // `inset` drops the shortest walls: without the same corners there is no batter.
  const same = walls.length === upper.length;
  walls.forEach(([a, b], i) => {
    const [d, c] = same ? upper[i] : [a, b], foot = (p: P2) => (from ? from : p[1] > front ? 0 : 0.2);
    const l = exact(Math.hypot(b[0] - a[0], b[1] - a[1])), out = (b[0] - a[0]) / (l || 1), rows = Math.floor((h - from - first - frieze - 1) / 4.6);
    /** A point of the wall: from `a` to `b`, at a height, a little outwards. */
    const at = (t: number, y: number, off = 0): P3 => {
      const k = (y - from) / (h - from), px = (a[0] + (b[0] - a[0]) * t) * (1 - k) + (d[0] + (c[0] - d[0]) * t) * k, pz = (a[1] + (b[1] - a[1]) * t) * (1 - k) + (d[1] + (c[1] - d[1]) * t) * k;
      return [px - ((b[1] - a[1]) / (l || 1)) * off, y, pz + out * off];
    };
    m.color(wall).quad([a[0], foot(a), a[1]], [b[0], foot(b), b[1]], [c[0], h - frieze, c[1]], [d[0], h - frieze, d[1]]);
    m.color(FRIEZE).quad([d[0], h - frieze, d[1]], [c[0], h - frieze, c[1]], [c[0], h, c[1]], [d[0], h, d[1]]);
    // Rows of windows, larger towards the top. Nobody sees those that look to the hill.
    if (l < 5 || out < -0.4) return;
    const n = Math.max(1, Math.floor(l / 4));
    m.color(GLASS);
    for (let row = 0; row < rows; row++) for (let j = 0; j < n; j++) {
      const y = from + first + row * 4.6, t = (j + 0.5) / n, w = (0.55 + 0.25 * (row / rows)) / l, tall = 1.7 + 0.9 * (row / rows);
      m.quad(at(t - w * 1.15, y, 0.08), at(t + w * 1.15, y, 0.08), at(t + w, y + tall, 0.08), at(t - w, y + tall, 0.08));
    }
  });
  m.color(ROOF).flat(top, h);
  for (const [a, b] of upper) on(m, [a, b], h, (l) => { if (l > 1) block(m.color(wall), 0, 0, -0.5, l, 1, 1); });
}
/** A golden roof on its low red walls. */
function golden(m: Model, x: number, y: number, z: number, w: number, d: number, turn = 0) {
  m.at(x, y, z, () => {
    block(m.color(RED), 0, 0, 0, w, 2.6, d);
    const eave: P2[] = [[-w / 2 - 1.4, -d / 2 - 1.4], [w / 2 + 1.4, -d / 2 - 1.4], [w / 2 + 1.4, d / 2 + 1.4], [-w / 2 - 1.4, d / 2 + 1.4]];
    m.color(GOLD).loft([{ ring: eave, y: 2.5 }, { ring: eave, y: 2.8 }, { ring: eave.map(([a, b]): P2 => [a * 0.72, b * 0.62]), y: 4 }]);
    m.gable(0, 4, 0, (w + 2.8) * 0.72, (d + 2.8) * 0.62, 2.4);
    for (const s of [-1, 0, 1]) m.lathe(s * w * 0.3, 6.2, 0, [[0.35, 0], [0.5, 0.5], [0.15, 0.9], [0, 1.7]], 6);
  }, turn);
}
function centre(m: Model) {
  const r = plan.centre as P2[];
  massif(m, r, 17, 5, { frieze: 0.01 });
  // The Red Palace stands on the white base.
  const red: P2[] = [[-27, 17], [35.5, 8.8], [38, -58], [-14, -55], [-29, -42]];
  massif(m, red, 47, 99, { wall: RED, from: 17, first: 2.5, frieze: 3.4 });
  // Its middle, with a column of large windows and balconies.
  on(m, [[-4.5, 15.2], [12.5, 12.9]], 17, () => {
    for (let k = 0; k < 6; k++) { m.color(GLASS).box(0, 2.6 + k * 4.2, -0.9 - k * 0.3, 7.4, 2.5, 1.6); m.color(YELLOW).box(0, 5.2 + k * 4.2, -0.8 - k * 0.3, 8.6, 0.6, 2.2); }
  });
  for (const [x, z, w, d] of [[-14, -4, 12, 8], [3, -8, 13, 9], [21, -10, 12, 8], [-13, -28, 11, 8], [6, -32, 14, 9], [24, -34, 11, 8]]) golden(m, x, 47, z, w, d, -0.13);
  // Banners of victory on the corners of the roof.
  for (const [x, z] of [[-23, 13], [32, 6], [33, -52], [-22, -40]]) m.color(GOLD).cylinder(x, 47.8, z, 0.8, 3.2, 8).lathe(x, 51, z, [[1, 0], [0, 1.3]], 8);
}
function white(m: Model) {
  massif(m, plan.white as P2[], 50, -20);
  // Yellow lodge at the side of the Red Palace, and the private rooms of the Dalai Lama on the roof.
  massif(m, [[42, 6], [52, 5.6], [52, -6], [42, -6]], 37, 99, { wall: YELLOW, from: 0.5, first: 24 });
  for (const [x, z, w, d] of [[62, -12, 22, 13], [92, -14, 24, 14], [78, -40, 40, 12]]) { block(m.color(RED), x, 50, z, w, 4, d); block(m.color(ROOF), x, 54, z, w + 1.2, 0.7, d + 1.2); }
}
function court(m: Model) {
  massif(m, plan.court as P2[], 25, -20);
}
function east(m: Model) {
  massif(m, plan.east as P2[], 17, -45);
  const tower = circle(6.5, 14).map(([x, z]): P2 => [x + 236.5, z - 38.6]);
  massif(m, tower, 19, 99);
}
function west(m: Model) {
  massif(m, plan.west as P2[], 41, 28);
}
function link(m: Model) {
  massif(m, plan.link as P2[], 31, 10);
  block(m.color(RED), -50, 31, 0, 12, 4, 14);
}
/** The great ramps, which zigzag up the hill between white walls. */
function stairs(m: Model) {
  const solid = [plan.white, plan.centre, plan.court, plan.link, plan.west] as P2[][];
  for (const line of plan.stairs as P2[][]) for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5));
    const at = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let k = 0; k < n; k++) {
      if (solid.some((r) => near(at((k + 0.5) / n), r, 1))) continue;
      on(m, [at(k / n), at((k + 1) / n)], 0, (l) => {
        block(m.color(k % 2 ? STONE : ROOF), 0, -4, 0, l + 0.2, 5, 6);
        for (const s of [-1, 1]) { block(m.color(WHITE), 0, -6, s * 3.4, l + 0.6, 9.4, 1); block(m.color(FRIEZE), 0, 3.4, s * 3.4, l + 0.6, 0.6, 1.2); }
      });
    }
  }
}

export default monument({
  lat: 29.65778, lon: 91.11694, size: 600, face: 180,
  mask: [plan.all as P2[]],
  build: centre,
  more: [...[white, court, east, west, link].map((build) => ({ mask: [plan.all as P2[]], build })), { mask: [], long: true, build: stairs }],
});

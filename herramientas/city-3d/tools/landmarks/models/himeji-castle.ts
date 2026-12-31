import { monument, type Monument } from "../landmark";
import { rect, type Model, type P2 } from "../model";
import { block, box, inset, on, sides } from "../plan";
/** Outlines from OpenStreetMap, © its contributors and under the ODbL, in metres from the origin below. */
import plan from "../outlines/himeji-castle.json";

const PLASTER = "#f4f1ea", TILE = "#8d959c", RIDGE = "#c9ced1", STONE = "#a79f8f", GLASS = "glass";
const keep = plan.keep as P2[];

/** Stone base with the curve of a fan, from the outline on the ground up. */
function base(m: Model, r: P2[], h: number, lean: number) {
  m.color(STONE).loft([[0, 0], [0.3, 0.45], [0.65, 0.82], [1, 1]].map(([t, k]) => ({ ring: inset(r, lean * k + 0.001), y: h * t })));
}
/** Skirt of roof between a storey and the one over it. */
function skirt(m: Model, y: number, w: number, d: number, over: number, [iw, id]: [number, number], rise: number) {
  const out = rect(w + over * 2, d + over * 2);
  m.color(PLASTER).loft([{ ring: rect(w, d), y: y - 0.5 }, { ring: out, y }], { top: false });
  m.color(TILE).loft([{ ring: out, y }, { ring: out, y: y + 0.3 }, { ring: rect(iw, id), y: y + 0.3 + rise }]);
}
/** Roof with two white gables over a skirt, the crown of every building of the castle. Its ridge runs along x. */
function crown(m: Model, y: number, w: number, d: number, over: number, h: number) {
  const run = (d / 2 + over) * 0.42, iw = w + (over - run) * 2, id = d + (over - run) * 2, low = h * 0.34;
  skirt(m, y, w, d, over, [iw, id], low);
  gable(m, y + 0.3 + low, iw, id + 0.4, h - low - 0.3);
}
/** Pitched roof with plaster under its ends. */
function gable(m: Model, y: number, w: number, d: number, h: number) {
  m.color(TILE).gable(0, y, 0, w, d, h);
  m.color(PLASTER);
  for (const s of [0, Math.PI]) m.at(0, y, 0, () => m.tri([w / 2 + 0.05, 0.1, d * 0.38], [w / 2 + 0.05, 0.1, -d * 0.38], [w / 2 + 0.05, h * 0.78, 0]), s);
  m.color(RIDGE).box(0, y + h - 0.25, 0, w + 0.2, 0.5, 0.5);
}
/** Rows of windows with bars on the four sides of a storey. */
function windows(m: Model, y: number, w: number, d: number, h = 1.3) {
  for (const [a, b] of sides(rect(w, d))) on(m, [a, b], y, (l) => {
    const n = Math.max(1, Math.floor(l / 3));
    m.color(GLASS);
    for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * (l - 1); m.quad([x - 0.65, 0, 0.05], [x + 0.65, 0, 0.05], [x + 0.65, h, 0.05], [x - 0.65, h, 0.05]); }
  });
}
type Storey = [w: number, d: number, foot: number, eave: number];
/** A tower of storeys, each with its roof, and the last one crowned. */
function storeys(m: Model, all: Storey[], over: number, top: number) {
  all.forEach(([w, d, foot, eave], i) => {
    m.color(PLASTER).prism(rect(w, d), foot, eave);
    windows(m, foot + (eave - foot) * 0.42, w, d);
    const next = all[i + 1];
    if (next) skirt(m, eave, w, d, over, [next[0], next[1]], next[2] - eave - 0.3 + 0.4);
    else crown(m, eave, w, d, over, top - eave - 0.25);
  });
}

/** The main keep: 46.4 m with its base of about 15, five roofs on the outside. */
function main(m: Model) {
  const { turn, x, z } = box(keep);
  base(m, keep, 14.9, 2);
  m.at(x, 0, z, () => {
    storeys(m, [[26, 20.6, 14.9, 19.6], [24, 18.4, 20.9, 25.2], [19.4, 14.4, 27, 31], [16.4, 12, 32.3, 35.8], [13.4, 9.8, 37.2, 40.9]], 2, 46.4);
    // Big gables to the east and the west over the second roof, pairs of small ones on the third, and a low one on the fourth.
    gable(m, 25.4, 26.6, 13, 6.4);
    const cross = (px: number, y: number, long: number, wide: number, h: number) => m.at(px, 0, 0, () => gable(m, y, long, wide, h), Math.PI / 2);
    for (const px of [-4.6, 4.6]) cross(px, 31.2, 17.6, 5.4, 3);
    cross(0, 19.8, 23.6, 9, 3);
    cross(0, 36, 15.2, 5.4, 2);
    // The two fish of the ridge.
    for (const s of [0, Math.PI]) m.at(0, 0, 0, () => m.color(RIDGE).box(5.3, 46.1, 0, 0.7, 0.9, 0.5).pyramid(5.5, 47, 0, 0.5, 0.4, 0.9), s);
  }, turn);
}
/** Three smaller keeps, joined by galleries around a court. */
function small(m: Model) {
  const r = plan.ring as P2[];
  m.color(STONE).loft([{ ring: r, y: 0 }, { ring: inset(r, 0.6), y: 7 }]);
  const wall = inset(r, 0.7), out = inset(r, -0.7), top = inset(r, 1.7);
  m.color(PLASTER).prism(wall, 7, 13);
  m.color(TILE).loft([{ ring: out, y: 12.8 }, { ring: out, y: 13.1 }, { ring: top, y: 14.6 }]);
  for (const side of sides(wall)) on(m, side, 10, (l) => { m.color(GLASS); for (let i = 0, n = Math.floor(l / 3.4); i < n; i++) { const x = ((i + 0.5) / n - 0.5) * l; m.quad([x - 0.55, 0, 0.05], [x + 0.55, 0, 0.05], [x + 0.55, 1.2, 0.05], [x - 0.55, 1.2, 0.05]); } });
  const { turn } = box(keep);
  const tower = (x: number, z: number, w: number, d: number, high: number, spin = 0) => m.at(x, 0, z, () => {
    m.color(STONE).loft([{ ring: rect(w + 2.4, d + 2.4), y: 0 }, { ring: rect(w, d), y: 7 }]);
    storeys(m, [[w, d, 7, 12.6], [w - 1.6, d - 1.6, 13.6, 17.2], [w - 4, d - 4, 18.6, high - 4]], 1.3, high);
  }, turn + spin);
  tower(-28, -23, 13, 11.6, 27.5);
  tower(-28, -5, 11, 10, 24, Math.PI / 2);
  tower(8, -21, 10, 9, 24);
}
/** Turret or gate: white walls under a roof with gables. */
function turret(r: P2[]): Monument["build"] {
  return (m) => {
    const b = box(r), long = b.w >= b.d, w = Math.max(b.w, b.d), d = Math.min(b.w, b.d), simple = Math.abs(w * d) < areaOf(r) * 1.35;
    if (!simple) {
      m.color(STONE).loft([{ ring: r, y: 0 }, { ring: r, y: 1 }], { top: false });
      m.color(PLASTER).prism(r, 1, 4.4);
      m.color(TILE).loft([{ ring: inset(r, -0.8), y: 4.3 }, { ring: inset(r, -0.8), y: 4.6 }, { ring: inset(r, 1.8), y: 6.6 }]);
      return;
    }
    m.at(b.x, 0, b.z, () => {
      m.color(STONE).loft([{ ring: rect(w - 1, d - 1), y: 0 }, { ring: rect(w - 1, d - 1), y: 1 }], { top: false });
      m.color(PLASTER).prism(rect(w - 1, d - 1), 1, 4.6);
      windows(m, 2.4, w - 1, d - 1, 1);
      crown(m, 4.6, w - 1, d - 1, 1, Math.min(4, d * 0.5));
    }, b.turn + (long ? 0 : Math.PI / 2));
  };
}
const areaOf = (r: P2[]) => Math.abs(r.reduce((s, [x, z], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * z; }, 0) / 2);
/** White walls with a cap of tiles, which go up and down with the hill. */
function walls(m: Model) {
  for (const line of plan.walls as P2[][]) for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
    const at = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let k = 0; k < n; k++) on(m, [at(k / n), at((k + 1) / n)], 0, (l) => {
      block(m.color(PLASTER), 0, -2.5, 0, l + 0.1, 4.7, 0.6);
      m.color(TILE).gable(0, 2.1, 0, l + 0.1, 1.5, 0.6);
    });
  }
}

export default monument({
  lat: 34.83933, lon: 134.69402, size: 250, face: 185,
  mask: [keep],
  build: main,
  more: [
    { mask: [plan.ring as P2[], plan.east as P2[]], build: small },
    ...(plan.turrets as P2[][]).map((r) => ({ mask: [r], build: turret(r) })),
    { mask: [], long: true, build: walls },
  ],
});

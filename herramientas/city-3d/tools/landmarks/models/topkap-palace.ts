import { monument } from "../landmark";
import { circle, rect, type Model, type P2 } from "../model";
import { block, box, door, eaves, hip, inset, near, on, rampart, sides, square, windows } from "../plan";
/** Outlines from OpenStreetMap, © its contributors and under the ODbL, in metres from the origin below. */
import plan from "../outlines/topkap-palace.json";

/*
 * No measured heights were found for the palace: those here are estimates. The Tower of Justice, 45 m in some
 * guides, is the tallest.
 */
const WALL = "#e8dfcf", STONE = "#cdbfa8", BAND = "#b5937a", LEAD = "#8b959b", PALE = "#a6afb3", WHITE = "#f3efe6", DARK = "#4a4038", TILE = "#4f8a9b", GOLD = "#c9a24a", BASE = "#b9aa92";
type Name = Exclude<keyof typeof plan, "haremCourts">;
const ring = (name: Name) => plan[name] as P2[], courts = plan.haremCourts as P2[][];

const alem = (m: Model, y: number, h = 1.6) => m.color(GOLD).lathe(0, y, 0, [[0.22, 0], [0.3, h * 0.4], [0, h]], 5);
/** Lead dome on a low drum. */
function cupola(m: Model, x: number, y: number, z: number, r: number, sides = 10) {
  m.at(x, y, z, () => { m.color(WALL).cylinder(0, 0, 0, r * 1.04, r * 0.3, sides); m.color(LEAD).dome(0, r * 0.3, 0, r, r * 0.75, sides, r > 3 ? 4 : 3); if (r > 3) alem(m, r * 1.02); });
}
/** Walls on a base that follows the slope. */
function body(m: Model, r: P2[], h: number, wall = WALL, lit = true) {
  m.color(BASE).loft([{ ring: r, y: 0 }, { ring: r, y: 0.6 }], { top: false });
  m.color(wall).prism(r, 0.6, h);
  if (lit) { windows(m, r, h - 2.8, 4, 1, 1.6); if (h > 8) windows(m, r, 1.8, 4, 1.1, 2); }
}
const house = (m: Model, r: P2[], h: number, wall = WALL, slopes = true) => { body(m, r, h, wall); if (slopes) hip(m.color(LEAD), r, h, 0.24, 0.8); else eaves(m.color(LEAD), r, h, 1.8, 0.7); };
/** Rows of domes over a building that is nearly a rectangle. */
function domes(m: Model, r: P2[], y: number, nx: number, nz: number) {
  const { x, z, w, d, turn } = box(r), radius = Math.min(w / nx, d / nz) * 0.42;
  m.at(x, y, z, () => { for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) cupola(m, ((i + 0.5) / nx - 0.5) * w, 0, ((k + 0.5) / nz - 0.5) * d, radius); }, turn);
}
/** Portico of pointed arches under wide eaves, along the wall that looks most to a point. */
function portico(m: Model, r: P2[], to: P2, deep = 4, h = 5) {
  const at = ([a, b]: [P2, P2]) => Math.hypot((a[0] + b[0]) / 2 - to[0], (a[1] + b[1]) / 2 - to[1]) - Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.5;
  on(m, sides(r).reduce((p, q) => (at(q) < at(p) ? q : p)), 0, (l) => {
    const n = Math.max(2, Math.round(l / 4));
    m.at(0, 0.3, deep, () => m.color(WHITE).arcade(l, h, 0.5, Array.from({ length: n }, (_, i) => ({ x: ((i + 0.5) / n - 0.5) * l, w: l / n - 0.6, h: h - 0.9 }))));
    m.color(LEAD).quad([-l / 2 - 0.6, h + 0.2, deep + 1.2], [l / 2 + 0.6, h + 0.2, deep + 1.2], [l / 2 + 0.6, h + 1.6, 0], [-l / 2 - 0.6, h + 1.6, 0]);
    m.color(BAND).quad([-l / 2 - 0.6, h + 1.5, 0], [l / 2 + 0.6, h + 1.5, 0], [l / 2 + 0.6, h + 0.1, deep + 1.2], [-l / 2 - 0.6, h + 0.1, deep + 1.2]);
  });
}
/** Kiosk with a dome and wide eaves on columns. */
function kiosk(m: Model, r: P2[], h: number, dome: number, wall = TILE) {
  const { x, z, turn } = box(r), s = square(r), core = inset(s, 3);
  m.color(BASE).loft([{ ring: r, y: 0 }, { ring: r, y: 0.8 }]);
  m.color(WHITE).prism(core, 0.8, h); windows(m, core, 1.8, 3, 1.2, 2.2);
  m.color(wall); for (const side of sides(core)) on(m, side, h - 2.4, (l) => m.quad([-l / 2, 0, 0.05], [l / 2, 0, 0.05], [l / 2, 1.8, 0.05], [-l / 2, 1.8, 0.05]));
  for (const [a, b] of sides(inset(s, 0.6))) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 3.6); for (let i = 0; i < n; i++) m.color(WHITE).cylinder(a[0] + ((b[0] - a[0]) * i) / n, 0.8, a[1] + ((b[1] - a[1]) * i) / n, 0.25, h - 1.8, 5); }
  m.color(LEAD).loft([{ ring: inset(s, -1), y: h - 1 }, { ring: core, y: h + 1 }], { bottom: true });
  m.at(x, h + 1, z, () => { m.color(WHITE).cylinder(0, 0, 0, dome * 1.05, 1.4, 12); m.color(LEAD).dome(0, 1.4, 0, dome, dome * 0.8, 16, 5); alem(m, 1.3 + dome * 0.8, 2.4); }, turn);
}

/** The Gate of Salutation: battlements between two towers with pointed caps. */
function salutation(m: Model) {
  const back: P2[] = [[-79.5, 145.9], [-40, 166.5], [-47.4, 180.1], [-87, 159.6]];
  body(m, back, 7.5);
  eaves(m.color(LEAD), back, 7.5, 4, 2);
  on(m, [[-88.4, 168], [-47.4, 189.5]], 0, (l) => {
    m.color(BASE).at(0, 0, -5, () => m.loft([{ ring: rect(l, 10), y: 0 }, { ring: rect(l, 10), y: 0.6 }], { top: false }));
    m.color(STONE).at(0, 0, -5, () => m.prism(rect(l, 10), 0.6, 10.5));
    const n = Math.round(l / 2);
    for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * l; block(m, x, 10.5, -0.5, 1.1, 1.1, 0.8); m.pyramid(x, 11.6, -0.5, 1.1, 0.8, 0.6); }
    m.at(-2.6, 0.6, 0.05, () => { door(m, 0, 6.4, 8.2, WHITE); m.at(0, 0, 0.06, () => door(m, 0, 4.4, 6.2, DARK)); m.color(TILE).quad([-2.4, 8.5, 0.1], [2.4, 8.5, 0.1], [2.4, 9.6, 0.1], [-2.4, 9.6, 0.1]); });
    for (const x of [-11.6, 6.6]) m.at(x, 0, -0.6, () => {
      m.color(BASE).loft([{ ring: circle(3.7, 8, 3.7, Math.PI / 8), y: 0 }, { ring: circle(3.7, 8, 3.7, Math.PI / 8), y: 0.6 }], { top: false });
      const oct = circle(3.6, 8, 3.6, Math.PI / 8);
      m.color(STONE).prism(oct, 0.6, 15);
      for (const side of sides(oct)) on(m, side, 0, () => { m.color("glass").quad([-0.45, 11.4, 0.05], [0.45, 11.4, 0.05], [0.45, 13.2, 0.05], [-0.45, 13.2, 0.05]); });
      m.color(WHITE).loft([{ ring: oct, y: 14.2 }, { ring: circle(4.3, 8, 4.3, Math.PI / 8), y: 15 }, { ring: circle(4.3, 8, 4.3, Math.PI / 8), y: 16 }]);
      m.color(LEAD).lathe(0, 16, 0, [[4, 0], [0, 8.5]], 8, Math.PI / 8); alem(m, 24.3, 2);
    });
  });
}
/** The kitchens: ten halls in a row, each with its dome, and their chimneys over the slope that goes down to the sea. */
function kitchens(m: Model) {
  const main = square([[73.3, 56], [95.3, 67.2], [16.5, 221.4], [-5.4, 210.2]]);
  house(m, square([[60.2, 53.4], [69.3, 63.2], [-3.2, 202.1], [-13.1, 197.1]]), 6.2);
  body(m, main, 9, WALL);
  m.color(LEAD).loft([{ ring: inset(main, -0.6), y: 9 }, { ring: inset(main, 1.4), y: 9.9 }]);
  const { x, z, w, d, turn } = box(main), long = Math.max(w, d), spin = turn + (w > d ? 0 : Math.PI / 2);
  // Which of the two sides looks to the sea.
  const east = Math.cos(spin + Math.PI / 2) > 0 ? 1 : -1;
  m.at(x, 9.9, z, () => {
    for (let i = 0; i < 10; i++) {
      const u = ((i + 0.5) / 10 - 0.5) * (long - 6);
      cupola(m, u, 0, -east * 5.6, 4.4);
      // Chimneys in pairs, wide below and narrow at the top.
      for (const s of [-1, 1]) m.at(u + s * 3.9, 0, east * 5.4, () => { m.color(WHITE).lathe(0, -0.4, 0, [[2.9, 0], [2.7, 1.8], [1.25, 6.4], [1.15, 10.4]], 8); m.color(LEAD).lathe(0, 10, 0, [[1.45, 0], [0, 2.2]], 8); });
    }
  }, spin);
}
/** The Gate of Felicity, with its canopy over the place of the throne, and the wings beside it. */
function felicity(m: Model) {
  const long = square([[-14, 14.1], [-8.2, 3.1], [77.5, 47.8], [71.7, 58.4]]);
  house(m, long, 7);
  on(m, sides(long).reduce((p, q) => (q[0][0] - q[0][1] + q[1][0] - q[1][1] < p[0][0] - p[0][1] + p[1][0] - p[1][1] ? q : p)), 0, () => {
    m.color(WHITE).box(0, 0.3, 3, 15, 0.4, 9);
    for (const x of [-6.4, -2.6, 2.6, 6.4]) m.color(WHITE).cylinder(x, 0.6, 6.8, 0.4, 5.4, 6);
    m.color(BAND).box(0, 6, 3, 15, 0.7, 9.4);
    m.color(LEAD).loft([{ ring: [[-9, -2], [9, -2], [9, 9.4], [-9, 9.4]], y: 6.6 }, { ring: [[-4.6, -1.2], [4.6, -1.2], [4.6, 7], [-4.6, 7]], y: 8 }]);
    cupola(m, 0, 8, 2.9, 3.7, 12);
    m.at(0, 0.4, 0.2, () => door(m, 0, 3.2, 4.6));
  });
}
/** The council of the viziers under its domes, and the tower from which the sultan watched it. */
function council(m: Model) {
  const r = ring("council"), hall = square(r), t = square(ring("tower")), c = box(t);
  body(m, hall, 9); m.color(LEAD).loft([{ ring: inset(hall, -0.6), y: 9 }, { ring: inset(hall, 1), y: 9.6 }]);
  domes(m, hall, 9.6, box(hall).w > box(hall).d ? 3 : 1, box(hall).w > box(hall).d ? 1 : 3);
  const porch = ring("porch");
  // The gallery outside, open to the court.
  for (const [a, b] of [[porch[6], porch[7]], [porch[7], porch[0]]] as [P2, P2][]) on(m, near([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], hall, 1) ? [b, a] : [a, b], 0.3, (l) => { const n = Math.round(l / 4); m.color(WHITE).arcade(l, 5.4, 0.6, Array.from({ length: n }, (_, i) => ({ x: ((i + 0.5) / n - 0.5) * l, w: l / n - 0.7, h: 4.6 }))); });
  m.color(LEAD).flat(porch, 6.4); m.color(BAND).loft([{ ring: porch, y: 5.6 }, { ring: porch, y: 6.4 }], { top: false, bottom: true });
  m.at(c.x, 0, c.z, () => {
    const s = 8.4;
    m.color(BASE).loft([{ ring: rect(s, s), y: 0 }, { ring: rect(s, s), y: 0.6 }], { top: false });
    m.color(STONE).prism(rect(s, s), 0.6, 21);
    m.color(WHITE).loft([{ ring: rect(s, s), y: 20.4 }, { ring: rect(s + 1.2, s + 1.2), y: 21 }, { ring: rect(s + 1.2, s + 1.2), y: 21.6 }]);
    // The lantern of the 19th century, with tall windows between half columns.
    m.color(WHITE).prism(rect(s - 1, s - 1), 21.6, 30);
    for (const side of sides(rect(s - 1, s - 1))) on(m, side, 0, (l) => { for (const x of [-2.2, 0, 2.2]) door(m, x, 1.3, 5.6, "glass", 22.8); for (const x of [-3.3, -1.1, 1.1, 3.3]) block(m.color(STONE), x, 21.6, 0.1, 0.4, 7.8, 0.4); block(m.color(STONE), 0, 29.4, 0, l + 0.8, 0.8, 1); });
    m.color(LEAD).loft([{ ring: rect(s - 0.2, s - 0.2), y: 30.2 }, { ring: rect(4.6, 4.6), y: 33 }, { ring: rect(3.4, 3.4), y: 34.2 }, { ring: rect(0.2, 0.2), y: 43 }]);
    alem(m, 42.8, 2.4);
  }, c.turn);
}
/** The harem: hundreds of rooms around small courts, which from outside is a sea of domes and chimneys. */
function harem(m: Model) {
  const r = ring("harem"), H = 9;
  m.color(BASE).loft([{ ring: r, y: 0 }, { ring: r, y: 0.6 }], { top: false });
  m.color(WALL).loft([{ ring: r, y: 0.6 }, { ring: r, y: H }], { top: false });
  windows(m, r, H - 2.8, 4, 1, 1.6); windows(m, r, 2, 4, 1, 1.8);
  m.color(PALE).flat(r, H, courts);
  for (const c of courts) {
    m.color(STONE).flat(c, 0.7);
    for (const [a, b] of sides(c)) on(m, [b, a], 0.7, (l) => {
      m.color(WHITE).quad([-l / 2, 0, 0], [l / 2, 0, 0], [l / 2, H - 0.7, 0], [-l / 2, H - 0.7, 0]);
      const n = Math.max(1, Math.round(l / 3.6)); for (let i = 0; i < n; i++) door(m, ((i + 0.5) / n - 0.5) * l, 2.2, 4, DARK);
    });
  }
  // Rooms of different sizes in rows, turned like the palace. A roof stays only where it fits whole.
  const turn = 0.48, cos = Math.cos(turn), sin = Math.sin(turn), step = 8.6;
  const fits = (p: P2, k: number) => [[-k, -k], [k, -k], [k, k], [-k, k], [0, -k], [k, 0], [0, k], [-k, 0]].every(([a, b]) => { const q: P2 = [p[0] + a * cos - b * sin, p[1] + a * sin + b * cos]; return near(q, r, 0) && !courts.some((c) => near(q, c, 0.4)); });
  const [hx, hz]: P2 = [-52, -30];
  for (let i = -12; i <= 12; i++) for (let k = -12; k <= 12; k++) {
    const x = -60 + (i * cos - k * sin) * step, z = -15 + (i * sin + k * cos) * step, kind = Math.abs(i * 5 + k * 3) % 7;
    if (!fits([x, z], 4) || Math.hypot(x - hx, z - hz) < 12) continue;
    m.at(x, H, z, () => {
      if (kind < 4) { m.color(WALL).box(0, 0, 0, 7.6, 1 + (kind % 3) * 0.7, 7.6); m.color(LEAD).dome(0, 1 + (kind % 3) * 0.7, 0, 3.5, 2.7, 10, 3); }
      else { const h = 1.4 + (kind - 4) * 0.8; m.color(WALL).box(0, 0, 0, 8.2, h, 7.8); m.color(LEAD).gable(0, h, 0, 9, 8.6, 2, 4.2); }
      if (kind % 2) { m.color(WHITE).box(3.4, 0, -3.2, 1, 5, 1); m.color(LEAD).pyramid(3.4, 5, -3.2, 1.4, 1.4, 1); }
    }, turn);
  }
  // The hall of the sultan, with the widest dome.
  m.at(hx, H, hz, () => { m.color(WALL).box(0, 0, 0, 16, 4.5, 16); windows(m, rect(16, 16), 1.6, 3, 1.1, 2); m.color(LEAD).loft([{ ring: rect(17, 17), y: 4.5 }, { ring: rect(13, 13), y: 5.4 }]); cupola(m, 0, 5.4, 0, 6.2, 16); }, turn);
}
function library(m: Model) {
  const r = ring("library"), { x, z, turn } = box(r);
  m.color(BASE).loft([{ ring: r, y: 0 }, { ring: r, y: 1.6 }]);
  const inner = inset(r, 0.8); m.color(WHITE).prism(inner, 1.6, 7); windows(m, inner, 2.8, 2.2, 1.1, 2.4);
  m.color(LEAD).loft([{ ring: inset(r, -0.2), y: 7 }, { ring: inset(r, 1.8), y: 7.7 }]);
  m.at(x, 7.4, z, () => { cupola(m, 0, 0, 0, 4, 12); for (const a of [0, 1, 2, 3]) m.at(0, 0, 0, () => cupola(m, 6, -0.4, 0, 2.1, 8), (a * Math.PI) / 2); }, turn);
}
/** The Audience Chamber: one room under a great roof that rests on 22 columns. */
function audience(m: Model) {
  const all = square(ring("audience")), room = inset(all, 5.4);
  m.color(BASE).loft([{ ring: all, y: 0 }, { ring: all, y: 0.8 }]);
  m.color(TILE).prism(room, 0.8, 6.6); windows(m, room, 2, 3.4, 1.4, 2.6);
  for (const [a, b] of sides(inset(all, 1.4))) for (let i = 0; i < 6; i++) m.color(WHITE).cylinder(a[0] + ((b[0] - a[0]) * i) / 6, 0.8, a[1] + ((b[1] - a[1]) * i) / 6, 0.34, 5.4, 6);
  m.color(BAND).loft([{ ring: inset(all, 0.6), y: 6 }, { ring: inset(all, 0.6), y: 6.7 }], { bottom: true });
  hip(m.color(LEAD), all, 6.6, 0.24, 1);
}
/** The Grand Kiosk of 1840, in the taste of Paris. */
function grand(m: Model) {
  const r = ring("grand");
  m.color(BASE).loft([{ ring: r, y: 0 }, { ring: r, y: 0.6 }], { top: false });
  m.color(WHITE).prism(r, 0.6, 7.4); windows(m, r, 1.8, 2.8, 1.3, 3.4);
  m.color(STONE).loft([{ ring: r, y: 6.6 }, { ring: inset(r, -0.6), y: 7 }, { ring: inset(r, -0.6), y: 7.6 }]);
  hip(m.color(LEAD), inset(square(r), 2), 7.6, 0.16, 0);
}
/** Halls that hang over the sea wall, with the treasury inside. */
function conqueror(m: Model) {
  const r = square(ring("conqueror"));
  body(m, r, 8, STONE);
  m.color(LEAD).loft([{ ring: inset(r, -0.7), y: 8 }, { ring: inset(r, 1.5), y: 8.8 }]);
  const { x, z, w, d, turn } = box(r), L = Math.max(w, d), spin = turn + (w > d ? 0 : Math.PI / 2);
  m.at(x, 8.8, z, () => { cupola(m, -L * 0.36, 0, 0, 6, 14); cupola(m, -L * 0.13, 0, 0, 5, 12); m.color(LEAD).gable(L * 0.2, 0, 0, L * 0.5, 15, 3, 7); }, spin);
  portico(m, r, [60, 0], 4.5, 6);
}
/** The four great domes over the relics, beside the terrace of marble. */
function relics(m: Model) {
  const r = square([[19.1, -97], [10, -80.7], [43.2, -62], [56.9, -88]]);
  body(m, r, 8.6); m.color(LEAD).loft([{ ring: inset(r, -0.6), y: 8.6 }, { ring: inset(r, 1.2), y: 9.3 }]);
  const wide = box(r).w > box(r).d; domes(m, r, 9.3, wide ? 3 : 2, wide ? 2 : 3);
  portico(m, r, [35, -45], 4, 5.4);
}
const mosque = (m: Model, r: P2[], minaret?: P2) => {
  house(m, square(r), 7.4, BAND);
  if (minaret) m.at(minaret[0], 0, minaret[1], () => { m.color(STONE).cylinder(0, 0, 0, 1.3, 9, 8); m.cylinder(0, 9, 0, 0.9, 8, 8); m.lathe(0, 16.4, 0, [[0.9, -0.6], [1.5, 0], [1.5, 0.8]], 8); m.cylinder(0, 17, 0, 0.7, 3, 8); m.color(LEAD).lathe(0, 20, 0, [[0.9, 0], [0, 4]], 8); });
};

/** The wall round the palace, which the buildings interrupt, and the terraces of its gardens. */
function walls(m: Model) {
  const built = (Object.keys(plan) as (keyof typeof plan)[]).filter((name): name is Name => name !== "palace" && name !== "haremCourts").map(ring);
  rampart(m.color(STONE), sides(ring("palace")), 5, { skip: (p) => built.some((r) => near(p, r, 2)), merlons: 3 });
  // Marble basin and the gilded canopy where the sultan broke the fast, over the Golden Horn.
  m.at(24.5, 0, -127, () => { m.color(WHITE).box(0, -0.5, 0, 4, 1.1, 3.4); m.color(GOLD); for (const x of [-1.5, 1.5]) for (const z of [-1.2, 1.2]) block(m, x, 0.5, z, 0.2, 3, 0.2); m.lathe(0, 3.5, 0, [[2.6, 0], [2.1, 0.7], [1.2, 1.6], [0, 2.2]], 8); }, 0.65);
}
const piece = (names: Name | Name[], build: (m: Model) => void) => ({ mask: [names].flat().map(ring), build });

export default monument({
  lat: 41.0129, lon: 28.984, size: 600, face: 200,
  mask: [ring("council"), ring("tower"), ring("porch")],
  build: council,
  more: [
    { mask: [], long: true, build: walls },
    piece("salutation", salutation),
    piece("west", (m) => house(m, square(ring("west")), 5)),
    piece("east", (m) => house(m, square(ring("east")), 5.6)),
    piece("kitchens", kitchens),
    piece("felicity", felicity),
    piece("audience", audience),
    piece("library", library),
    // The outer treasury, with its eight domes on three pillars.
    piece("treasury", (m) => { const r = square(ring("treasury")), wide = box(r).w > box(r).d; body(m, r, 8, STONE); m.color(LEAD).loft([{ ring: inset(r, -0.5), y: 8 }, { ring: inset(r, 1), y: 8.6 }]); domes(m, r, 8.6, wide ? 4 : 2, wide ? 2 : 4); }),
    { mask: [ring("harem")], build: harem },
    piece("hasOda", (m) => { house(m, square([[28.3, -40.6], [39.7, -61.7], [16.4, -74.6], [-10, -23.8]]), 6.6); }),
    piece("agas", (m) => mosque(m, ring("agas"), [-4.6, -16.6])),
    piece("relics", relics),
    piece("circumcision", (m) => { const r = square(ring("circumcision")); body(m, r, 6.4, TILE); hip(m.color(LEAD), r, 6.4, 0.24, 1.6); }),
    piece("yerevan", (m) => kiosk(m, ring("yerevan"), 6.6, 4)),
    piece("baghdad", (m) => kiosk(m, ring("baghdad"), 8, 6)),
    piece("sofa", (m) => { const r = ring("sofa"); body(m, r, 4.6, WHITE); eaves(m.color(LEAD), r, 4.6, 2, 1.2); }),
    piece("grand", grand),
    piece("sofaMosque", (m) => mosque(m, ring("sofaMosque"), [140.4, -58.5])),
    piece("conqueror", conqueror),
    piece("seferli", (m) => { house(m, square(ring("seferli")), 7); portico(m, square(ring("seferli")), [55, 0], 3.4, 5); }),
    piece("campaign", (m) => house(m, square(ring("campaign")), 7)),
    piece("treasurers", (m) => { house(m, square(ring("treasurers")), 6.4); portico(m, square(ring("treasurers")), [65, -25], 3.4, 5); }),
    piece("pages", (m) => { house(m, square(ring("pages")), 6.4); portico(m, square(ring("pages")), [75, -10], 3.4, 5); }),
    piece("halberdiers", (m) => { house(m, ring("halberdiers"), 6.4, WALL, false); }),
    piece("stables", (m) => house(m, square(ring("stables")), 4.6)),
    piece("besir", (m) => mosque(m, ring("besir"), [-129.4, 121.4])),
  ],
});

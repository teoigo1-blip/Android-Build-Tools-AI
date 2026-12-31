import { monument } from "../landmark";
import { circle, rect, type Model, type P2 } from "../model";
import { block, box, door, hip, inset, middle, on, rampart, sides, square, windows } from "../plan";
/** Outlines from OpenStreetMap, © its contributors and under the ODbL, in metres from the origin below. */
import plan from "../outlines/red-fort.json";

const RED = "#a9523c", DEEP = "#8c4030", PALE = "#c4806a", MARBLE = "#efebe2", SHADE = "#d9d2c5", DARK = "#4a2a22", BUFF = "#c9a98a", SLATE = "#8f867d";
const ring = (name: keyof typeof plan) => plan[name] as P2[];

/** Small open pavilion with a dome on thin columns: the Mughal chhatri. */
function chhatri(m: Model, x: number, y: number, z: number, r: number, { posts = 6, stone = RED, dome = MARBLE } = {}) {
  m.at(x, y, z, () => {
    m.color(stone).cylinder(0, 0, 0, r * 1.15, r * 0.2, posts);
    m.around(posts, () => block(m, r * 0.88, r * 0.2, 0, r * 0.2, r * 1.3, r * 0.2));
    m.lathe(0, r * 1.5, 0, [[r * 1.35, 0], [r, r * 0.25]], posts);
    m.color(dome).lathe(0, r * 1.75, 0, [[r * 0.8, 0], [r * 0.95, r * 0.4], [r * 0.6, r * 0.95], [0, r * 1.6]], 7);
  });
}
/** Row of merlons with a rounded point. */
function merlons(m: Model, l: number, every = 4) {
  const n = Math.max(1, Math.floor(l / every));
  for (let i = 0; i < n; i++) m.at(((i + 0.5) / n - 0.5) * l, 0, -0.3, () => m.loft([{ ring: rect(2, 0.6), y: 0 }, { ring: rect(0.5, 0.6), y: 1.5 }]));
}
/** A block of red stone with bands, on a low base that follows the ground. */
function bulk(m: Model, r: P2[], h: number, crown = true, color = RED) {
  m.color(DEEP).loft([{ ring: r, y: 0 }, { ring: r, y: 0.6 }], { top: false });
  m.color(color).prism(r, 0.6, h);
  if (crown) for (const s of sides(r)) on(m, s, h, (l) => { if (l > 3) merlons(m, l); });
}
/** The wall of an outline that looks most towards a direction. */
const facing = (r: P2[], [dx, dz]: P2) => sides(r).reduce((p, q) => {
  const at = ([a, b]: [P2, P2]) => ((a[0] + b[0]) * dx + (a[1] + b[1]) * dz) / 2 + Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.2;
  return at(q) > at(p) ? q : p;
});

/** Lahori and Delhi gates are twins: a great arch between two half-octagonal towers, with seven small domes over it. */
function gate(m: Model, r: P2[], yard: P2[], out: P2, entry: P2) {
  bulk(m, square(r), 14);
  // The barbican that Aurangzeb put in front, with a turret on each corner.
  bulk(m, yard, 11);
  on(m, facing(yard, entry), 0.6, () => { m.at(0, 0, 0.1, () => door(m, 0, 9, 9.6, PALE)); m.at(0, 0, 0.2, () => door(m, 0, 5.4, 7.4, DARK)); });
  on(m, facing(square(r), out), 0, (l) => {
    m.color(RED).box(0, 0.6, 0.5, 20, 18.4, 5);
    m.at(0, 0.6, 3.05, () => { door(m, 0, 10.5, 14.5, PALE); m.at(0, 0, 0.1, () => door(m, 0, 8.4, 12.6, DEEP)); m.at(0, 0, 0.2, () => door(m, 0, 4.2, 7.2, DARK)); });
    // Seven domes in a row between two pinnacles.
    m.color(MARBLE);
    for (let i = -3; i <= 3; i++) { block(m.color(RED), i * 2.2 - 0.9, 19, 2, 0.3, 1.8, 0.3); block(m, i * 2.2 + 0.9, 19, 2, 0.3, 1.8, 0.3); m.color(MARBLE).onion(i * 2.2, 20.8, 2, 1.05, 1.9, 6); }
    m.color(RED).box(0, 20.7, 2, 15.6, 0.3, 2.2);
    for (const s of [-1, 1]) {
      m.color(RED).cylinder(s * 9.2, 19, 2, 0.6, 3.6, 6); m.color(MARBLE).onion(s * 9.2, 22.6, 2, 0.8, 1.6, 6);
      // Towers with three storeys of panels.
      m.at(s * 14.2, 0, 1.5, () => {
        const oct = circle(5.6, 8, 5.6, Math.PI / 8);
        m.color(DEEP).loft([{ ring: oct, y: 0 }, { ring: oct, y: 0.6 }], { top: false });
        m.color(RED).prism(oct, 0.6, 21);
        for (const y of [6.6, 13.4, 20]) m.color(PALE).loft([{ ring: circle(5.6, 8, 5.6, Math.PI / 8), y }, { ring: circle(5.95, 8, 5.95, Math.PI / 8), y: y + 0.3 }, { ring: circle(5.6, 8, 5.6, Math.PI / 8), y: y + 0.6 }], { top: false });
        for (const side of sides(oct)) on(m, side, 0, () => { for (const y of [1.6, 8, 14.6]) door(m, 0, 2.2, 4.4, PALE, y); for (const y of [8.6, 15.2]) m.color("glass").quad([-0.6, y, 0.12], [0.6, y, 0.12], [0.6, y + 2.4, 0.12], [-0.6, y + 2.4, 0.12]); });
        chhatri(m, 0, 21, 0, 3.9, { posts: 8 });
      });
      chhatri(m, s * (l / 2 - 2.5), 14, -8, 2.1);
    }
  });
}

/** Hall open on three sides through cusped arches. */
function hall(m: Model, w: number, d: number, h: number, nx: number, nz: number, stone: string, back = true) {
  m.color(DEEP).box(0, 0, 0, w + 3, 1.2, d + 3);
  const arches = (l: number, n: number) => Array.from({ length: n }, (_, i) => ({ x: ((i + 0.5) / n - 0.5) * l, w: (l / n) * 0.74, h: h * 0.74 }));
  m.color(stone);
  for (const s of [-1, 1]) {
    if (s > 0 || !back) m.at(0, 1.2, (s * (d - 0.8)) / 2, () => m.arcade(w, h, 0.8, arches(w, nx)));
    m.at((s * (w - 0.8)) / 2, 1.2, 0, () => m.arcade(d, h, 0.8, arches(d, nz)), Math.PI / 2);
  }
  if (back) block(m, 0, 1.2, -d / 2 + 0.8, w, h, 1.6);
  // Columns inside.
  if (back) for (let i = 1; i < nx; i++) for (let k = 1; k < nz; k++) block(m, (i / nx - 0.5) * w, 1.2, (k / nz - 0.5) * d, 0.7, h, 0.7);
  // Deep eaves and a flat roof with its parapet.
  m.loft([{ ring: rect(w + 3, d + 3), y: 1.2 + h - 0.5 }, { ring: rect(w, d), y: 1.2 + h + 0.2 }, { ring: rect(w, d), y: 1.2 + h + 1.3 }], { bottom: true });
}
/** Draws in the frame of an outline, with z towards `out`. */
function within(m: Model, r: P2[], out: P2, make: (w: number, d: number) => void) {
  const b = box(r), quarter = Math.atan2(-out[0], out[1]), k = Math.round((quarter - b.turn) / (Math.PI / 2)), odd = Math.abs(k) % 2 === 1;
  m.at(b.x, 0, b.z, () => make(odd ? b.d : b.w, odd ? b.w : b.d), b.turn + (k * Math.PI) / 2);
}
const W: P2 = [-1, 0], E: P2 = [1, 0], S: P2 = [0, 1], N: P2 = [0, -1];

/** One of the marble pavilions over the river. Their heights are estimates. */
function pavilion(m: Model, r: P2[], h: number, nx: number, nz: number, corners = true) {
  within(m, r, W, (w, d) => {
    hall(m, w - 3, d - 3, h, nx, nz, MARBLE, false);
    if (corners) for (const sx of [-1, 1]) for (const sz of [-1, 1]) chhatri(m, sx * (w / 2 - 3.2), h + 2.4, sz * (d / 2 - 3.2), 1.7, { stone: MARBLE });
  });
}
function drumHouse(m: Model) {
  within(m, ring("naubat"), W, (w, d) => {
    m.color(DEEP).loft([{ ring: rect(w, d), y: 0 }, { ring: rect(w, d), y: 0.6 }], { top: false });
    m.color(RED).prism(rect(w, d), 0.6, 15);
    for (const y of [9, 15]) m.color(PALE).loft([{ ring: rect(w, d), y: y - 0.7 }, { ring: rect(w + 1.6, d + 1.6), y: y - 0.3 }, { ring: rect(w, d), y }], { top: false });
    for (const turn of [0, Math.PI]) m.at(0, 0, 0, () => m.at(0, 0, d / 2, () => {
      door(m, 0, 7.4, 8, PALE, 0.6); m.at(0, 0, 0.06, () => door(m, 0, 4.4, 6.2, DARK, 0.6));
      for (const s of [-1, 1]) for (const x of [6.4, 11.4]) { door(m, s * x, 3.6, 3.4, PALE, 0.8); door(m, s * x, 3.6, 3.4, PALE, 4.7); m.at(0, 0, 0.06, () => door(m, s * x, 2, 2.4, DARK, 4.9)); }
      for (let i = -2; i <= 2; i++) { door(m, i * 5.4, 3.8, 4.2, PALE, 9.8); m.at(0, 0, 0.06, () => door(m, i * 5.4, 2.6, 3.4, "glass", 9.9)); }
    }), turn);
    m.color(RED).prism(rect(w - 0.8, d - 0.8), 15, 16);
    for (const s of [-1, 1]) chhatri(m, s * (w / 2 - 3), 16, 0, 2.2);
  });
}
/** Hall of public audience: nine arches wide and three deep, with the emperor's canopy at the back. */
function audience(m: Model) {
  m.at(124.5, 0, 45.2, () => {
    hall(m, 53, 21, 8.6, 9, 3, RED);
    m.color(RED).box(0, 0, -15, 13, 9.4, 9);
    for (const s of [-1, 1]) chhatri(m, s * 23.5, 11, 7.5, 2);
    m.color(MARBLE); chhatri(m, 0, 1.2, -6.5, 2, { posts: 4, stone: MARBLE });
  }, Math.PI / 2 + 0.05);
}
function mosque(m: Model) {
  const r = square(ring("moti"));
  bulk(m, r, 7, false);
  within(m, r, E, (w, d) => {
    m.color(MARBLE).box(0, 7, -d / 2 + 4, w - 2, 1.4, 7);
    for (const s of [-1, 0, 1]) { const k = s ? 1.9 : 2.4; m.lathe(s * 4.6, 8.4, -d / 2 + 4, [[k * 0.8, 0], [k * 0.8, 1]], 10); m.onion(s * 4.6, 9.4, -d / 2 + 4, k, k * 1.9, 12); }
    m.color(SHADE).quad([-w / 2 + 1, 7.05, d / 2 - 1], [w / 2 - 1, 7.05, d / 2 - 1], [w / 2 - 1, 7.05, -d / 2 + 8], [-w / 2 + 1, 7.05, -d / 2 + 8]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.color(MARBLE).cylinder(sx * (w / 2 - 0.6), 7, sz * (d / 2 - 0.6), 0.45, 2.4, 6); m.onion(sx * (w / 2 - 0.6), 9.4, sz * (d / 2 - 0.6), 0.6, 1.2, 6); }
  });
}
/** British barracks of the 1860s. */
function barracks(m: Model, r: P2[]) {
  m.color(SLATE).loft([{ ring: r, y: 0 }, { ring: r, y: 0.6 }], { top: false });
  m.color(BUFF).prism(r, 0.6, 13);
  for (const y of [1.4, 5.4, 9.4]) windows(m, r, y, 3.8, 1.8, 2.6);
  m.color(RED).loft([{ ring: inset(r, -0.5), y: 12.8 }, { ring: inset(r, -0.5), y: 13.4 }], { bottom: true });
}

/** Walls from the Delhi Gate along the river and back by the city, with the outside on the right. */
const lines: P2[][] = [
  [[240.6, 383.4], [262.7, 9.1], [277.8, -256.4], [278.2, -270], [270, -282], [197.6, -366], [13.2, -497.5], [-50, -484], [-70.1, -489.7], [-119.2, -388.4], [-126, -381], [-203.5, -311], [-208.2, -301.9], [-230.6, 1.1]],
  [[-230, 51], [-251.3, 348.8], [-176.5, 433.5], [-104.4, 438.5]],
  [[-59.4, 441.2], [152.2, 455.7], [233.7, 383.6], [240, 378]],
];
const all = lines.flatMap((l) => l.slice(1).map((b, i): [P2, P2] => [l[i], b]));
/** A strip over a wall, which takes away the one of the map. */
const strip = ([a, b]: [P2, P2]): P2[] => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = ((b[0] - a[0]) / l) * 7, z = ((b[1] - a[1]) / l) * 7;
  return [[a[0] - x + z, a[1] - z - x], [b[0] + x + z, b[1] + z - x], [b[0] + x - z, b[1] + z + x], [a[0] - x - z, a[1] - z + x]];
};
function walls(m: Model) {
  // Taller towards the city than over the river, where the hill does part of the work.
  const river = all.slice(0, 4), city = all.slice(4);
  rampart(m.color(RED), river, 13, { merlons: 12, thick: 3, step: 24 });
  rampart(m.color(RED), city, 17, { merlons: 12, thick: 3, step: 24 });
  for (const [part, h] of [[river, 13], [city, 17]] as const) for (const [a, b] of part) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(l / 62);
    // A round bastion every few steps, with a band under its battlements.
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      m.color(RED).cylinder(x, -4, z, 5, h + 5.4, 8); m.color(PALE).lathe(x, h - 1.4, z, [[5, 0], [5.4, 0.4], [5, 0.8]], 8);
      if (i % 2) chhatri(m, x, h + 1.4, z, 2.2, { posts: 4 });
    }
  }
  for (const [x, z] of [[-207, -308], [-122.5, -384.5], [274, -276], [238.5, 377.5], [-251, 349], [-177, 433.5]]) {
    const h = 18;
    m.color(RED).lathe(x, -4, z, [[8, 0], [7.4, h + 4]], 12); m.color(PALE).lathe(x, h - 2, z, [[7.4, 0], [8, 0.5], [7.4, 1]], 12);
    chhatri(m, x, h, z, 4, { posts: 8 });
  }
}
const piece = (name: keyof typeof plan, build: (m: Model, r: P2[]) => void) => ({ mask: [ring(name)], build: (m: Model) => build(m, ring(name)) });

export default monument({
  lat: 28.65613, lon: 77.241, size: 1000, face: 270,
  mask: [ring("naubat")],
  build: drumHouse,
  more: [
    { mask: all.map(strip), long: true, build: walls },
    { mask: [ring("lahori"), ring("lahoriYard"), [[-245, 0], [-230, 0], [-230, 52], [-245, 52]]], build: (m) => gate(m, ring("lahori"), ring("lahoriYard"), W, N) },
    { mask: [ring("delhi"), ring("delhiYard"), [[-104, 438], [-60, 438], [-60, 455], [-104, 455]]], build: (m) => gate(m, ring("delhi"), ring("delhiYard"), S, W) },
    // The covered bazaar behind the Lahori Gate.
    piece("market", (m, r) => { bulk(m, r, 9, false); const b = box(r); m.color(PALE).at(b.x, 9, b.z, () => m.gable(0, 0, 0, b.w - 1, 13, 3), b.turn); windows(m, r, 5, 5, 1, 2); }),
    { mask: [ring("aam")], build: audience },
    piece("khaas", (m, r) => pavilion(m, r, 6.4, 5, 3)),
    piece("rang", (m, r) => pavilion(m, r, 6.4, 5, 3)),
    piece("khas", (m, r) => {
      pavilion(m, r.filter(([x]) => x < 262), 6, 5, 3, false);
      // The octagonal tower where the emperor showed himself.
      const [x] = middle(r); m.color(MARBLE).cylinder(x + 10, 0, 0.6, 4.6, 8, 8); m.color("#c9a24a").dome(x + 10, 8, 0.6, 4, 3.4, 10, 4);
    }),
    piece("hammam", (m, r) => { const s = square(r); m.color(SHADE).prism(s, 0, 0.6); m.color(MARBLE).prism(inset(s, 1), 0.6, 6.6); windows(m, inset(s, 1), 2, 5, 1.4, 2.6); const b = box(s); m.at(b.x, 6.6, b.z, () => { for (const x of [-12, 0, 12]) m.color(MARBLE).lathe(x, 0, 0, [[3, 0], [3, 0.7], [2, 1.9], [0, 2.4]], 10); }, b.turn); }),
    piece("mumtaz", (m, r) => pavilion(m, r, 5.6, 5, 3, false)),
    piece("zafar", (m, r) => within(m, r, W, (w, d) => hall(m, w - 3, d - 3, 4.4, 5, 5, RED, false))),
    piece("sawan", (m, r) => within(m, r, N, (w, d) => hall(m, w - 3, d - 3, 4.2, 5, 3, MARBLE, false))),
    piece("bhadon", (m, r) => within(m, r, S, (w, d) => hall(m, w - 3, d - 3, 4.2, 5, 3, MARBLE, false))),
    piece("moti", mosque),
    piece("burj", (m, r) => { const s = square(r); m.color(SHADE).prism(s, 0, 0.8); within(m, s, S, (w, d) => { hall(m, w - 6, d - 3, 5, 5, 2, MARBLE, true); }); hip(m.color(MARBLE), inset(s, 3), 7.4, 0.2); }),
    ...(["barracks1", "barracks2", "barracks3", "barracks4"] as const).map((name) => piece(name, barracks)),
  ],
});

import { monument, type Monument } from "../landmark";
import { rect, type Model, type P2 } from "../model";
import * as plain from "../plan";
import { block, box, door, inset, middle, near, on, rampart, sides, square, windows } from "../plan";
/** Outlines from OpenStreetMap, © its contributors and under the ODbL, in metres from the origin below. */
import plan from "../outlines/alhambra.json";

const CLAY = "#c78f6a", EARTH = "#b67d5b", BRICK = "#a9694c", PLASTER = "#ead9bd", CREAM = "#f3e8d3", TILE = "#b5623d", DARK = "#4d372b";
const STONE = "#d3bc94", RUSTIC = "#bda279", MARBLE = "#eeeae0", FLOOR = "#dfd2bb", POOL = "#6f9fa6", HEDGE = "#5f8a4c", GLASS = "glass";
const ring = (name: Exclude<keyof typeof plan, "carlos" | "parador">) => plan[name] as P2[];

const hip = (m: Model, r: P2[], y: number, pitch?: number) => plain.hip(m.color(TILE), r, y, pitch);
const eaves = (m: Model, r: P2[], y: number) => plain.eaves(m.color(TILE), r, y);
function house(m: Model, r: P2[], h: number, { wall = PLASTER, roof = hip, lit = true }: { wall?: string; roof?: typeof hip | typeof eaves; lit?: boolean } = {}) {
  // On a slope only the points on the ground go down, so this low band becomes the wall that holds the building.
  m.color(CLAY).loft([{ ring: r, y: 0 }, { ring: r, y: 0.6 }], { top: false });
  m.color(wall).prism(r, 0.6, h);
  roof(m, r, h);
  if (lit) windows(m, r, h - 2.6);
}
const carlos = square(plan.carlos[0] as P2[]), patio = plan.carlos[1] as P2[];
/** Parapet with merlons, each with its small pyramid. */
function crown(m: Model, r: P2[], y: number, color: string) {
  for (const side of sides(r)) on(m, side, y, (l) => {
    if (l < 1) return;
    block(m.color(color), 0, 0, -0.35, l, 0.8, 0.7);
    const n = Math.max(1, Math.round(l / 2.4));
    for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * l; m.at(x, 0.8, -0.35, () => m.loft([{ ring: rect(1.2, 0.7), y: 0 }, { ring: rect(1.2, 0.7), y: 0.9 }], { top: false })).pyramid(x, 1.7, -0.35, 1.2, 0.7, 0.45); }
  });
}
function tower(m: Model, r: P2[], h: number, { wall = CLAY, lit = [h - 4] }: { wall?: string; lit?: number[] } = {}) {
  m.color(wall).prism(r, 0, h);
  crown(m, r, h, wall);
  for (const y of lit) windows(m, r, y, 6, 0.9, 1.7);
}
/** Gallery of arches on thin columns between two points, seen from both sides. */
function gallery(m: Model, side: [P2, P2], h: number, n: number, color = CREAM) {
  on(m, side, 0.3, (l) => {
    const step = l / n;
    m.color(color).arcade(l, h, 0.5, Array.from({ length: n }, (_, i) => ({ x: (i + 0.5) * step - l / 2, w: step - 0.45, h: Math.min(h - 0.9, 2.6 + step / 2) })));
  });
}

/** The palace of Comares, with the Mexuar to its west. Its tower grows from the court down to the foot of the cliff. */
function comares(m: Model) {
  m.color(FLOOR).flat(ring("arrayanes"), 0.35);
  const { x, z, w, turn } = box(ring("arrayanes"));
  m.at(x, 0.4, z, () => {
    // The long pool between its two hedges of myrtle.
    m.color(POOL).quad([-w / 2 + 2, 0, 3.6], [w / 2 - 2, 0, 3.6], [w / 2 - 2, 0, -3.6], [-w / 2 + 2, 0, -3.6]);
    m.color(HEDGE);
    for (const s of [-1, 1]) m.box(0, 0, s * 5.1, w - 6, 0.9, 1.7);
  }, turn);
  house(m, ring("arrayanesWest"), 7.6);
  house(m, ring("arrayanesEast"), 7.6);
  house(m, ring("arrayanesSouth"), 11);
  house(m, ring("barca"), 9);
  // Galleries at both ends of the court.
  const north = ring("arrayanesNorth"), low = sides(north).reduce((p, q) => (q[0][1] + q[1][1] > p[0][1] + p[1][1] ? q : p));
  gallery(m, low, 6.2, 7);
  hip(m, north, 6.6, 0.2);
  const south = sides(ring("arrayanesSouth")).reduce((p, q) => (q[0][1] + q[1][1] < p[0][1] + p[1][1] ? q : p));
  on(m, south, 0.3, (l) => { for (let i = 0; i < 7; i++) { door(m, ((i + 0.5) / 7 - 0.5) * l * 0.92, l / 9, 4.6, DARK); door(m, ((i + 0.5) / 7 - 0.5) * l * 0.92, l / 11, 3, DARK, 5.6); } });

  const hall = square(ring("comares"));
  tower(m, hall, 26, { wall: EARTH, lit: [21] });
  for (const side of sides(hall)) on(m, side, 1.5, () => {
    // Three deep balconies on each side of the throne room, and a row of small windows over them.
    for (const x of [-4.6, 0, 4.6]) door(m, x, 1.9, 3.8, GLASS);
    for (const x of [-5.6, -2.8, 0, 2.8, 5.6]) door(m, x, 0.8, 1.7, GLASS, 10.5);
  });

  house(m, ring("mexuar"), 7);
  house(m, ring("mexuarEast"), 6.4, { roof: eaves });
  house(m, ring("mexuarOratory"), 6);
  house(m, ring("machucaGallery"), 5);
  house(m, ring("cuartoDorado"), 8.5);
  house(m, ring("cuartoNorth"), 5, { lit: false });
  house(m, ring("cuartoSouth"), 9.5, { lit: false });
  tower(m, ring("machuca"), 9);
}

/** The palace of the Lions, with the baths. */
function lions(m: Model) {
  house(m, ring("baths"), 5.5);
  house(m, ring("bathsNorth"), 5.5);
  house(m, ring("bathsEntry"), 5.5);
  house(m, ring("lionsNorth"), 7.5, { roof: eaves });
  house(m, ring("lionsSouth"), 7.5, { roof: eaves });
  house(m, ring("mocarabes"), 7);
  house(m, ring("reyes"), 7.4);
  house(m, ring("daraxa"), 6.5, { roof: eaves });
  // The two domes hide under towers with windows all round.
  for (const name of ["hermanas", "abencerrajesHall"] as const) {
    const b = box(ring(name)), side = Math.min(b.w, b.d);
    m.at(b.x, 0, b.z, () => {
      const oct: P2[] = Array.from({ length: 8 }, (_, i): P2 => { const a = ((i + 0.5) / 8) * Math.PI * 2; return [Math.cos(a) * side * 0.52, Math.sin(a) * side * 0.52]; });
      m.color(PLASTER).prism(oct, 7, 13.5);
      for (const wall of sides(oct)) on(m, wall, 11, () => { m.color(GLASS); for (const x of [-0.8, 0.8]) m.quad([x - 0.4, 0, 0.05], [x + 0.4, 0, 0.05], [x + 0.4, 1.5, 0.05], [x - 0.4, 1.5, 0.05]); });
      m.color(TILE).loft([{ ring: oct.map(([x, z]): P2 => [x * 1.1, z * 1.1]), y: 13.5 }, { ring: oct.map((): P2 => [0, 0]), y: 16.4 }], { top: false });
    }, b.turn);
  }
  // Court: a floor crossed by two channels, the fountain, and the forest of columns around it.
  const [n, s, w, e] = (["galleryN", "galleryS", "galleryW", "galleryE"] as const).map(ring);
  const all = [...n, ...s, ...w, ...e], x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0])), z0 = Math.min(...all.map((p) => p[1])), z1 = Math.max(...all.map((p) => p[1]));
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  m.color(MARBLE).flat([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], 0.35);
  m.color(POOL).flat([[x0 + 5, cz - 0.3], [x1 - 5, cz - 0.3], [x1 - 5, cz + 0.3], [x0 + 5, cz + 0.3]], 0.42);
  m.flat([[cx - 0.3, z0 + 3], [cx + 0.3, z0 + 3], [cx + 0.3, z1 - 3], [cx - 0.3, z1 - 3]], 0.42);
  m.at(cx, 0.35, cz, () => {
    m.color(MARBLE).around(12, () => m.box(1.9, 0, 0, 0.9, 0.95, 0.42).box(2.35, 0.7, 0, 0.42, 0.55, 0.42));
    m.lathe(0, 0.9, 0, [[0.5, 0], [1.75, 0.35], [1.8, 0.7]], 12);
    m.color(POOL).cylinder(0, 1.55, 0, 1.5, 0.12, 12);
  });
  for (const part of [n, s, w, e]) {
    const pavilion = part === w || part === e;
    for (const [a, b] of sides(part)) {
      const mid: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      // Only the walls that look to the court, and not those against the halls.
      if (l < 2.6 || mid[0] - x0 < 1 || x1 - mid[0] < 1 || mid[1] - z0 < 1.7 || z1 - mid[1] < 1.9) continue;
      gallery(m, [a, b], 4.3, Math.max(1, Math.round(l / 1.75)));
    }
    if (!pavilion) hip(m, part, 4.6, 0.3);
  }
  for (const [px, wall] of [[x0 + 5.7, x0 + 2], [x1 - 5.7, x1 - 2]]) {
    m.color(TILE).gable(px, 5.6, cz, 5, 7, 2.6, 2.49);
    m.color(CREAM).box(px, 4.5, cz, 4.2, 1.1, 6.2);
    m.color(TILE).at(wall, 4.6, cz, () => m.gable(0, 0, 0, z1 - z0, 4.4, 1.2, 2), Math.PI / 2);
  }
}

/** Rooms of Charles V around the garden of Lindaraja, a floor below the courts, and the Queen's Dressing Room on the wall. */
function lindaraja(m: Model) {
  house(m, ring("lindaraja"), 13, { roof: eaves });
  windows(m, ring("lindaraja"), 5.5);
  house(m, ring("reja"), 12, { roof: eaves });
  const r = ring("peinador"), up = inset(r, 1.1);
  m.color(CLAY).prism(r, 0, 14);
  m.color(CREAM).prism(up, 14, 18.5);
  for (const side of sides(r)) lookout(m, side);
  hip(m, r, 17.2, 0.12);
  hip(m, up, 18.5, 0.35);
}
/** Open lookout round the top of a small tower. */
function lookout(m: Model, side: [P2, P2]) {
  on(m, side, 14, (l) => m.color(CREAM).arcade(l, 3.2, 0.35, [-1, 0, 1].map((i) => ({ x: (i * l) / 3.1, w: l / 3.1 - 0.35, h: 2.6 }))));
}

/** The Renaissance palace: a square block with a round court of two storeys. */
function charles(m: Model) {
  const HALF = 8.4, TOP = 17;
  const [cx, cz] = middle(patio), radius = 15.4, wall = 20.6;
  const circle = (r: number, n = 32): P2[] => Array.from({ length: n }, (_, i): P2 => [cx + Math.cos((i / n) * Math.PI * 2) * r, cz + Math.sin((i / n) * Math.PI * 2) * r]);
  m.color(RUSTIC).loft([{ ring: carlos, y: 0 }, { ring: carlos, y: HALF }], { top: false });
  m.color(STONE).loft([{ ring: carlos, y: HALF }, { ring: carlos, y: TOP }], { top: false });
  // Low tiled roof between the cornice and the court.
  const edge = inset(carlos, 0.2), ridge = inset(carlos, 10);
  m.color(STONE).loft([{ ring: inset(carlos, -0.7), y: TOP - 0.9 }, { ring: inset(carlos, -0.7), y: TOP }, { ring: edge, y: TOP + 0.1 }], { top: false, bottom: false });
  m.loft([{ ring: carlos, y: HALF - 0.6 }, { ring: inset(carlos, -0.45), y: HALF - 0.5 }, { ring: inset(carlos, -0.45), y: HALF }, { ring: carlos, y: HALF + 0.1 }], { top: false });
  m.color(TILE).loft([{ ring: edge, y: TOP + 0.1 }, { ring: ridge, y: TOP + 2.4 }], { top: false });
  m.flat(ridge, TOP + 2.4, [circle(wall)]);
  const inner = circle(wall), rim = circle(radius), between = circle(radius + 0.7);
  /** A band between two circles, given from the inside of the court. */
  const band = (a: P2[], ya: number, b: P2[], yb: number, color: string) => {
    m.color(color);
    a.forEach((p, i) => { const j = (i + 1) % a.length; m.quad([a[j][0], ya, a[j][1]], [b[j][0], yb, b[j][1]], [b[i][0], yb, b[i][1]], [p[0], ya, p[1]]); });
  };
  band(rim, TOP - 1.4, inner, TOP + 2.4, TILE);
  band(inner, 0.4, inner, TOP, STONE);
  for (const y of [6.2, 14.4]) {
    // Beam over the columns, and the floor of the gallery above.
    band(rim, y, rim, y + 1.7, CREAM);
    m.color(CREAM);
    between.forEach((p, i) => { const j = (i + 1) % between.length; m.quad([p[0], y, p[1]], [p[0], y + 1.7, p[1]], [between[j][0], y + 1.7, between[j][1]], [between[j][0], y, between[j][1]]); m.quad([p[0], y, p[1]], [between[j][0], y, between[j][1]], [rim[j][0], y, rim[j][1]], [rim[i][0], y, rim[i][1]]); });
  }
  m.color(FLOOR).flat(inner, 0.4);
  m.color(STONE).flat(inner, 7.9, [rim]);
  for (let i = 0; i < 32; i++) {
    const a = ((i + 0.5) / 32) * Math.PI * 2, x = cx + Math.cos(a) * (radius + 0.4), z = cz + Math.sin(a) * (radius + 0.4);
    m.color(STONE).cylinder(x, 0.4, z, 0.42, 5.8, 5, 0.36).cylinder(x, 7.9, z, 0.34, 6.5, 5, 0.3);
  }
  // Fifteen bays on each side: rings and square windows, a round one over each, and pilasters.
  for (const side of sides(carlos)) on(m, side, 0, (l) => {
    const n = 15, step = l / n;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * step - l / 2, centre = i === 7;
      if (centre) {
        door(m, x, 2.8, 5.6);
        door(m, x, 2.4, 4.4, GLASS, HALF + 1);
      } else {
        m.color(GLASS);
        m.quad([x - 0.7, 2.2, 0.05], [x + 0.7, 2.2, 0.05], [x + 0.7, 4.4, 0.05], [x - 0.7, 4.4, 0.05]);
        m.quad([x - 0.75, HALF + 1.2, 0.05], [x + 0.75, HALF + 1.2, 0.05], [x + 0.75, HALF + 4.2, 0.05], [x - 0.75, HALF + 4.2, 0.05]);
      }
      for (const y of [6.2, 15]) {
        if (centre) continue;
        m.color(GLASS);
        for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, b = ((k + 1) / 6) * Math.PI * 2; m.tri([x, y, 0.05], [x + Math.cos(a) * 0.6, y + Math.sin(a) * 0.6, 0.05], [x + Math.cos(b) * 0.6, y + Math.sin(b) * 0.6, 0.05]); }
      }
      block(m.color(CREAM), x - step / 2, HALF + 0.1, 0.1, 0.8, TOP - HALF - 1, 0.5);
      block(m.color(STONE), x - step / 2, 0, 0.1, 1.1, HALF - 0.6, 0.5);
    }
  });
}

/** Portico of the Partal, which opens to its pool, with the Tower of the Ladies behind. */
function partal(m: Model) {
  const r = ring("partal"), x1 = Math.max(...r.map((p) => p[0])), x0 = Math.min(...r.map((p) => p[0])), z0 = -90.7, z1 = Math.max(...r.map((p) => p[1]));
  const front = z0 + 5.4, mid = x0 + 14;
  m.color(FLOOR).box((mid + x1) / 2, 0, (z0 + front) / 2, x1 - mid, 0.4, front - z0);
  m.color(PLASTER).box((mid + x1) / 2, 0, z0 + 0.7, x1 - mid, 6, 0.8);
  gallery(m, [[mid, front], [x1, front]], 5.7, 5);
  hip(m, [[mid, z0], [x1, z0], [x1, front], [mid, front]], 6, 0.3);
  house(m, [[x0, z0], [mid, z0], [mid, front], [x0, front]], 6.5);
  house(m, [[x0, front], [x0 + 5, front], [x0 + 5, z1], [x0, z1]], 5.5);
  const top = ring("damas");
  m.color(CLAY).prism(top, 0, 13);
  windows(m, top, 9.6, 2.4);
  hip(m, top, 13, 0.3);
}
function church(m: Model) {
  const r = ring("church");
  m.color(PLASTER).prism(r, 0, 10);
  windows(m, r, 6.5, 5, 1, 2);
  // A nave and a transept.
  hip(m, [[2, 12], [36.9, 20.5], [34.6, 31.9], [-0.6, 24.5]], 10, 0.4);
  hip(m, [[20.7, 9.8], [31.4, 12], [28, 36.8], [15.5, 34.2]], 10, 0.4);
}
/** The old convent of San Francisco. */
function parador(m: Model) {
  for (const [name, h] of [["parador1", 7], ["parador2", 4.5], ["parador3", 7], ["parador4", 10.5], ["parador5", 10.5]] as const) house(m, ring(name), h, { roof: h > 10 ? hip : eaves });
  // The block around its court, and the long wing to the east.
  const main: P2[] = [[206.3, 70.9], [231.8, 77.8], [224.2, 106.8], [198.2, 99.7]], [, court] = plan.parador as P2[][], ridge = inset(main, 3.5);
  m.color(PLASTER).loft([{ ring: main, y: 0 }, { ring: main, y: 8 }], { top: false });
  windows(m, main, 5.4);
  m.color(TILE).loft([{ ring: inset(main, -0.4), y: 8 }, { ring: ridge, y: 9.6 }], { top: false });
  m.flat(ridge, 9.6, [court]);
  for (const [a, b] of sides(court)) on(m, [b, a], 0, (l) => m.color(CREAM).quad([-l / 2, 0, 0], [l / 2, 0, 0], [l / 2, 9.6, 0], [-l / 2, 9.6, 0]));
  house(m, [[229.7, 95.3], [256.8, 107.7], [251.8, 117.8], [224.5, 105.2]], 7);
}

/**
 * Towers and how high they rise over the ground inside the walls. The Torre de la Vela (26.8 m) and the
 * Torre del Homenaje (26 m) have published heights, which count from the foot of the hill, as do the 45 m
 * of the Torre de Comares. The rest are estimates.
 */
const TOWERS: [name: Parameters<typeof ring>[0], height: number, wall?: string][] = [
  ["vela", 24, EARTH], ["homenaje", 23, EARTH], ["quebrada", 20, EARTH], ["hueca", 14, EARTH], ["armas", 13, EARTH], ["polvora", 9, EARTH], ["sultana", 10, EARTH], ["hidalgos", 9, EARTH], ["ortiz", 10, EARTH], ["alquiza", 10, EARTH], ["cubo", 7, EARTH],
  ["mohamed", 11], ["picos", 14], ["cadi", 11], ["cautiva", 14], ["infantas", 15], ["carrera", 7], ["agua", 11], ["arce", 9], ["baltasar", 9], ["sieteSuelos", 10], ["capitan", 9], ["bruja", 9], ["cabezas", 9], ["abencerrajes", 8], ["carros", 7], ["barba", 7], ["rocas", 6],
];
/** What the walls run into. */
const SOLID = [...TOWERS.map(([name]) => name), "justicia", "nasrid", "partal", "damas", "machucaGallery", "machuca"] as const;

function walls(m: Model) {
  const outer = ring("wall"), fort = ring("alcazaba"), taken = SOLID.map(ring);
  const blocked = (p: P2) => taken.some((r) => near(p, r, 0.8));
  rampart(m.color(CLAY), sides(outer), 7, { skip: blocked });
  rampart(m.color(EARTH), sides(fort), 9, { skip: (p) => blocked(p) || sides(outer).some((s) => near(p, s, 0.8)), merlons: 3.4 });
  // What is left of the houses of the guards, in the middle of the fortress.
  const yard = inset(ring("plaza"), 2.5), size = 6;
  for (let i = 0; i < 14; i++) for (let k = 0; k < 9; k++) {
    const x = -245 + i * size, z = -80 + k * size;
    m.color("#c9a27c");
    if (near([x, z], yard, 0) && near([x + size, z], yard, 0) && (i * 5 + k * 3) % 7) m.box(x + size / 2, -0.5, z, size, 1.5, 0.6);
    if (near([x, z], yard, 0) && near([x, z + size], yard, 0) && (i * 3 + k * 5) % 6) m.box(x, -0.5, z + size / 2, 0.6, 1.5, size);
  }
}
/** The great gate of the south side, with its horseshoe arch. */
function justice(m: Model) {
  const r = ring("justicia");
  tower(m, r, 16, { lit: [] });
  // Its front is the widest wall to the south.
  const front = sides(r).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 10).reduce((p, q) => (q[0][1] + q[1][1] > p[0][1] + p[1][1] ? q : p));
  on(m, front, 0, () => { door(m, 0, 6, 10.5, BRICK); m.at(0, 0, 0.05, () => door(m, 0, 3.2, 6)); });
}
function wine(m: Model) {
  const r = ring("vino");
  m.color(PLASTER).prism(r, 0, 8.5);
  hip(m, r, 8.5, 0.25);
  const long = box(r);
  for (const s of [0, Math.PI]) m.at(long.x, 0, long.z, () => m.at(0, 0, Math.min(long.w, long.d) / 2, () => { door(m, 0, 4.4, 6.4, BRICK); m.at(0, 0, 0.05, () => door(m, 0, 3, 5)); door(m, -0.7, 0.9, 1.6, GLASS, 6.6); door(m, 0.7, 0.9, 1.6, GLASS, 6.6); }), long.turn + (long.w < long.d ? Math.PI / 2 : 0) + s);
}

const piece = (name: Parameters<typeof ring>[0], build: Monument["build"]) => ({ mask: [ring(name)], build });

export default monument({
  lat: 37.17661, lon: -3.58945, size: 600, face: 330,
  mask: [ring("nasrid"), ring("mexuar"), ring("mexuarEast"), ring("comares"), ring("machucaGallery")],
  build: comares,
  more: [
    { mask: [ring("lionsNorth"), ring("lionsSouth")], build: lions },
    { mask: [ring("lindaraja"), ring("peinador"), ring("reja")], build: lindaraja },
    { mask: [carlos], build: charles },
    { mask: [ring("partal"), ring("damas")], build: partal },
    piece("oratory", (m) => house(m, ring("oratory"), 5)),
    piece("church", church),
    { mask: [plan.parador[0] as P2[]], build: parador },
    piece("vino", wine),
    piece("justicia", justice),
    ...TOWERS.map(([name, h, wall]) => piece(name, (m) => tower(m, ring(name), h, { wall }))),
    { mask: [ring("alcazaba")], long: true, build: walls },
  ],
});

import { band, pane, sector, straight } from "../europe";
import { monument } from "../landmark";
import type { Model, P2, P3 } from "../model";

const STONE = "#ebe7dc", TRIM = "#d8d1c0", ROOF = "#66707c", BRICK = "#c98468", SAND = "#e0cda6", ROCK = "#b3ae9f", CRAG = "#a29d8f", WOOD = "#8c9f72", FIR = ["#67815f", "#728b66", "#5d7859"], ROAD = "#cbc3b2", FULL = Math.PI * 2;
/** The castle follows its ridge, which runs from west-south-west to east-north-east. */
const TURN = -0.4084, MOVE: P2 = [16.25, -10.3];
/** Level of the lower court. The real rock stands far higher over the valley. */
const G = 24;

const noise = (i: number, k: number) => Math.sin(i * 12.99 + k * 78.23) * 0.5 + Math.sin(i * 4.13 + k * 2.71) * 0.5;
const N = 40;
/** Outline of the rock at a height from 0 to 1. */
const outline = (k: number): P2[] => Array.from({ length: N }, (_, i) => {
  const t = (i / N) * FULL, c = Math.cos(t), s = Math.sin(t), f = (c ** 4 + s ** 4) ** -0.25, w = 1 - k, rough = 1 + noise(i, Math.round(k * 9)) * 0.045 * Math.min(1, w * 3);
  return [-19 + c * f * (76 + w * 17) * rough, 3 + s * f * (28 + w * 20) * rough];
});
const cos = Math.cos(TURN), sin = Math.sin(TURN);

/** Runs `make` in front of a wall that goes from a to b, to the right as seen from outside. */
const wall = (m: Model, a: P2, b: P2, make: (length: number) => void) => m.at(a[0], 0, a[1], () => make(Math.hypot(b[0] - a[0], b[1] - a[1])), Math.atan2(b[1] - a[1], b[0] - a[0]));
/** Rows of round windows, alone or in groups of two or three under one sill. */
function windows(m: Model, a: P2, b: P2, rows: [y: number, h: number, group?: number][], step: number, margin = 1.6) {
  wall(m, a, b, (l) => {
    const n = Math.max(1, Math.round((l - margin * 2) / step));
    for (const [y, h, group = 1] of rows) for (let i = 0; i < n; i++) {
      const x = margin + ((l - margin * 2) * (i + 0.5)) / n;
      for (let g = 0; g < group; g++) pane(m, x + (g - (group - 1) / 2) * 0.95, y, 0.05, 0.75, h, true);
      m.color(TRIM);
      band(m, straight(x, 0), [-group * 0.48 - 0.15, group * 0.48 + 0.15], y - 0.3, y, -0.25, 0, { ends: false, back: false });
    }
  });
}
/** Walls from a ring, with a course that sticks out under the eaves. */
function block(m: Model, ring: P2[], y0: number, y1: number, color = STONE, top = false) {
  m.color(color).loft([{ ring, y: y0 }, { ring, y: y1 }], { top });
}
const box = (x0: number, x1: number, z0: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** Pitched roof over a box with its walls up to the ridge. `along` is the direction of the ridge. */
function house(m: Model, x0: number, x1: number, z0: number, z1: number, y0: number, eaves: number, ridge: number, { along = "x", hip = 0, color = STONE } = {}) {
  block(m, box(x0, x1, z0, z1), y0, eaves, color);
  const [w, d] = [x1 - x0, z1 - z0], alongX = along === "x", l = alongX ? w : d, t = alongX ? d : w;
  m.at((x0 + x1) / 2, eaves, (z0 + z1) / 2, () => {
    m.color(ROOF).gable(0, 0, 0, l + (hip ? 0.8 : -0.5), t + 0.8, ridge - eaves, hip);
    if (hip) return void m.flat(box(-l / 2 - 0.4, l / 2 + 0.4, -t / 2 - 0.4, t / 2 + 0.4), 0, [], true);
    // Gable walls stand a little higher than the roof.
    for (const s of [-1, 1]) m.at(0, 0, 0, () => {
      const at = (z: number, y: number, x: number): P3 => [x, y, z], e = l / 2, h = ridge - eaves;
      m.color(color);
      m.tri(at(t / 2 + 0.4, 0, e), at(-t / 2 - 0.4, 0, e), at(0, h + 0.7, e));
      m.tri(at(-t / 2 - 0.4, 0, e - 0.6), at(t / 2 + 0.4, 0, e - 0.6), at(0, h + 0.7, e - 0.6));
      m.color(TRIM);
      m.quad(at(t / 2 + 0.4, 0, e), at(0, h + 0.7, e), at(0, h + 0.7, e - 0.6), at(t / 2 + 0.4, 0, e - 0.6));
      m.quad(at(-t / 2 - 0.4, 0, e), at(-t / 2 - 0.4, 0, e - 0.6), at(0, h + 0.7, e - 0.6), at(0, h + 0.7, e));
    }, s < 0 ? Math.PI : 0);
  }, alongX ? 0 : Math.PI / 2);
}
/** Round turret: shaft, gallery that sticks out, and a pointed roof. */
function turret(m: Model, x: number, z: number, r: number, y0: number, eaves: number, top: number, { sides = 12, flare = 0.45, battlements = false, lights = 6, color = STONE } = {}) {
  m.at(x, 0, z, () => {
    const g = eaves - r * 1.1, big = r + flare;
    sector(m.color(color), [[r, y0], [r, g - flare * 1.6]], sides, 0, FULL);
    sector(m.color(TRIM), [[r, g - flare * 1.6], [big, g]], sides, 0, FULL);
    sector(m.color(color), [[big, g], [big, eaves]], sides, 0, FULL);
    for (let i = 0; i < lights; i++) m.at(0, 0, 0, () => pane(m, 0, g + 0.3, big * Math.cos(Math.PI / sides) + 0.06, Math.min(0.8, r * 0.4), (eaves - g) * 0.72, true), ((i + 0.5) / lights) * FULL);
    if (battlements) {
      for (let i = 0; i < 10; i++) m.at(0, 0, 0, () => m.color(TRIM).box(big - 0.2, eaves, 0, 0.45, 0.9, big * 0.34), (i / 10) * FULL);
      m.color(TRIM).flat(Array.from({ length: sides }, (_, i): P2 => [Math.cos((i / sides) * FULL) * big, Math.sin((i / sides) * FULL) * big]), eaves);
      sector(m.color(ROOF), [[big * 0.78, eaves], [0, top]], sides, 0, FULL);
    } else sector(m.color(ROOF), [[big * 0.9, eaves - 0.2], [big + 0.35, eaves - 0.1], [big * 0.5, eaves + (top - eaves) * 0.5], [0, top]], sides, 0, FULL);
    sector(m.color("#cdb56a"), [[0.09, top - 0.3], [0.09, top + 1.6], [0, top + 1.8]], 4, 0, FULL);
  });
}
/** Dormers along a roof that rises `slope` per metre from the wall. */
function dormers(m: Model, a: P2, b: P2, y: number, depth: number, slope: number, n: number, size = 1.3) {
  wall(m, a, b, (l) => {
    for (let i = 0; i < n; i++) m.at(((i + 0.5) / n) * l, y, -depth, () => {
      const h = size * 1.1, back = -(h + size * 0.9) / slope, w = size / 2;
      m.color(STONE).quad([-w, 0, 0], [w, 0, 0], [w, h, 0], [-w, h, 0]);
      m.tri([w, 0, 0], [w, h, -h / slope], [w, h, 0]);
      m.tri([-w, 0, 0], [-w, h, 0], [-w, h, -h / slope]);
      pane(m, 0, 0.25, 0.04, size * 0.5, h * 0.85, true);
      m.color(STONE).tri([-w, h, 0], [w, h, 0], [0, h + size * 0.9, 0]);
      m.color(ROOF).quad([w + 0.15, h - 0.1, 0.15], [w + 0.15, h - 0.1, -h / slope], [0, h + size * 0.95, back], [0, h + size * 0.95, 0.15]);
      m.quad([-w - 0.15, h - 0.1, -h / slope], [-w - 0.15, h - 0.1, 0.15], [0, h + size * 0.95, 0.15], [0, h + size * 0.95, back]);
    });
  });
}

function rock(m: Model) {
  // The top slopes down to the west, below the main building.
  const top = (x: number) => G - 9 * Math.min(1, Math.max(0, (-28 - x) / 45));
  const levels = [0, 0.18, 0.42, 0.7, 0.9, 1], rings = levels.map((k) => outline(k).map(([x, z], i): P3 => [x, top(x) * k + (k > 0 && k < 1 ? noise(i * 3, k * 7) * 1.1 : 0), z]));
  for (let k = 1; k < rings.length; k++) for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, bare = Math.sin(i * 0.8 + k * 0.9) * 0.5 + noise(i, k) * 0.25 + k * 0.3;
    m.color(k === 1 || bare < 0.8 ? WOOD : bare < 1.4 ? ROCK : CRAG).quad(rings[k - 1][i], rings[k][i], rings[k][j], rings[k - 1][j]);
  }
  m.color(WOOD).slope(outline(1), ([x]) => top(x));
  // Firs on the slopes.
  for (let i = 0; i < 92; i++) {
    const a = i * 7 % N, k = 0.06 + ((i * 0.618) % 1) * 0.62, ring = outline(k), [x, z] = ring[a], [u, v] = ring[(a + 1) % N], f = (i * 0.37) % 1;
    const px = x + (u - x) * f, pz = z + (v - z) * f, h = 8 + ((i * 0.77) % 1) * 5;
    // Keeps the road and the gate free.
    if ((pz < -26 && k > 0.12) || px > 52 || (px < -95 && pz < -15)) continue;
    m.color(FIR[i % 3]).lathe(px, top(px) * k - 1, pz, [[2.3, 1], [0.9, h * 0.5], [1.5, h * 0.5], [0, h]], 6, i);
  }
  // Road from the village, along the north side up to the bastion before the gate.
  const way: P3[] = [[-108, 0.2, -30], [-92, 1.5, -46], [-60, 5, -49], [-20, 10, -48], [20, 15.5, -46], [44, 19, -41], [60, 21.5, -30], [66, 23, -14], [66, G, -4]];
  const side = way.map((p, i): P2 => { const a = way[Math.max(0, i - 1)], b = way[Math.min(way.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]); return [(-(b[2] - a[2]) / l) * 2.7, ((b[0] - a[0]) / l) * 2.7]; });
  const edge = (i: number, k: number, y: number): P3 => [way[i][0] + side[i][0] * k, y, way[i][2] + side[i][1] * k];
  for (let i = 1; i < way.length; i++) {
    const [h, j] = [way[i - 1][1], way[i][1]];
    m.color(ROAD).quad(edge(i - 1, 1, h), edge(i, 1, j), edge(i, -1, j), edge(i - 1, -1, h));
    m.color(ROCK).quad(edge(i, -1, 0), edge(i - 1, -1, 0), edge(i - 1, -1, h + 0.8), edge(i, -1, j + 0.8));
    m.quad(edge(i - 1, -0.99, h), edge(i, -0.99, j), edge(i, -0.99, j + 0.8), edge(i - 1, -0.99, h + 0.8));
    m.quad(edge(i - 1, 1, 0), edge(i, 1, 0), edge(i, 1, j), edge(i - 1, 1, h));
  }
  // Round bastion before the gate.
  const arc = Array.from({ length: 13 }, (_, i): P2 => { const a = -Math.PI / 2 + (i / 12) * Math.PI; return [55 + Math.cos(a) * 15, 5 + Math.sin(a) * 15]; });
  m.color(ROCK);
  for (let i = 1; i < arc.length; i++) {
    const [a, b] = [arc[i], arc[i - 1]], open = b[1] < -3 && b[0] > 58;
    m.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], open ? G : G + 0.9, b[1]], [a[0], open ? G : G + 0.9, a[1]]);
    if (!open) m.quad([b[0] - 0.05, G, b[1]], [a[0] - 0.05, G, a[1]], [a[0] - 0.05, G + 0.9, a[1]], [b[0] - 0.05, G + 0.9, b[1]]);
  }
  m.color(ROAD).flat([[46, -10], ...arc, [46, 20]], G + 0.05);
}

function gatehouse(m: Model) {
  const y = G;
  for (const [z0, z1] of [[-13, -2.5], [11.7, 22.3]]) {
    house(m, 41.2, 47.4, z0, z1, y - 2, y + 11, y + 13.5, { along: "z", hip: 2.4, color: BRICK });
    windows(m, [47.4, z1], [47.4, z0], [[y + 2.6, 1.9, 2], [y + 7, 2, 2]], 4, 1);
    windows(m, [41.2, z0], [41.2, z1], [[y + 2.6, 1.9], [y + 7, 2]], 3.2, 1);
  }
  // Middle part with the gate, under a stepped gable.
  const [x0, x1, z0, z1] = [40.2, 48.6, -2.5, 11.7], mid = 4.6;
  block(m, box(x0, x1, z0, z1), y - 2, y + 16.5, BRICK);
  m.color(ROOF).at((x0 + x1) / 2, y + 16.5, mid, () => m.gable(0, 0, 0, z1 - z0 + 0.6, x1 - x0 + 0.4, 3.4, 2.5), Math.PI / 2);
  for (const x of [x1 - 0.4, x0 + 0.4]) {
    m.color(BRICK);
    [[7.6, 16.5, 19.2], [5.2, 19.2, 21], [2.8, 21, 22.8]].forEach(([w, a, b]) => m.box(x, y + a, mid, 0.8, b - a, w));
    m.color(SAND);
    [[7.9, 19.2], [5.5, 21], [3.1, 22.8]].forEach(([w, h]) => m.box(x, y + h, mid, 1, 0.3, w));
  }
  for (const [a, b] of [[[x1, z1], [x1, z0]], [[x0, z0], [x0, z1]]] as [P2, P2][]) {
    wall(m, a, b, (l) => {
      const c = l / 2;
      m.color(SAND).box(c, y, 0.25, 6, 7.6, 0.5);
      pane(m, c, y, 0.56, 3.6, 6, true, "#5f4d3f");
      // Balcony and the coat of arms over the gate.
      m.color(SAND).box(c, y + 8.4, 0.7, 5, 1.1, 1.4);
      for (const s of [-1.6, 0, 1.6]) pane(m, c + s, y + 9.8, 0.06, 1, 2.6, true);
      m.color(SAND).box(c, y + 13.2, 0.1, 2.2, 2.4, 0.3);
      for (const s of [-1, 1]) for (const h of [3, 9.8, 13]) pane(m, c + s * 5.3, y + h, 0.06, 1.1, 2.2, true);
      for (const h of [8.1, 12.6, 16.2]) m.color(SAND).box(c, y + h, 0.05, l + 0.2, 0.35, 0.3);
    });
  }
  for (const [x, z] of [[47.6, -13.1], [47.9, 22.7]]) turret(m, x, z, 2.3, y - 6, y + 18, y + 21.5, { battlements: true });
}

function palace(m: Model) {
  const y = G, eaves = y + 33, ridge = y + 45.5;
  // Long part, in line with the courts.
  block(m, box(-64, -30.4, -6.2, 9), y - 10, eaves);
  m.color(ROOF);
  m.quad([-65, eaves, 9.4], [-30.7, eaves, 9.4], [-30.7, ridge, 1.4], [-65, ridge, 1.4]);
  m.quad([-30.7, eaves, -6.6], [-65, eaves, -6.6], [-65, ridge, 1.4], [-30.7, ridge, 1.4]);
  m.color(STONE).tri([-30.3, eaves, 9.5], [-30.3, eaves, -6.7], [-30.3, ridge + 0.8, 1.4]);
  m.tri([-31, eaves, -6.7], [-31, eaves, 9.5], [-31, ridge + 0.8, 1.4]);
  m.color(TRIM);
  m.quad([-30.3, eaves, 9.5], [-30.3, ridge + 0.8, 1.4], [-31, ridge + 0.8, 1.4], [-31, eaves, 9.5]);
  m.quad([-31, eaves, -6.7], [-31, ridge + 0.8, 1.4], [-30.3, ridge + 0.8, 1.4], [-30.3, eaves, -6.7]);
  // Western part, slightly turned, with the throne hall.
  const [a, b, c, d]: P2[] = [[-88.1, -4.3], [-63.9, -9.3], [-63.5, 12.9], [-83.5, 17.1]], p: P2 = [-85.8, 6.4], q: P2 = [-63.7, 1.8];
  const up = ([x, z]: P2, h: number): P3 => [x, h, z];
  block(m, [a, b, c, d], y - 14, eaves);
  m.color(ROOF);
  m.quad(up([d[0], d[1] + 0.4], eaves), up([c[0], c[1] + 0.4], eaves), up(q, ridge + 0.5), up(p, ridge + 0.5));
  m.quad(up([b[0], b[1] - 0.4], eaves), up([a[0], a[1] - 0.4], eaves), up(p, ridge + 0.5), up(q, ridge + 0.5));
  m.color(STONE).tri(up(b, eaves), up(q, ridge + 0.5), up(c, eaves));
  const out = ([x, z]: P2, k: number): P2 => [x - 0.35 * k, z + 0.08 * k];
  m.tri(up(out(a, 1), eaves), up(out(d, 1), eaves), up(out(p, 1), ridge + 1.1));
  m.tri(up(d, eaves), up(a, eaves), up(p, ridge + 1.1));
  m.color(TRIM);
  m.quad(up(out(d, 1), eaves), up(d, eaves), up(p, ridge + 1.1), up(out(p, 1), ridge + 1.1));
  m.quad(up(a, eaves), up(out(a, 1), eaves), up(out(p, 1), ridge + 1.1), up(p, ridge + 1.1));

  const rows: [number, number, number][] = [[y - 4, 1.4, 1], [y + 3, 2, 2], [y + 9, 2, 2], [y + 15.5, 2.2, 2], [y + 21.5, 3, 3], [y + 27.8, 2.4, 2]];
  const upper = rows.slice(1);
  windows(m, d, [-65.6, 13.4], rows, 4.6);
  windows(m, [-57, 9], [-30.4, 9], [[y + 21.5, 3, 3], [y + 27.8, 2.4, 2]], 4.6);
  windows(m, [-57, 9], [-46, 9], [[y + 3, 2, 2], [y + 9, 2, 2], [y + 15.5, 2.2, 2]], 4.6);
  windows(m, [-46.2, -6.2], [-59.4, -6.2], upper, 4.4);
  windows(m, [-73, -7.45], a, rows, 4.6);
  windows(m, [-30.4, 9], [-30.4, -6.2], upper.slice(3), 4.4);
  windows(m, [-30.4, 6], [-30.4, -3], [[y + 35, 2.2, 2]], 4.4);
  // Front to the west: a balcony on two floors before the throne hall.
  windows(m, a, d, [rows[0], rows[1], rows[2], rows[5]], 4.6);
  windows(m, [-86.6, 2.8], [-84.9, 10.4], [[y + 34.5, 3, 3]], 5);
  wall(m, a, d, (l) => {
    const x = l / 2;
    m.color(TRIM).loft([{ ring: box(x - 4, x + 4, -0.1, 0.3), y: y + 11.6 }, { ring: box(x - 5, x + 5, -0.1, 2.2), y: y + 14.5 }, { ring: box(x - 5, x + 5, -0.1, 2.2), y: y + 15.6 }], { bottom: true });
    for (const h of [15.6, 21.2]) for (let i = 0; i < 6; i++) m.color(STONE).box(x - 4.75 + i * 1.9, y + h, 1.95, 0.4, 4.6, 0.4);
    for (const h of [20.2, 25.8]) m.color(STONE).box(x, y + h, 1.05, 10.2, 1, 2.3);
    m.color(ROOF).slope(box(x - 5.3, x + 5.3, 0, 2.5), ([, z]) => y + 28 - z * 0.45);
    for (const h of [15.8, 21.4]) for (const s of [-3, -1, 1, 3]) pane(m, x + s, y + h, 0.08, 1.3, 3.8, true);
  });
  // Courses that tie the floors together, and buttresses at the foot.
  const around: [P2, P2][] = [[a, d], [d, [-63.5, 12.9]], [[-59, 9], [-30.4, 9]], [[-30.4, 9], [-30.4, -6.2]], [[-30.4, -6.2], [-59.4, -6.2]], [b, a]];
  for (const [s, e] of around) wall(m, s, e, (l) => {
    m.color(TRIM);
    for (const [h, w] of [[eaves - 1.1, 0.45], [y + 20.2, 0.25]]) band(m, straight(0, 0), [0, l], h, h + (w > 0.3 ? 1 : 0.4), -w, 0, { ends: false, back: false });
  });
  for (const [s, e, n] of [[a, d, 4], [d, [-65, 13.2], 4]] as [P2, P2, number][]) wall(m, s, e, (l) => {
    for (let i = 0; i < n; i++) {
      const x = 0.8 + ((l - 1.6) * i) / (n - 1);
      m.color(STONE).loft([{ ring: box(x - 0.8, x + 0.8, 0, 2.4), y: y - 14 }, { ring: box(x - 0.8, x + 0.8, 0, 1.2), y: y - 2 }, { ring: box(x - 0.8, x + 0.8, 0, 0.1), y: y + 2 }], { top: false });
    }
  });
  const pitch = (ridge - eaves) / 7.8;
  dormers(m, d, [-66, 13.4], eaves + 2, 0.9, 1.15, 4);
  dormers(m, [-56, 9], [-32, 9], eaves + 2, 0.9, pitch, 5);
  dormers(m, [-32, -6.2], [-58, -6.2], eaves + 2, 0.9, pitch, 5);
  dormers(m, [-73, -7.45], a, eaves + 2, 0.9, 1.1, 3);
  dormers(m, [-54, 9], [-34, 9], eaves + 6.4, 3.7, pitch, 3, 1);
  dormers(m, [-34, -6.2], [-56, -6.2], eaves + 6.4, 3.7, pitch, 3, 1);
  for (const x of [-38, -50, -72]) m.color(TRIM).box(x, ridge - 1.5, x < -60 ? 3.6 : 1.4, 1.6, 3.6, 1);
  // Turrets on the corners of both gables.
  for (const [x, z] of [a, d]) turret(m, x, z, 0.95, eaves - 6, eaves + 4, eaves + 8.5, { sides: 8, flare: 0.3, lights: 4 });
  for (const z of [-6.2, 9]) turret(m, -30.4, z, 0.95, eaves - 6, eaves + 4, eaves + 8.5, { sides: 8, flare: 0.3, lights: 4 });

  // The high tower with its stairs, on the north side.
  m.at(-68, 0, -10, () => {
    m.color(STONE).lathe(0, 0, 0, [[4.5, y - 14], [4.1, y - 2], [4.1, y + 43]], 8, FULL / 16);
    for (let i = 0; i < 5; i++) for (const k of [2, 3, 4]) m.at(0, 0, 0, () => pane(m, 0, y + 3 + i * 7.6 + k * 0.8, 3.86, 0.8, 1.9, true), (k / 8) * FULL);
    m.color(TRIM).lathe(0, 0, 0, [[4.1, y + 43], [5, y + 45], [5, y + 46.2]], 16);
    for (let i = 0; i < 12; i++) m.at(0, 0, 0, () => m.box(4.8, y + 46.2, 0, 0.4, 0.9, 1.3), (i / 12) * FULL);
  });
  turret(m, -68, -10, 3, y + 46, y + 56, y + 68, { sides: 16, flare: 0.75, lights: 8 });
  turret(m, -65.4, -12.6, 1.1, y + 44, y + 52, y + 57, { sides: 8, flare: 0.3, lights: 4 });
  turret(m, -61.2, 11.6, 2.8, y - 8, y + 42, y + 53, { sides: 14, flare: 0.5, lights: 7 });
  for (let i = 0; i < 6; i++) m.at(-61.2, 0, 11.6, () => pane(m, 0, y + 1 + i * 6, 2.8, 0.8, 2, true), i % 2 ? 0.35 : -0.35);
  // Side buildings against the north and the south front.
  house(m, -45.8, -41.4, -12.2, -1.1, y - 6, y + 33, y + 39, { along: "z", hip: 2.2 });
  windows(m, [-41.4, -12.2], [-45.8, -12.2], upper, 3, 0.5);
  house(m, -41.4, -32.4, -10, -6, y - 4, y + 27.5, y + 29.5);
  windows(m, [-32.4, -10], [-41.4, -10], upper.slice(0, 4), 4, 0.6);
  house(m, -64, -59.5, -9.5, -1, y - 6, y + 32, y + 36, { along: "z", hip: 2.2 });
  windows(m, [-59.6, -9.5], [-63.6, -9.5], upper, 3, 0.5);
  block(m, box(-45.7, -35, 9, 12.8), y - 4, y + 18, STONE);
  m.color(ROOF).slope(box(-46, -34.7, 9, 13.2), ([, z]) => y + 20 - (z - 9) * 0.5);
  windows(m, [-45.7, 12.8], [-35, 12.8], [[y + 3, 2, 2], [y + 9, 2, 2], [y + 14, 2, 2]], 3.6, 0.6);
}

function courts(m: Model) {
  const y = G, high = y + 6;
  // Upper court on its terrace, with the stairs that lead to it.
  m.color(TRIM).prism([[-30.4, -6], [14.3, -6], [18.6, -4.9], [18.6, -1.9], [22, 1.8], [22, 6.9], [18.6, 10.2], [18.6, 14.2], [14, 14.2], [14, 22.6], [-30.4, 22.6]], y - 1, high);
  m.color(ROAD).flat([[18, -9.7], [41, -9.7], [41, 22.5], [14, 27], [14, 14]], y + 0.12);
  for (let i = 0; i < 6; i++) m.color(TRIM).box(24.2 - i * 0.9, y, 17, 0.9, i + 0.9, 5);
  // Wall around the lower court.
  m.color(STONE);
  for (const [a, b] of [[[4, 22.6], [14, 29]], [[14, 29], [43, 29]], [[43, 29], [47.6, 23]]] as [P2, P2][]) wall(m, a, b, (l) => {
    band(m.color(STONE), straight(0, 0), [0, l], y - 9, y + 3.2, -0.4, 0.4);
    for (let i = 0; i < l / 2 - 0.5; i++) m.box(1 + i * 2, y + 3.2, 0, 1.1, 0.8, 0.8);
  });

  // Connecting wing and the square tower.
  house(m, 23.3, 41.2, -13, -9.7, y - 6, y + 12, y + 14);
  windows(m, [41.2, -13], [23.3, -13], [[y + 3, 1.6], [y + 8, 2, 2]], 4);
  windows(m, [23.3, -9.7], [41.2, -9.7], [[y + 2, 3.2], [y + 8, 2, 2]], 4);
  block(m, box(14.3, 23.3, -14.2, -4.9), y - 8, y + 27);
  m.color(TRIM).loft([{ ring: box(14.3, 23.3, -14.2, -4.9), y: y + 27 }, { ring: box(13.6, 24.2, -15, -4.1), y: y + 29.5 }, { ring: box(13.6, 24.2, -15, -4.1), y: y + 32 }]);
  const corners = box(14.3, 23.3, -14.2, -4.9), edge = box(13.6, 24.2, -15, -4.1);
  for (let k = 0; k < 4; k++) {
    // From right to left the ring turns the other way.
    windows(m, corners[(k + 1) % 4], corners[k], [[y + 9, 1.8], [y + 15, 1.8], [y + 21.5, 2.8, 3]], 9, 0);
    wall(m, edge[(k + 1) % 4], edge[k], (l) => {
      for (let i = 0; i < 5; i++) m.color(STONE).box(0.6 + ((l - 1.2) * i) / 4, y + 32, -0.3, 1.2, 1, 0.6);
      for (let i = 0; i < 4; i++) pane(m, (l * (i + 0.5)) / 4, y + 29.8, 0.04, 0.8, 1.7, true);
    });
  }
  turret(m, 18.9, -9.6, 3.4, y + 32, y + 41.5, y + 45.5, { sides: 16, flare: 0.9, battlements: true, lights: 8 });

  // North side: gallery and the knights' house.
  house(m, -32.4, 14.3, -10, -6.1, y - 5, y + 17, y + 19.4);
  windows(m, [14.3, -10], [-1.1, -10], [[y + 3, 1.6], [y + 8, 2, 2], [y + 13, 2, 2]], 3.8);
  for (const [a, b] of [[-30, -17.7], [-7.6, 14.3]]) windows(m, [a, -6.1], [b, -6.1], [[high + 1, 3], [high + 7, 2, 2]], 3.7, 0.4);
  house(m, -17.7, -7.6, -19.1, -5.9, y - 8, y + 26.5, y + 32, { along: "z" });
  windows(m, [-7.6, -19.1], [-17.7, -19.1], [[y + 2, 1.6], [y + 8, 2, 2], [y + 14.5, 2, 2], [y + 20.5, 2.4, 3]], 4.4, 0.8);
  windows(m, [-10.6, -19.1], [-14.7, -19.1], [[y + 26.8, 2, 2]], 4, 0);
  windows(m, [-17.7, -5.9], [-7.6, -5.9], [[high + 1, 3], [high + 7, 2, 2], [y + 20.5, 2.2, 3]], 4.4, 0.8);
  house(m, -21.4, -17.7, -17.7, -6.2, y - 8, y + 24, y + 26.5, { along: "z", hip: 1.8 });
  house(m, -7.6, -1.1, -14.5, -6.2, y - 8, y + 24, y + 26.5, { hip: 2.6 });
  windows(m, [-1.1, -14.5], [-4, -14.5], [[y + 8, 2], [y + 14.5, 2], [y + 20, 2]], 3, 0.2);
  windows(m, [-18, -17.7], [-21.4, -17.7], [[y + 2, 1.6], [y + 8, 2, 2], [y + 14.5, 2, 2], [y + 20, 2, 2]], 3, 0.2);
  house(m, -27.6, -21.4, -15, -9.9, y - 8, y + 17, y + 19, { hip: 2 });
  windows(m, [-21.4, -15], [-27.6, -15], [[y + 3, 1.6], [y + 8, 2, 2], [y + 13, 2, 2]], 3, 0.4);
  turret(m, -6.3, -16, 1.9, y - 8, y + 31, y + 37, { sides: 10, flare: 0.35, lights: 5 });

  // South side: the bower.
  house(m, -28.3, -4.5, 12.8, 21.4, y - 6, y + 14, y + 19);
  windows(m, [-28.3, 21.4], [-19.4, 21.4], [[y + 2, 1.6], [y + 8.5, 2, 2]], 4, 0.6);
  windows(m, [-14.1, 21.4], [-4.5, 21.4], [[y + 2, 1.6], [y + 8.5, 2, 2]], 3.6, 0.6);
  windows(m, [-4.5, 21.4], [-4.5, 12.8], [[high + 1, 2.4], [y + 11, 2, 2]], 3.6, 0.6);
  house(m, -19.4, -14.1, 11.6, 24.6, y - 6, y + 15, y + 20.5, { along: "z" });
  windows(m, [-19.4, 24.6], [-14.1, 24.6], [[y + 1, 1.6], [y + 6, 2, 2], [y + 11.5, 2.2, 3]], 5, 0);
  block(m, box(-30.9, -25.6, 17.5, 22.8), y - 6, y + 18);
  m.color(ROOF).pyramid(-28.25, y + 18, 20.15, 6, 6, 6);
  windows(m, [-30.9, 22.8], [-25.6, 22.8], [[y + 2, 1.6], [y + 8, 2, 2], [y + 14, 2, 2]], 5, 0);
}

export default monument({
  lat: 47.5575073, lon: 10.7494837, size: 400,
  mask: [outline(0).map(([x, z]): P2 => [x * cos - z * sin + MOVE[0], x * sin + z * cos + MOVE[1]])],
  build(m) {
    m.at(MOVE[0], 0, MOVE[1], () => { rock(m); gatehouse(m); palace(m); courts(m); }, TURN);
  },
});

import { bay, sector, straight } from "../europe";
import { monument } from "../landmark";
import { rect, type Model, type P2, type P3 } from "../model";

const MARBLE = "#e6d9bd", PALE = "#f0e7d2", WARM = "#d8c5a0", ROCK = "#c6bba6", CLIFF = "#b3a78f", EARTH = "#c4baa2", WALL = "#d2c19c", GREEN = "#a3aa82";
/** The hill is really some 70 m high; here it stands low over a flat city. */
const TOP = 14, TURN = (-13 * Math.PI) / 180;
const FULL = Math.PI * 2;

/** Doric column. The shaft is a star, which reads as flutes. `cut` breaks it at a height. */
function doric(m: Model, x: number, y: number, z: number, h: number, r: number, cut = h) {
  m.at(x, y, z, () => {
    const star = (k: number): P2[] => Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * FULL, f = k * (i % 2 ? 1 : 0.88); return [Math.cos(a) * f, Math.sin(a) * f]; });
    const neck = h * 0.93, end = Math.min(cut, neck);
    m.color(MARBLE).loft([{ ring: star(r), y: 0 }, { ring: star(r * (1 - 0.23 * (end / neck))), y: end }], { top: cut < h });
    if (cut < h) return;
    sector(m.color(PALE), [[r * 0.77, neck], [r * 1.05, h * 0.965]], 10, 0, FULL);
    m.color(PALE).box(0, h * 0.965, 0, r * 2.15, h * 0.035, r * 2.15);
  });
}
function ionic(m: Model, x: number, y: number, z: number, h: number, r: number) {
  m.at(x, y, z, () => {
    sector(m.color(MARBLE), [[r * 1.35, 0], [r * 1.1, h * 0.05], [r, h * 0.06], [r * 0.85, h * 0.93]], 8, 0, FULL);
    m.color(PALE).box(0, h * 0.93, 0, r * 2.7, h * 0.07, r * 2.1);
  });
}
/** Steps that go down from a floor of `w` by `d`. */
const steps = (m: Model, w: number, d: number, n: number, high: number, wide: number) => {
  for (let i = 0; i < n; i++) m.color(i % 2 ? WARM : MARBLE).prism(rect(w + (n - 1 - i) * wide * 2, d + (n - 1 - i) * wide * 2), i * high, (i + 1) * high);
};

function parthenon(m: Model) {
  steps(m, 69.6, 31, 3, 0.55, 0.75);
  const F = 1.65, H = 10.45, X = 34, Z = 14.6;
  // Columns broken by the explosion of 1687, on the south side.
  const broken: Record<string, number> = { "0": 8.7, "4": 3.7, "9": 2.7, "13": 7.7 };
  const long = [-34, -30.1, -25.9, -21.6, -17.2, -12.9, -8.7, -4.3, 0, 4.4, 8.7, 13, 17.3, 21.6, 25.9, 30.2, 34];
  for (const x of long) {
    doric(m, x, F, -Z, H, 0.95);
    doric(m, x, F, Z, H, 0.95, broken[Math.round(x)]);
  }
  for (const x of [-X, X]) for (const z of [-10.8, -6.5, -2.2, 2.2, 6.5, 10.8]) doric(m, x, F, z, H, 0.95);
  // Porches behind the two fronts.
  m.color(MARBLE).box(-26.5, F, 0, 7, 0.7, 22).box(5, F, 0, 58, 0.7, 22);
  for (const z of [-10, -6.1, -2, 2, 6.1, 10]) {
    doric(m, -28.9, F + 0.7, z, 9.9, 0.82);
    const cut = { "-10": 3.6, "-6": 5.6, "-2": 7.6 }[Math.round(z)];
    doric(m, 28.9, F + 0.7, z, 9.9, 0.82, cut);
  }
  m.color(PALE).box(-28.9, F + 10.6, 0, 1.7, 1.5, 22).box(28.9, F + 10.6, 6, 1.7, 1.3, 10);

  // Entablature: architrave, frieze with its triglyphs and cornice, with the gap in the south.
  const y0 = F + H, line = (cx: number, cz: number, w: number, turn: number, ends = [true, true]) => m.at(cx, 0, cz, () => {
    m.color(PALE).box(0, y0, 0, w, 1.35, 1.9);
    m.color(WARM).box(0, y0 + 1.35, -0.05, w, 1.36, 1.7);
    m.color(PALE).box(0, y0 + 2.71, 0.15, w + (ends[0] && ends[1] ? 1 : 0.6), 0.5, 2.6);
    const n = Math.round(w / 2.15);
    for (let i = 0; i <= n; i++) {
      const half = 0.42, front = 1.06, x = -w / 2 + half + ((w - half * 2) * i) / n;
      m.color(PALE).quad([x - half, y0 + 1.35, front], [x + half, y0 + 1.35, front], [x + half, y0 + 2.71, front], [x - half, y0 + 2.71, front]);
      m.quad([x + half, y0 + 1.35, front], [x + half, y0 + 1.35, 0.7], [x + half, y0 + 2.71, 0.7], [x + half, y0 + 2.71, front]);
      m.quad([x - half, y0 + 1.35, 0.7], [x - half, y0 + 1.35, front], [x - half, y0 + 2.71, front], [x - half, y0 + 2.71, 0.7]);
    }
  }, turn);
  line(0, -Z, 69.8, Math.PI);
  line(-19.7, Z, 30.4, 0, [true, false]);
  line(26.1, Z, 17.6, 0, [false, true]);
  line(-X, 0, 27.3, Math.PI / 2);
  line(X, 0, 27.3, -Math.PI / 2);

  // The western gable still stands; of the eastern one only the corners are left.
  const G = y0 + 3.21, slope = (z: number) => 4.3 * (1 - Math.abs(z) / 16.4);
  const gable = (x: number, from: number, to: number, side: number) => {
    const at = (z: number, dx: number, up = 0): P3 => [x + dx, G + slope(z) + up, z], cut = from < 0 && to > 0 ? [from, 0, to] : [from, to];
    m.color(WARM);
    for (let i = 1; i < cut.length; i++) for (const d of [0.55, -0.55]) {
      const [a, b] = d > 0 ? [cut[i], cut[i - 1]] : [cut[i - 1], cut[i]];
      m.quad([x + d, G, a], [x + d, G, b], at(b, d), at(a, d));
    }
    m.color(PALE);
    for (let i = 1; i < cut.length; i++) m.beam(at(cut[i - 1], side * 0.35, 0.2), at(cut[i], side * 0.35, 0.2), 2, 0.6);
    for (const z of [from, to]) if (Math.abs(z) < 15) m.color(WARM).quad(...(z !== from ? [[x - 0.55, G, z], [x + 0.55, G, z], at(z, 0.55), at(z, -0.55)] : [[x + 0.55, G, z], [x - 0.55, G, z], at(z, -0.55), at(z, 0.55)]) as [P3, P3, P3, P3]);
  };
  gable(-X, -16, 16, -1);
  gable(X, 8.4, 16, 1);
  gable(X, -16, -9.4, 1);
  // A few of the figures on them.
  for (const [x, z, h] of [[-35, 2.4, 2.6], [-35, 3.6, 2.2], [35, -11, 1.2], [35, 12.2, 1.1], [35, 10.6, 1.5]]) m.color(PALE).lathe(x, G, z, [[0.45, 0], [0.5, h * 0.5], [0.2, h]], 6);

  // Walls of the cella: whole in the west, broken in the middle.
  const C = F + 0.7;
  m.at(-24.2, 0, 0, () => bay(m, straight(0, 0), -10.8, 10.8, C, C + 10.2, { w: 4.6, top: C + 8.2, shape: "flat", depth: 1.2, back: true }, WARM, PALE), Math.PI / 2);
  for (const z of [-10.7, 10.7]) m.color(WARM).box(-23.6, C, z, 1.3, 10.2, 0.4);
  m.color(PALE).box(-23.6, C + 10.2, 0, 1.5, 0.5, 21.8);
  const wall = (z: number, blocks: [number, number, number][]) => blocks.forEach(([a, b, h], i) => m.color(i % 2 ? WARM : MARBLE).box((a + b) / 2, C, z, b - a, h, 1.2));
  wall(-10.4, [[-23, -20, 10.2], [-20, -16.6, 7.8], [-16.6, -14, 5.4], [-14, -9, 3.6], [-9, 2, 1.6], [2, 14, 2.6], [14, 24, 1.4]]);
  wall(10.4, [[-23, -20.4, 9], [-20.4, -17, 6.6], [-17, -12, 5], [-12, -7, 3.4], [-7, 1.4, 2], [16, 24, 1.2]]);
  m.color(MARBLE).box(-8, C, 0, 1.2, 1, 20);
  // Blocks and drums laid out around the works.
  for (const [x, z, a, k] of [[-6, 19.5, 0.3, 1.8], [2, 21, 1, 2.2], [9, 19.8, 0.1, 1.4], [15, 22, 0.7, 2], [39.5, 5, 0.4, 1.6], [41, -8, 1.1, 2], [-12, -21.5, 0.5, 1.6], [6, -22, 0.2, 2]]) m.at(x, 0, z, () => m.color(PALE).box(0, 0, 0, k, k * 0.45, 1), a);
}

/** The Erechtheion: a cella on uneven ground, and its porch with the maidens. */
function erechtheion(m: Model) {
  steps(m, 22.4, 12.6, 3, 0.35, 0.5);
  const y = 1.05, H = 6.8;
  for (const [x, z, w, d, h] of [[0, 5.6, 20, 0.9, H], [0, -5.6, 20, 0.9, H], [8, 0, 0.9, 10.4, 5]] as const) m.color(WARM).box(x, y, z, w, h, d);
  // Western wall, with half columns over a plinth and three windows between them.
  m.at(-10, y, 0, () => {
    m.color(WARM).box(0, 0, 0, 0.9, 3, 12);
    for (const [k, z] of [-3.6, -1.2, 1.2, 3.6].entries()) { ionic(m, -0.3, 3, z, 3.8, 0.34); if (k < 3) m.color(WARM).box(0, 3, z + 1.2, 0.5, 0.9, 1.7); }
    for (const z of [-5.3, 5.3]) m.color(WARM).box(0, 3, z, 0.9, 3.8, 1.3);
  });
  for (const z of [-5.3, -3.2, -1.1, 1.1, 3.2, 5.3]) ionic(m, 10.6, y, z, H, 0.42);
  m.color(PALE);
  for (const z of [-5.6, 5.6]) m.box(0, y + H, z, 22.4, 1.5, 1.1);
  for (const x of [-10, 10.6]) m.box(x, y + H, 0, 1.1, 1.5, 10.2);
  // North porch, taller and lower down the slope.
  m.at(-6.7, -0.2, -10, () => {
    m.color(MARBLE).box(0, 0, 0, 12.4, 0.9, 8);
    for (const x of [-5, -1.7, 1.7, 5]) ionic(m, x, 0.9, -3, 7.6, 0.45);
    for (const x of [-5, 5]) ionic(m, x, 0.9, 0.6, 7.6, 0.45);
    m.color(PALE).box(0, 8.5, -0.2, 11.8, 1.5, 7.4);
    m.color(WARM).gable(0, 10, -0.2, 12.2, 7.8, 1.6);
  });
  // The six maidens carry the roof on their heads.
  m.at(-7, 0, 8.4, () => {
    m.color(WARM).box(0, 0, 0, 6.4, 2.9, 4.4);
    for (const [x, z] of [[-2.5, 1.5], [-0.85, 1.5], [0.85, 1.5], [2.5, 1.5], [-2.5, -0.3], [2.5, -0.3]]) {
      m.at(x, 0, z, () => sector(m.color(PALE), [[0.46, 2.9], [0.36, 4.1], [0.44, 4.7], [0.17, 4.95], [0.25, 5.25], [0.42, 5.5]], 7, 0, FULL));
    }
    m.color(PALE).box(0, 5.5, 0, 6.6, 1, 4.6);
  });
}

/** The gateway: a hall between two fronts of six columns, and its wings. */
function propylaea(m: Model) {
  steps(m, 25, 19, 3, 0.35, 0.6);
  const y = 1.05, H = 8.6;
  for (const x of [-11.4, 11.4]) {
    for (const z of [-8.6, -5.5, -2.6, 2.6, 5.5, 8.6]) doric(m, x, y, z, H, 0.78);
    m.color(PALE).box(x, y + H, 0, 1.7, 1.2, 19);
    m.color(WARM).box(x, y + H + 1.2, 0, 1.5, 1.1, 19);
    m.color(PALE).box(x, y + H + 2.3, 0, 2.2, 0.4, 19.6);
  }
  for (const z of [-9.4, 9.4]) m.color(WARM).box(-1, y, z, 17, H + 1.4, 1);
  for (const z of [-2.2, 2.2]) for (const x of [-7.6, -4, -0.6]) ionic(m, x, y, z, H + 0.4, 0.5);
  // Wall with its five doors.
  for (const [z, w, top] of [[-8.1, 1.5, 5], [-5, 1.5, 6.2], [0, 1.8, 7.6], [5, 1.5, 6.2], [8.1, 1.5, 5]]) { m.color(WARM).box(3.6, y + top, z, 1, H + 1.4 - top, z ? 3.1 : 4.6); m.color(PALE).box(3.6, y, z + (z < 0 ? 1.5 : z > 0 ? -1.5 : 2), 1, H, w * 0.75); }
  // Remains of the coffered ceiling and of the eastern gable.
  m.color(PALE).box(8.6, y + H + 0.4, -5.6, 5, 0.8, 7.4);
  m.color(WARM).at(11.4, y + H + 2.7, -6.2, () => m.gable(0, 0, 0, 5, 1, 1.6), Math.PI / 2);
  // North wing, where the paintings hung, and the smaller southern one.
  m.at(-15, 0, -19.4, () => {
    m.color(WARM).box(0, 0, -3, 12.6, 9.6, 10);
    m.color(PALE).box(0, 9.6, -3, 13.4, 0.7, 10.8);
    for (const x of [-3, 0, 3]) doric(m, x, 0.6, 4.6, 6, 0.5);
    m.color(PALE).box(0, 6.6, 4.4, 12.4, 1.8, 1.4);
    m.color(WARM).box(-5.8, 0, 3.6, 0.9, 6.6, 3).box(5.8, 0, 3.6, 0.9, 6.6, 3);
  });
  m.at(-15, 0, 14.6, () => {
    m.color(WARM).box(1, 0, 3, 9.6, 7.4, 1).box(5.6, 0, 0, 1, 7.4, 6);
    for (const x of [-3, 0, 3]) doric(m, x, 0.6, -2.6, 6, 0.5);
    m.color(PALE).box(1, 6.6, -2.6, 10.4, 1.5, 1.4);
  });
}

function nike(m: Model) {
  steps(m, 9, 6, 3, 0.3, 0.4);
  m.color(WARM).box(0, 0.9, 0, 4.2, 4.6, 5);
  for (const x of [-3.7, 3.7]) for (const z of [-2.2, -0.75, 0.75, 2.2]) ionic(m, x, 0.9, z, 4.6, 0.3);
  m.color(PALE).box(0, 5.5, 0, 8.6, 1.4, 5.8);
  m.color(WARM).at(0, 6.9, 0, () => m.gable(0, 0, 0, 8.9, 6, 0.8));
}

/** Edge of the plateau, clockwise from the south-west, in the axes of the temple. */
const EDGE: P2[] = [[-148, 7], [-136, 10], [-112, 17], [-84, 26.5], [-67, 32], [-52, 37.4], [-30, 44], [-7, 48.7], [17, 45], [40, 42], [66, 39.5], [98, 35], [128, 31.5], [152, 26], [146, 11], [135, -12], [125, -33.5], [127, -40], [107, -42.3], [93.6, -45], [82.4, -52.7], [77, -59.5], [64, -59.5], [53, -61.8], [40, -71.6], [28, -84.4], [7.4, -83.8], [-11, -79.5], [-21, -88.7], [-39, -85.7], [-59, -82.3], [-88.5, -81], [-91, -72.6], [-115, -63], [-129, -56.5], [-147, -50], [-150, -42], [-146.5, -29.5], [-140, -26], [-138, -10], [-141, -4], [-155, -3.5], [-155.5, 6.8]];
/** The survey counts metres from a point near the centre of the temple. */
const MOVE: P2 = [-1.55, -2.95];
const near = ([x, z]: P2): P2 => [x + MOVE[0], z + MOVE[1]];

export default monument({
  lat: 37.971503, lon: 23.7266177, size: 400,
  mask: [[...EDGE.slice(0, 35), [-186, -34], [-186, 6]].map((p) => near(p as P2))],
  build(m) {
    const edge = EDGE.map(near), n = edge.length;
    // Rock: walls of masonry over crags that spread towards their foot.
    const out = (k: number, i: number): P2 => {
      const [a, b] = [edge[(i + n - 1) % n], edge[(i + 1) % n]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [edge[i][0] - ((b[1] - a[1]) / l) * k, edge[i][1] + ((b[0] - a[0]) / l) * k];
    };
    const noise = (i: number, k: number) => Math.sin(i * 12.9 + k * 7.3) * 0.5 + Math.sin(i * 4.1 + k * 2.7) * 0.5;
    // The outline runs from the west by the south to the east.
    const gate = (i: number) => i >= 36 && i <= 39;
    const layers = [0, 1, 2, 3].map((k) => edge.map((_, i): P3 => {
      const soft = gate(i) ? 0.25 : 1, wide = [9, 5.4, 1.6, 0][k] + (k < 3 ? noise(i, k) * [2.4, 2.2, 0.8][k] : 0);
      const [x, z] = out(wide * soft, i);
      return [x, k === 0 ? 0 : [0, 5, 9.4, TOP][k] + (k < 3 ? noise(i, k + 5) * 1.6 : 0), z];
    }));
    for (let k = 1; k < 4; k++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, [a, b, c, d] = [layers[k - 1][i], layers[k - 1][j], layers[k][j], layers[k][i]];
      if (k === 3) { m.color(WALL).quad(a, b, c, d); continue; }
      const p = noise(i, k + 9) * 0.5 + 0.5, mid: P3 = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4 + (p - 0.5) * 2, (a[2] + b[2] + c[2] + d[2]) / 4];
      [[a, b], [b, c], [c, d], [d, a]].forEach(([q, r], t) => m.color((t + i + k) % 3 ? ROCK : (i + t) % 5 === 0 ? GREEN : CLIFF).tri(q, r, mid));
    }
    m.color(EARTH).flat(edge, TOP);
    // Parapet of the walls.
    m.color(WALL);
    for (let i = 0; i < n - 1; i++) if (!gate(i) && !gate(i + 1)) m.beam([edge[i][0], TOP + 0.4, edge[i][1]], [edge[i + 1][0], TOP + 0.4, edge[i + 1][1]], 1.1, 1);
    // Dry grass at the eastern end and along the walls.
    m.color("#b3b391");
    for (const [x, z, w, d, a] of [[88, -10, 44, 34, -0.2], [70, 24, 60, 16, -0.12], [-70, 2, 34, 22, 0.3], [-20, -40, 26, 10, -0.1], [10, -66, 34, 12, 0.1], [-60, -66, 34, 14, 0.05]]) m.at(x, TOP + 0.08, z, () => m.flat(Array.from({ length: 12 }, (_, i): P2 => { const t = (i / 12) * FULL, f = 0.8 + 0.2 * noise(i, w); return [(Math.cos(t) * w * f) / 2, (Math.sin(t) * d * f) / 2]; }), 0), a);
    // Bare rock that breaks through the ground.
    for (const [x, z, r] of [[-64, -20, 9], [-48, 14, 7], [58, 18, 8], [70, -28, 9], [96, -14, 8], [-30, -34, 7], [36, -44, 8], [-88, 4, 7], [112, 14, 6]]) {
      const ring = Array.from({ length: 7 }, (_, i): P2 => { const a = (i / 7) * FULL, f = r * (0.75 + 0.35 * noise(i, r)); return [x + Math.cos(a) * f, z + Math.sin(a) * f * 0.7]; });
      m.color(ROCK).loft([{ ring, y: TOP - 0.2 }, { ring: ring.map(([a, b]): P2 => [x + (a - x) * 0.5, z + (b - z) * 0.5]), y: TOP + 0.9 }]);
    }

    m.at(0, TOP, 0, () => m.at(0, 0, 0, () => parthenon(m), TURN));
    m.at(-11.7, TOP - 0.2, -65.3, () => erechtheion(m), (-4.5 * Math.PI) / 180);
    m.at(0, 0, 0, () => {
      m.at(-106, TOP, -53.6, () => propylaea(m));
      m.at(-147, TOP, -33.5, () => nike(m));
      // Sacred way between the gateway and the temple.
      m.color(PALE).flat([[-92, -58], [-92, -49], [-60, -38], [44, -27], [44, -31], [-58, -43]], TOP + 0.12);
      // Great stairs up to the gateway, the pedestal of Agrippa and the gate of the Romans.
      m.color(WARM);
      for (let i = 0; i < 14; i++) m.box(-150 + i * 1.95, 0, -53.6, 48 - i * 3.9 > 2 ? 48 - i * 3.9 : 2, (i + 1) * (TOP / 14), 19 - i * 0.12);
      m.color(MARBLE).box(-145.5, 6, -66.6, 4.4, 12.6, 5.2);
      m.color(PALE).box(-145.5, 18.6, -66.6, 5, 0.6, 5.8);
      m.at(-175, 0, -53.6, () => {
        m.color(WALL).box(0, 0, -7.6, 5.4, 8.4, 6.4).box(0, 0, 7.6, 5.4, 8.4, 6.4);
        m.color(MARBLE).box(1, 0, -3, 2, 7, 2.8).box(1, 0, 3, 2, 7, 2.8).box(1, 4.2, 0, 2, 2.8, 3.4);
      });
    }, TURN);
  },
});

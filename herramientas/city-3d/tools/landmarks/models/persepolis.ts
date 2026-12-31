import { monument } from "../landmark";
import { rect, type Model, type P2 } from "../model";
import { block, box, middle, on, sides, square } from "../plan";
/** Outlines from OpenStreetMap, © its contributors and under the ODbL, in metres from the origin below. */
import plan from "../outlines/persepolis.json";

const STONE = "#a99a83", PALE = "#c6b79c", DARK = "#7d7060", FLOOR = "#cfc1a4", MUD = "#c4a57e", RELIEF = "#8f8270", BROWN = "#7c5a44", ROCK = "#a08a6c";
const ring = (name: keyof typeof plan) => plan[name] as P2[];
/** Everything on the terrace is turned like this. */
const GRID = -0.33;

/** What is left of a column: its bell-shaped base and `h` metres of shaft. A whole one ends in two bulls back to back. */
function column(m: Model, x: number, z: number, h: number, whole = false, r = 0.8) {
  m.at(x, 0, z, () => {
    m.color(DARK).lathe(0, 0, 0, [[r * 1.55, 0], [r * 1.25, 1.2], [r * 1.35, 1.5], [r, 1.7]], 8);
    if (h < 2) return;
    m.color(PALE).cylinder(0, 1.7, 0, r, h - 1.7, 8, r * 0.88);
    if (!whole) return;
    m.color(STONE).lathe(0, h, 0, [[r * 0.8, 0], [r * 1.15, 0.7], [r * 0.7, 1.3], [r * 0.95, 2]], 8);
    block(m, 0, h + 2, 0, 1.2, 1.5, 1.2); block(m, 0, h + 3.4, 0, 3.4, 1, 1);
    for (const s of [-1, 1]) block(m, s * 1.6, h + 4, 0, 0.8, 1.1, 0.8);
  });
}
/** Stone frame of a door or a window, which outlived its walls of mud brick. */
function frame(m: Model, x: number, z: number, turn: number, w = 1.6, h = 5, deep = 1.6) {
  m.at(x, 0, z, () => {
    m.color(STONE);
    for (const s of [-1, 1]) block(m, s * (w / 2 + 0.45), 0, 0, 0.9, h, deep);
    m.box(0, h, 0, w + 2.2, 0.9, deep + 0.3);
    m.box(0, h + 0.9, 0, w + 2.8, 0.5, deep + 0.7);
  }, turn);
}
/** Floor of a building, over the ground of its outline. */
function podium(m: Model, r: P2[], h: number, color = STONE) {
  m.color(color).loft([{ ring: r, y: 0 }, { ring: r, y: h }], { top: false });
  m.color(FLOOR).flat(r, h);
}
/** Low walls, as the archaeologists left them. */
const remains = (m: Model, r: P2[], h = 1.2, thick = 2) => { for (const s of sides(r)) on(m, s, 0, (l) => { if (l > 2) block(m.color(MUD), 0, 0, -thick / 2, l, h, thick); }); };
/** Two flights that go up a wall towards its middle, as in every stair here. Local: the wall is at z = 0 and the stair at z > 0. */
function stair(m: Model, half: number, flat: number, y0: number, y1: number, wide: number, z: number, inwards = true, steps = 10, foot = 0) {
  for (const s of [-1, 1]) for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps, x = inwards ? half - (half - flat) * t : flat + (half - flat) * t;
    block(m.color(i % 2 ? FLOOR : PALE), s * x, foot, z, (half - flat) / steps + 0.02, y0 - foot + ((y1 - y0) * (i + 1)) / steps, wide);
  }
}

/** Winged bull that guards a door, in the thickness of its jamb. It looks along x. */
function bull(m: Model, crowned: boolean) {
  m.color(STONE); block(m, -0.6, 0, 0, 6.4, 7.6, 1.8);
  m.color(RELIEF).box(2.7, 0.8, 0, 1.6, 6, 2.2);
  for (const s of [-1, 1]) block(m, 3.1, 0, s * 0.6, 0.8, 3.2, 0.7);
  m.color(PALE).box(3.4, 6, 0, 1.6, 1.9, 1.4);
  if (crowned) m.cylinder(3.3, 7.9, 0, 0.75, 1.5, 8);
  m.color(RELIEF); for (const s of [-1, 1]) m.tri([1.6, 3.4, s * 0.95], [-3, 6.8, s * 0.95], [1.6, 6.8, s * 0.95]).tri([1.6, 3.4, s * 0.95], [1.6, 6.8, s * 0.95], [-3, 6.8, s * 0.95]);
}
/**
 * The way in: the double stair up the terrace and the gate behind it. The stair stands on the plain, so its height
 * is measured from there. The real terrace is higher; this is what the elevation data leaves room for.
 */
const UP = 7;
function entrance(m: Model) {
  const [a, b] = [ring("stairs")[0], ring("stairs").at(-1)!], turn = Math.atan2(a[1] - b[1], a[0] - b[0]);
  m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, () => {
    // x runs along the wall to the south and z to the plain.
    // Only its northern half touches the ground, which rises to the south.
    m.color(DARK).quad([-43, 0, 0], [0, 0, 0], [0, 0.2, 0], [-43, 0.2, 0]);
    m.quad([-43, 0, -13], [-43, 0, 0], [-43, 0.2, 0], [-43, 0.2, -13]);
    stair(m, 36, 4, 0.2, UP / 2, 6.4, -3.2, false, 14, 0.2);
    for (const s of [-1, 1]) block(m.color(FLOOR), s * 39.5, 0.2, -6.4, 7, UP / 2 - 0.2, 12.8);
    stair(m, 36, 5, UP / 2, UP, 7, -9.9, true, 14, 0.2);
    block(m.color(FLOOR), 0, 0.2, -9.9, 10, UP - 0.2, 7);
    block(m.color(STONE), -10, 0.2, -30, 74, UP - 0.25, 33);
    m.color(FLOOR).quad([-47, UP, -13.5], [27, UP, -13.5], [27, UP, -46.5], [-47, UP, -46.5]);
  }, turn);
  const [gx, gz] = middle(square(ring("gate")));
  m.at(gx, UP, gz, () => {
    m.color(FLOOR).prism(rect(27, 27), -3, 0.3);
    for (const x of [-12, 12]) for (const z of [-2.9, 2.9]) m.at(x, 0.3, z, () => { bull(m, x > 0); }, x > 0 ? 0 : Math.PI);
    for (const x of [-12, 12]) for (const z of [-2.9, 2.9]) { m.color(STONE); block(m, x * 0.97, 7.8, z, 4.6, 3, 1.9); }
    frame(m, 0, 12.4, 0, 4, 7, 2.2);
    // Three of the four columns of the hall stand again. They were about 16 m tall.
    for (const [x, z, h] of [[-4.6, -4.6, 1], [4.6, -4.6, 11.5], [-4.6, 4.6, 11.5], [4.6, 4.6, 11.5]]) m.at(0, 0.3, 0, () => column(m, x, z, h, h > 2));
    for (const [a, b] of [[[-12, -6], [-12, -12.5]], [[-12, -12.5], [12, -12.5]], [[12, -12.5], [12, -6]], [[12, 6], [12, 12.5]], [[-12, 12.5], [-12, 6]]] as [P2, P2][]) on(m, [a, b], 0.3, (l) => block(m.color(MUD), 0, 0, 0, l, 1.1, 1.6));
  }, GRID);
}

/** The great audience hall: 72 columns of 19 m, of which 13 stand. */
function apadana(m: Model) {
  const podiumRing = ring("apadana"), P = 2.6;
  podium(m, podiumRing, P);
  m.at(-65.5, 0, 0.5, () => {
    const gap = 8.65, tall = [[-5, -3], [-5, 1], [5, -1], [5, 0], [5, 2], [5, 3], [-2, -5], [0, -5], [1, -5], [2, -5], [3, -4], [0, 1], [-4, -2]].map(String);
    m.at(0, P, 0, () => {
      // Hall of six by six, and porches of two by six on three sides.
      const put = (x: number, z: number, i: number, k: number) => { const whole = tall.includes(String([i, k])); column(m, x, z, whole ? 15.4 : (i * 7 + k * 3 + 40) % 5 === 0 ? 2.6 : 1.5, whole, 0.85); };
      for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) put((i - 2.5) * gap, (k - 2.5) * gap, i - 2, k - 2);
      for (let i = 0; i < 6; i++) for (const k of [0, 1]) {
        const t = (i - 2.5) * gap;
        put(-37 - k * gap, t, -5 + k * 1, i - 3); put(37 + k * gap, t, 5 - (k ? 9 : 0), i - 2); put(t, -37 - k * gap, i - 2, -5 + k);
      }
      // Walls of mud brick, now low, with towers on the corners.
      m.color(MUD);
      for (const s of [-1, 1]) { for (const side of [-1, 1]) { block(m, side * 17, 0, s * 29, 26, 1, 3.6); block(m, s * 29, 0, side * 17, 3.6, 1, 26); } }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) block(m, sx * 40, 0, sz * 40, 16, 1.4, 16);
      for (const s of [-1, 1]) frame(m, 0, s * 29, 0, 3, 5.4);
    });
    // The reliefs of the peoples of the empire are on the fronts of these stairs, to the north and to the east.
    for (const turn of [Math.PI, -Math.PI / 2]) m.at(0, 0, 0, () => m.at(0, 0, 55.5, () => {
      block(m.color(RELIEF), 0, 0, 2.6, 28, P, 5.2);
      stair(m, 40, 14, 0.1, P, 5, 2.6, true, 8); stair(m, 13, 3, 0.1, P, 3, 6.6, true, 6);
      block(m.color(FLOOR), 0, 0, 6.6, 6, P, 3);
      for (let i = -6; i <= 6; i++) m.color(PALE).quad([i * 2 - 0.35, 0.5, 5.24], [i * 2 + 0.35, 0.5, 5.24], [i * 2 + 0.35, 2.2, 5.24], [i * 2 - 0.35, 2.2, 5.24]);
    }), turn);
  }, GRID);
}
/** The throne hall: ten rows of ten bases between doors of stone. */
function hundred(m: Model) {
  const r = square(ring("hundred"));
  podium(m, r, 0.6);
  const { x, z } = box(r);
  m.at(x, 0.6, z, () => {
    for (let i = 0; i < 10; i++) for (let k = 0; k < 10; k++) {
      const h = (i * 13 + k * 7) % 11 === 0 ? 1.7 : 0.6;
      m.color(DARK).lathe((i - 4.5) * 6.2, 0, (k - 4.5) * 6.2, [[1.15, 0], [0.8, 0.9], ...(h > 1 ? [[0.8, 2.6] as [number, number]] : [])], 6);
    }
    for (const s of [-1, 1]) for (const t of [-1, 1]) { frame(m, t * 12, s * 34, 0, 3.2, 8.2, 3); frame(m, s * 34, t * 12, Math.PI / 2, 2.4, 7, 2.6); }
    for (const s of [-1, 1]) for (const t of [-26, -19, -5, 5, 19, 26]) { frame(m, t, s * 34, 0, 1.6, 3, 2); }
    m.color(MUD); for (const s of [-1, 1]) for (const t of [-1, 0, 1]) block(m, s * 34, 0, t * 24, 2.4, 1.1, 18);
  }, GRID);
}
/** The small palaces to the south: a podium with many frames of doors and windows still up. */
function palace(m: Model, r: P2[], h: number, nx: number, nz: number, tall: number) {
  podium(m, r, h);
  const { x, z, w, d, turn } = box(r), along = Math.abs(Math.sin(turn - GRID)) > 0.7, W = along ? d : w, D = along ? w : d;
  m.at(x, h, z, () => {
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) m.color(DARK).lathe(((i + 0.5) / nx - 0.5) * W * 0.55, 0, ((k + 0.5) / nz - 0.5) * D * 0.4, [[0.8, 0], [0.6, 0.7]], 6);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) frame(m, ((i + 0.5) / 5 - 0.5) * W * 0.66, s * D * 0.27, 0, i === 2 ? 2 : 1.3, i % 2 ? tall * 0.72 : tall, 1.5);
      for (let i = 0; i < 4; i++) frame(m, s * W * 0.36, ((i + 0.5) / 4 - 0.5) * D * 0.5, Math.PI / 2, 1.3, i % 3 ? tall : tall * 0.7, 1.5);
    }
    // Stair on the side of the court.
    m.at(0, -h, D / 2, () => { if (h > 1.5) stair(m, W * 0.3, 2.5, 0.1, h, 2.6, 1.3, true, 7); });
  }, GRID);
}
/** The harem of Xerxes, rebuilt in the 1930s, which is the museum. */
function museum(m: Model) {
  const r = square(ring("museum"));
  podium(m, r, 0.6);
  const { x, z, w, d, turn } = box(r);
  m.at(x, 0.6, z, () => {
    m.color(MUD).box(0, 0, 0, w - 2, 6.4, d - 10);
    m.color(BROWN).box(0, 6.4, 0, w, 0.8, d - 1); m.color(MUD).box(0, 7.2, 0, w - 0.6, 0.7, d - 1.6);
    for (const s of [-1, 1]) for (let i = 0; i < 12; i++) m.color(BROWN).cylinder(((i + 0.5) / 12 - 0.5) * (w - 3), 0, s * (d / 2 - 1.8), 0.45, 6.4, 6);
    for (const s of [-1, 1]) for (let i = 0; i < 11; i++) m.at(((i + 0.5) / 11 - 0.5) * (w - 6), 0, 0, () => m.at(0, 0, s * (d / 2 - 4.96), () => m.color(DARK).quad([-0.9, 0, 0], [0.9, 0, 0], [0.9, 3.6, 0], [-0.9, 3.6, 0]), s > 0 ? 0 : Math.PI));
  }, turn);
}
/** A tomb cut in the cliff, with a front like that of a palace. */
function tomb(m: Model) {
  const [x, z] = middle(square(ring("tomb")));
  m.at(x, 0, z, () => {
    // Only its foot touches the ground, so that it stands at the height of the terrace in front.
    m.color(ROCK).loft([{ ring: [[-12, 7], [12, 7], [12, 9], [-12, 9]], y: 0 }, { ring: [[-12, 3], [12, 3], [12, 9], [-12, 9]], y: 1 }]);
    m.loft([{ ring: [[-13, -14], [13, -14], [13, 3], [-13, 3]], y: 0.2 }, { ring: [[-11, -14], [11, -14], [10, 1.5], [-10, 1.5]], y: 21 }]);
    m.color(PALE).box(0, 1, 2.6, 19, 9, 1.6);
    for (const i of [-1.5, -0.5, 0.5, 1.5]) { m.color(STONE).cylinder(i * 4.6, 1, 3.6, 0.55, 6.4, 8); m.box(i * 4.6, 7.4, 3.6, 2, 1, 1); }
    m.color(DARK).quad([-1, 1, 3.44], [1, 1, 3.44], [1, 6, 3.44], [-1, 6, 3.44]);
    m.color(STONE).box(0, 8.6, 3, 19.6, 1.4, 2.2);
    m.color(PALE).box(0, 11, 1.8, 13, 8, 2.4);
    m.color(RELIEF).box(0, 12, 3.1, 10, 1, 0.5); m.box(0, 14.4, 3.1, 10, 0.8, 0.5);
    m.box(-2.6, 15.2, 3.1, 0.7, 2.2, 0.4); m.box(2.4, 15.2, 3.1, 1.2, 1.3, 0.4);
  }, Math.PI / 4 + 0.35);
}

/** The edge of the terrace. The elevation data has it as a slope: this gives it a face of stone and fills what is behind. */
function terrace(m: Model) {
  const T = 5;
  const { x: sx, z: sz } = box(ring("stairs"));
  for (const [a, b] of sides(ring("terrace"))) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1.2 || (a[0] > 60 && a[1] < 140)) continue;
    const n = Math.max(1, Math.round(l / 9));
    for (let i = 0; i < n; i++) {
      const at = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], p = at(i / n), q = at((i + 1) / n);
      // The stair has a wall of its own.
      if (Math.hypot((p[0] + q[0]) / 2 - sx, (p[1] + q[1]) / 2 - sz) < 42) continue;
      on(m, [p, q], 0, (w) => {
        const x = w / 2 + 0.05, deep = l > 14 ? 20 : 7;
        for (const [y0, y1, c] of [[-6, -0.5, DARK], [-0.5, T - 1, STONE], [T - 1, T, PALE]] as const) m.color(c).quad([-x, y0, 0], [x, y0, 0], [x, y1, 0], [-x, y1, 0]);
        m.color(FLOOR).quad([-x, T, 0], [x, T, 0], [x, T * 0.62, -deep * 0.45], [-x, T * 0.62, -deep * 0.45]);
        m.quad([-x, T * 0.62, -deep * 0.45], [x, T * 0.62, -deep * 0.45], [x, 0.1, -deep], [-x, 0.1, -deep]);
      });
    }
  }
  // Rows of bases in the treasury and in the hall of 32 columns, on the ground that they find.
  const rows = (name: "treasury" | "thirtytwo", nx: number, nz: number) => {
    const { x, z, w, d, turn } = box(ring(name));
    m.at(x, 0, z, () => { for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) m.color(DARK).lathe(((i + 0.5) / nx - 0.5) * w * 0.85, -0.5, ((k + 0.5) / nz - 0.5) * d * 0.8, [[0.9, 0], [0.7, 1.3]], 6); }, turn);
  };
  rows("treasury", 14, 8);
  rows("thirtytwo", 12, 4);
}
/** Low walls that follow the ground. */
function foundations(m: Model) {
  const walls = (r: P2[], cross: number[]) => {
    const { x, z, w, d, turn } = box(r);
    m.at(x, 0, z, () => {
      m.color(MUD);
      for (let i = 0; i * 9 < w; i++) for (const s of [-1, 1]) block(m, -w / 2 + 4.5 + i * 9, -1.5, s * (d / 2 - 1), 9.1, 2.7, 2);
      for (const t of [-0.5, ...cross, 0.5]) for (let k = 0; k * 9 < d - 3; k++) block(m, t * (w - 2), -1.5, -d / 2 + 4.5 + k * 9, 1.8, 2.7, Math.min(9.1, d - k * 9));
    }, turn);
  };
  walls(ring("treasury"), [-0.25, 0.05, 0.3]);
  walls(square(ring("thirtytwo")), [-0.2, 0.2]);
}

export default monument({
  lat: 29.93515, lon: 52.89044, size: 600, face: 250,
  mask: [ring("apadana"), square([...ring("apadana"), [8, -72], [27, 27]])],
  build: apadana,
  more: [
    { mask: [ring("treasury"), ring("thirtytwo")], long: true, build: (m) => { terrace(m); foundations(m); } },
    { mask: [ring("stairs"), ring("gate")], build: entrance },
    { mask: [ring("hundred")], build: hundred },
    // The Gate that was left unfinished shows how the others were cut.
    { mask: [ring("unfinished")], build(m) {
      const r = square(ring("unfinished")), { x, z } = box(r);
      podium(m, r, 0.4);
      m.at(x, 0.4, z, () => { for (const [a, b, h] of [[-5, -5, 3.4], [5, -5, 1.4], [-5, 5, 5.2], [5, 5, 2.4]]) m.color(PALE).cylinder(a, 0, b, 1.3, h, 8); for (const s of [-1, 1]) for (const t of [-1, 1]) block(m.color(STONE), s * 14, 0, t * 3.4, 6, 3.4 + s + t, 2.2); }, GRID);
    } },
    { mask: [ring("council")], build: (m) => palace(m, ring("council"), 2, 2, 2, 7) },
    { mask: [ring("darius")], build: (m) => palace(m, ring("darius"), 2.5, 4, 3, 5.6) },
    { mask: [ring("hadish")], build: (m) => palace(m, square(ring("hadish")), 1.6, 6, 6, 5.2) },
    { mask: [ring("artaxerxes")], build: (m) => { const r = square(ring("artaxerxes")); podium(m, r, 1.2); m.at(0, 1.2, 0, () => remains(m, r)); } },
    { mask: [ring("artaxerxes1")], build: (m) => { podium(m, ring("artaxerxes1"), 0.6); m.at(0, 0.6, 0, () => remains(m, ring("artaxerxes1"), 0.8)); } },
    { mask: [ring("museum"), ring("queen")], build: museum },
    { mask: [ring("tomb")], build: tomb },
  ],
});

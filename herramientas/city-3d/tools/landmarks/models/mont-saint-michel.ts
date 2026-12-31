import { monument } from "../landmark";
import type { Model, P2, P3 } from "../model";
import { bumps } from "../terrain";

const GRANITE = "#cdc0a8", PALE = "#dbd0ba", SHADE = "#b3a78f", SLATE = "#6d7480", ROCK = "#a39b8b", GREEN = "#7f9c63", GOLD = "#e2b64c";
const FULL = Math.PI * 2;
/** Shore of the island: how far it goes at an angle, from the east towards the south. */
const shore = (a: number) => 128 + 14 * Math.cos(2 * a) + 5 * Math.sin(3 * a + 1) + 3 * Math.sin(7 * a);
/** The top, under the abbey. */
const TOP = 62, CREST = 43, MID: P2 = [-2, -8];
/** Height at a share of the way from the shore (0) to the abbey (1). */
const rise = (a: number, t: number) => {
  // The village climbs gently in the south and the east. The north and the west are cliffs.
  const soft = 0.5 + 0.5 * Math.cos(a - 0.9), k = t ** (0.62 + 0.55 * soft);
  return 5 + (CREST - 5) * Math.min(1, k) + bumps(Math.cos(a) * 6 + t * 4, Math.sin(a) * 6, 1) * 2.6 * (1 - soft) * Math.sin(Math.PI * t);
};
const spot = (a: number, t: number): P3 => {
  const r = shore(a) * (1 - t) + 34 * t;
  return [MID[0] * t + Math.cos(a) * r, rise(a, t), MID[1] * t + Math.sin(a) * r];
};

/** House with its gable to the sides, its front towards +z. */
function house(m: Model, w: number, d: number, h: number, wall: string) {
  m.color(wall).box(0, -5, 0, w, h + 5, d);
  m.color(SLATE).gable(0, h, 0, w + 0.5, d + 0.7, d * 0.62);
  m.color("glass");
  const n = Math.max(1, Math.round(w / 2.6));
  for (let y = 1.2; y + 1.6 < h; y += 2.9) for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * w;
    m.quad([x - 0.4, y, d / 2 + 0.04], [x + 0.4, y, d / 2 + 0.04], [x + 0.4, y + 1.3, d / 2 + 0.04], [x - 0.4, y + 1.3, d / 2 + 0.04]);
  }
}
/** Tall pointed windows on a wall that looks to +z. */
function lancets(m: Model, x0: number, x1: number, y: number, z: number, n: number, w: number, h: number) {
  m.color("glass");
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
    m.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h * 0.75, z], [x - w / 2, y + h * 0.75, z]).tri([x - w / 2, y + h * 0.75, z], [x + w / 2, y + h * 0.75, z], [x, y + h, z]);
  }
}
const both = (m: Model, make: () => void) => { make(); m.at(0, 0, 0, make, Math.PI); };

function church(m: Model) {
  // Nave, west to east, and a terrace before its door.
  m.color(PALE).box(-22, 0, 0, 34, 17, 12).box(-22, 0, 0, 33, 9, 20);
  m.color(SLATE).gable(-22, 17, 0, 34.5, 13, 8.5);
  for (const s of [1, -1]) m.color(SLATE).quad(...((s > 0 ? [[-38.5, 9, 10.3], [-5.5, 9, 10.3], [-5.5, 12.4, 6], [-38.5, 12.4, 6]] : [[-5.5, 9, -10.3], [-38.5, 9, -10.3], [-38.5, 12.4, -6], [-5.5, 12.4, -6]]) as [P3, P3, P3, P3]));
  m.at(-22, 0, 0, () => both(m, () => { lancets(m, -16, 16, 13, 6.05, 7, 1.3, 3); lancets(m, -16, 16, 2.5, 10.05, 7, 1.5, 4.5); m.color(GRANITE); for (let i = 0; i <= 7; i++) m.box(-16 + (32 / 7) * i, 0, 10.5, 1, 9.5, 1.4); }));
  m.at(-39, 0, 0, () => { lancets(m, -2, 2, 1, 0.1, 1, 3, 6); lancets(m, -4, 4, 9, 0.1, 3, 1.4, 5); }, Math.PI / 2);
  // Transept.
  m.color(PALE).box(0, 0, 0, 12, 17, 34);
  m.at(0, 17, 0, () => m.color(SLATE).gable(0, 0, 0, 34.5, 12.8, 8.5), Math.PI / 2);
  both(m, () => lancets(m, -4, 4, 4, 17.06, 3, 1.6, 10));
  // Choir: later, taller and all lace.
  const apse = (r: number, x0: number, x1: number): P2[] => [[x0, -r], ...Array.from({ length: 9 }, (_, i): P2 => [x1 + Math.cos((i / 8 - 0.5) * Math.PI) * r, Math.sin((i / 8 - 0.5) * Math.PI) * r]), [x0, r]];
  m.color(PALE).prism(apse(12, 6, 21), 0, 9).prism(apse(6.6, 6, 21), 9, 23);
  m.color(SLATE).loft([{ ring: apse(7, 6, 21), y: 23 }, { ring: apse(0.2, 6, 21), y: 31 }]);
  m.loft([{ ring: apse(12.3, 6, 21), y: 9 }, { ring: apse(6.5, 6, 21), y: 12 }], { top: false });
  const piers: [number, number, number][] = [];
  for (const x of [9, 13.5, 18]) piers.push([x, 1, Math.PI / 2], [x, 1, -Math.PI / 2]);
  for (let i = 0; i < 7; i++) piers.push([21, 1, ((i + 0.5) / 7 - 0.5) * Math.PI]);
  for (const [x, , a] of piers) m.at(x, 0, 0, () => {
    // Pier with its pinnacle, and the arch that holds the vault.
    m.color(GRANITE).box(13.6, 0, 0, 2.6, 17, 1.2);
    m.color(PALE).pyramid(13.6, 17, 0, 2.2, 1.4, 6);
    m.color(GRANITE).beam([13, 14.5, 0], [6.4, 20, 0], 0.8).beam([13, 10.5, 0], [9.5, 13.5, 0], 0.7).beam([9.5, 13.5, 0], [6.4, 15.5, 0], 0.7);
    m.color(PALE).pyramid(7, 22.5, 0, 1.1, 1.1, 5);
  }, a);
  m.at(14, 0, 0, () => both(m, () => { lancets(m, -8, 5, 11.5, 6.66, 4, 1.9, 9.5); lancets(m, -8, 5, 2, 12.06, 4, 2, 5.5); }));
  m.at(21, 0, 0, () => { for (let i = 0; i < 8; i++) m.at(0, 0, 0, () => { lancets(m, -1, 1, 11.5, 6.52, 1, 1.5, 9.5); lancets(m, -1.6, 1.6, 2, 11.84, 1, 2.2, 5.5); }, -Math.PI / 2 + ((i + 0.5) / 8 - 0.5) * Math.PI); });
  // Tower over the crossing, with its needle and the archangel in gold.
  m.color(PALE).box(0, 17, 0, 11, 23, 11);
  m.color(GRANITE).box(0, 24.5, 0, 11.8, 0.8, 11.8).box(0, 39, 0, 12.2, 1.3, 12.2);
  m.around(4, () => { lancets(m, -4.6, 4.6, 26.5, 5.56, 3, 1.9, 5); lancets(m, -4.6, 4.6, 33, 5.56, 3, 1.9, 5); m.color(GRANITE).box(5.3, 17, 5.3, 1.7, 24, 1.7).pyramid(5.3, 41, 5.3, 2, 2, 7); });
  m.color(SLATE).loft([{ ring: oct(5.4), y: 40 }, { ring: oct(3.6), y: 47 }, { ring: oct(0.35), y: 83 }]);
  m.around(4, () => m.color(SLATE).pyramid(0, 41, 4.3, 3, 2.4, 8));
  m.color(GOLD).lathe(0, 82.5, 0, [[0.4, 0], [0.9, 1], [0.7, 2.6], [0.45, 3.3], [0.5, 3.9], [0, 4.4]], 8).beam([0, 85, 0], [1.1, 87.8, 0], 0.25);
  for (const s of [1, -1]) m.tri([0, 84, s * 0.3], [0, 87.2, s * 1.9], [0, 85.6, s * 0.4]).tri([0, 84, s * 0.3], [0, 85.6, s * 0.4], [0, 87.2, s * 1.9]);
}
const oct = (r: number): P2[] => Array.from({ length: 8 }, (_, i): P2 => [Math.cos(((i + 0.5) / 8) * FULL) * r * 1.082, Math.sin(((i + 0.5) / 8) * FULL) * r * 1.082]);

function abbey(m: Model) {
  // What carries the church on the tip of the rock.
  m.color(SHADE).loft([{ ring: [[-52, -20], [40, -20], [42, 21], [-50, 24]], y: 22 }, { ring: [[-46, -18], [37, -18], [38, 17], [-46, 19]], y: TOP }]);
  m.color(GRANITE);
  for (let i = 0; i < 12; i++) m.box(-43 + i * 7, 26, 19.6, 1.8, TOP - 28, 4);
  m.at(-3, TOP, 0, () => church(m));
  // The Marvel: three storeys of halls over the northern cliff, with the cloister on top.
  m.color(PALE).box(-22, 14, -33, 34, TOP - 14, 24).box(16, 14, -33, 40, TOP - 8, 18);
  m.color(SLATE).gable(16, TOP + 6, -33, 40.6, 19, 13);
  m.color(GREEN).box(-22, TOP, -33, 16, 0.4, 11);
  m.color(SLATE);
  for (const z of [-22.6, -43.4]) m.gable(-22, TOP + 2, z, 34, 4.6, 2.4);
  for (const x of [-37, -7]) m.at(x, TOP + 2, -33, () => m.gable(0, 0, 0, 24, 4.6, 2.4), Math.PI / 2);
  m.color(PALE);
  for (const z of [-22.6, -43.4]) m.box(-22, TOP, z, 34, 2, 3.6);
  for (const x of [-37, -7]) m.box(x, TOP, -33, 3.6, 2, 24);
  m.at(-22, 0, -45, () => { for (const y of [24, 36, 48]) lancets(m, -15, 15, y, 0.06, 6, 1.8, 6); m.color(GRANITE); for (let i = 0; i < 7; i++) m.box(-16.5 + i * 5.5, 12, 0.8, 1.6, 44, 3); }, Math.PI);
  m.at(16, 0, -42, () => { for (const y of [24, 36, 47]) lancets(m, -18, 18, y, 0.06, 8, 1.8, 6); lancets(m, -18, 18, 57, 0.06, 16, 0.8, 7); m.color(GRANITE); for (let i = 0; i < 9; i++) m.box(-19.5 + i * 4.9, 12, 0.8, 1.5, 42, 3); }, Math.PI);
  m.at(36, 0, -33, () => { for (const y of [30, 42, 55]) lancets(m, -7, 7, y, 0.06, 3, 1.7, 6); }, -Math.PI / 2);
  // Gatehouse with its two turrets, and the lodgings of the abbots to the south.
  m.color(PALE).box(42, 20, -16, 13, 38, 14);
  m.color(SLATE).gable(42, 58, -16, 13.6, 14.6, 8);
  for (const z of [-22, -10]) { m.color(GRANITE).cylinder(49, 18, z, 2.6, 38, 12); m.color(SLATE).lathe(49, 56, z, [[3.1, 0], [0, 8]], 12); }
  for (const [x, w, h, z] of [[30, 16, 52, 25], [12, 19, 56, 27], [-8, 20, 51, 28], [-28, 18, 55, 27]] as const) {
    m.color(PALE).box(x, 16, z, w, h - 16, 13);
    m.color(SLATE).gable(x, h, z, w + 0.5, 13.6, 8.5);
    m.at(x, 0, z + 6.5, () => { for (let y = 26; y + 6 < h; y += 7.5) lancets(m, -w / 2 + 1, w / 2 - 1, y, 0.06, Math.round(w / 4), 1.3, 4); m.color(GRANITE); for (const e of [-1, 1]) m.box((e * w) / 2, 14, 0.4, 1.5, h - 17, 2.4); });
  }
}

function rock(m: Model) {
  const sides = 72, rows = 12;
  for (let k = 0; k < rows; k++) for (let i = 0; i < sides; i++) {
    const a = (i / sides) * FULL, b = ((i + 1) / sides) * FULL, p = spot(a, k / rows), q = spot(a, (k + 1) / rows), r = spot(b, (k + 1) / rows), s = spot(b, k / rows);
    const south = Math.cos(a - 0.9), bare = bumps(i, k * 2.3, 2.6, 4) - (south > 0.1 ? 0.3 : 0) + (k < 2 ? 0.4 : 0);
    m.color(bare > 0.12 ? (bumps(i, k, 1.7) > 0 ? ROCK : "#968e7e") : bumps(i, k, 3, 8) > 0 ? GREEN : "#8aa56c").quad(p, q, r, s);
  }
  for (let i = 0; i < sides; i++) {
    const p = spot((i / sides) * FULL, 0), s = spot(((i + 1) / sides) * FULL, 0);
    m.color(ROCK).quad([p[0] * 1.04, -3, p[2] * 1.04], p, s, [s[0] * 1.04, -3, s[2] * 1.04]);
  }
  // Woods on the north side.
  for (let i = 0; i < 260; i++) {
    const a = i * 2.39996, t = 0.08 + ((i * 0.618) % 1) * 0.62;
    if (Math.cos(a - 0.9) > -0.12 || bumps(i, 2, 3) < -0.55) continue;
    const [x, y, z] = spot(a, t);
    m.trees.push([x, y - 0.8, z, 2.2 + ((i * 0.37) % 1) * 1.5]);
  }
}
function village(m: Model) {
  // Ramparts from the north tower round to the gate, with a walk on top.
  const from = -0.95, to = 2.5, n = 44, at = (i: number) => { const a = from + ((to - from) * i) / n, r = shore(a) + 2.5; return [Math.cos(a) * r, Math.sin(a) * r]; };
  for (let i = 0; i < n; i++) {
    const [ax, az] = at(i), [bx, bz] = at(i + 1), k = 0.965;
    m.color(GRANITE).quad([bx * 1.02, -3, bz * 1.02], [ax * 1.02, -3, az * 1.02], [ax, 12.5, az], [bx, 12.5, bz]);
    m.color(PALE).quad([bx, 11.6, bz], [ax, 11.6, az], [ax * k, 11.6, az * k], [bx * k, 11.6, bz * k]);
    m.color(SHADE).quad([ax * k, 3, az * k], [bx * k, 3, bz * k], [bx * k, 11.6, bz * k], [ax * k, 11.6, az * k]);
    m.quad([ax * 0.994, 11.6, az * 0.994], [bx * 0.994, 11.6, bz * 0.994], [bx, 12.5, bz], [ax, 12.5, az]);
  }
  for (const i of [0, 7, 14, 21, 28, 36, 44]) {
    const [x, z] = at(i), r = i % 14 ? 5.2 : 6.6, h = i % 14 ? 15 : 17;
    m.color(GRANITE).lathe(x, -3, z, [[r * 1.12, 0], [r, 6], [r, h + 1], [r + 0.8, h + 1.8], [r + 0.8, h + 4]], 14);
    if (i % 3 === 0) m.color(SLATE).lathe(x, h + 1, z, [[r + 0.4, 0], [0, 8]], 14);
  }
  // Streets of houses, one over the other, looking out to sea.
  let k = 0;
  for (const [t, a0, a1, gap] of [[0.13, -0.75, 2.32, 0.082], [0.25, -0.72, 2.25, 0.094], [0.37, -0.6, 2.1, 0.108], [0.49, -0.35, 1.9, 0.13], [0.6, 0.1, 1.45, 0.16]] as const) {
    for (let a = a0; a < a1; a += gap, k++) {
      if ((k * 7) % 17 === 0) { const [x, y, z] = spot(a, t); m.trees.push([x, y - 0.8, z, 2.6]); continue; }
      const [x, y, z] = spot(a, t), wide = gap * Math.hypot(x, z) * (0.78 + ((k * 0.618) % 1) * 0.16);
      m.at(x, y, z, () => house(m, wide, 7 + ((k * 0.37) % 1) * 2.5, 6 + ((k * 0.73) % 1) * 5.5, [PALE, GRANITE, "#e6dcc8", "#c4b69c"][k % 4]), a - Math.PI / 2 + (((k * 0.29) % 1) - 0.5) * 0.12);
    }
  }
  // The parish church, half way up.
  const [x, y, z] = spot(0.42, 0.42);
  m.at(x, y, z, () => { house(m, 17, 9, 9, GRANITE); m.color(GRANITE).box(-8, 0, 0, 5, 16, 5); m.color(SLATE).pyramid(-8, 16, 0, 5.4, 5.4, 7); }, 0.42 - Math.PI / 2);
}

export default monument({
  lat: 48.63595, lon: -1.51146, size: 400, face: 165,
  mask: [Array.from({ length: 40 }, (_, i): P2 => { const a = (i / 40) * FULL, r = shore(a) + 10; return [Math.cos(a) * r, Math.sin(a) * r]; })],
  build(m) { rock(m); village(m); abbey(m); },
});

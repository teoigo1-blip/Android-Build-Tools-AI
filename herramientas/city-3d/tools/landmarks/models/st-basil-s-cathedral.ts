import { bay, pane, straight } from "../europe";
import { monument } from "../landmark";
import { circle, rect, type Model, type P2, type P3 } from "../model";

const BRICK = "#c1694f", DEEP = "#a85642", WHITE = "#efe7d8", ROOF = "#5c9170", GREEN = "#4f9168", GOLD = "#dcb14e", DARK = "#5d3b34";
const RED = "#bb4a44", TEAL = "#4a9a86", BLUE = "#3f6fb5", YELLOW = "#d8b64a", LEAF = "#4c8a4a";
/** Its towers stand on a cross that is turned 27 degrees from the compass. */
const TURN = (-27.3 * Math.PI) / 180;

const SHAPE: [r: number, y: number][] = [[0.76, 0], [0.92, 0.07], [1, 0.19], [0.97, 0.31], [0.86, 0.42], [0.69, 0.52], [0.49, 0.62], [0.29, 0.73], [0.14, 0.85], [0.05, 1]];
type Pattern = { kind: "stripes" | "swirl" | "diamonds" | "zigzag"; colors: string[]; ribs?: number };
/** An onion dome whose skin is folded in ribs, twisted, cut in diamonds or banded. */
function onion(m: Model, y: number, r: number, h: number, { kind, colors, ribs = 8 }: Pattern) {
  const n = ribs * 2, step = (Math.PI * 2) / n;
  const at = (i: number, k: number): P3 => {
    const [a, b] = SHAPE[k], ridge = Math.abs(i % 2) === 1;
    const twist = kind === "swirl" ? k * 0.62 : kind === "diamonds" ? k / 2 : 0;
    const out = kind === "diamonds" ? a : a * (ridge && kind !== "zigzag" ? 1.05 : 0.96);
    const lift = kind === "zigzag" && k && k < SHAPE.length - 1 ? (ridge ? 0.024 : -0.024) : 0;
    const t = (i + twist) * step;
    return [Math.cos(t) * r * out, y + (b + lift) * h, Math.sin(t) * r * out];
  };
  for (let k = 1; k < SHAPE.length; k++) for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [at(i, k - 1), at(i + 1, k - 1), at(i + 1, k), at(i, k)];
    if (kind === "diamonds") {
      // Each diamond is a triangle that stands on a row and the one that hangs from it.
      m.color(colors[(k - 1) % colors.length]).tri(a, d, b);
      m.color(colors[k % colors.length]).tri(d, c, b);
      continue;
    }
    m.color(colors[(kind === "zigzag" ? k : Math.floor(i / 2)) % colors.length]);
    m.quad(a, d, c, b);
  }
}
/** The cross on its ball. */
function cross(m: Model, y: number, h: number) {
  m.color(GOLD).lathe(0, y, 0, [[0.2, 0], [0.5, h * 0.11], [0, h * 0.24]], 5);
  m.box(0, y + h * 0.1, 0, 0.3, h * 0.9, 0.3).box(0, y + h * 0.66, 0, 0.3, 0.3, h * 0.34).box(0, y + h * 0.84, 0, 0.3, 0.25, h * 0.18);
}
/** Little gable with the shape of a flame, white around a coloured field. It looks to +z from z = 0. */
function kokoshnik(m: Model, w: number, h: number, fill: string, deep = 0.7) {
  const line = (k: number): P2[] => [[-0.5, 0], [-0.47, 0.42], [-0.18, 0.8], [0, 1], [0.18, 0.8], [0.47, 0.42], [0.5, 0]].map(([x, y]): P2 => [x * w * k, y * h * k]);
  const out = line(1), into = line(0.72);
  m.color(WHITE);
  for (let i = 1; i < out.length; i++) {
    const [a, b, c, d] = [out[i - 1], out[i], into[i], into[i - 1]];
    m.quad([b[0], b[1], 0], [a[0], a[1], 0], [d[0], d[1], 0], [c[0], c[1], 0]);
    if (i > 1 && i < out.length - 1) m.quad([a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], -deep], [a[0], a[1], -deep]);
  }
  m.color(fill);
  for (let i = 1; i < into.length; i++) m.tri([0, 0, -0.12], [into[i][0], into[i][1], -0.12], [into[i - 1][0], into[i - 1][1], -0.12]);
}
/** A row of them around a tower. */
const crown = (m: Model, y: number, r: number, n: number, w: number, h: number, fills: string[], turn = 0) =>
  m.around(n, (i) => m.at(0, y, r, () => kokoshnik(m, w, h, fills[i % fills.length])), turn);
const ring = (m: Model, y: number, r: number, h: number, sides: number, color = WHITE, turn = 0) => m.color(color).at(0, y, 0, () => m.loft([[r * 0.93, 0], [r, h * 0.8], [r * 0.86, h]].map(([a, b]) => ({ ring: circle(a, sides, a, turn), y: b })), { top: false }));
const OCT = Math.PI / 8, FACE = Math.cos(OCT);

/** The four large towers. */
function large(m: Model, r: number, up: number, dome: Pattern) {
  const drum = r * 0.74, neck = 27 + up;
  m.color(BRICK).loft([9, 19.5 + up].map((y) => ({ ring: circle(r, 8, r, OCT), y })), { top: false });
  ring(m, 18.6 + up, r + 0.5, 0.9, 8, WHITE, OCT);
  // Tall white arrows on every face, with a window in the middle.
  m.around(8, () => {
    const z = r * FACE + 0.05, w = r * 0.29;
    m.color(WHITE).tri([-w, 13, z], [w, 13, z], [0, 18.2 + up, z]);
    m.color(BRICK).tri([-w * 0.62, 13.3, z + 0.06], [w * 0.62, 13.3, z + 0.06], [0, 17 + up, z + 0.06]);
    m.color("glass").quad([-0.24, 13.6, z + 0.12], [0.24, 13.6, z + 0.12], [0.24, 15.4 + up * 0.5, z + 0.12], [-0.24, 15.4 + up * 0.5, z + 0.12]);
  });
  crown(m, 19.5 + up, r * 0.93, 8, r * 0.72, 2.3, [BRICK, TEAL]);
  m.color(DEEP).lathe(0, 19.5 + up, 0, [[r * 0.86, 0], [drum, 2.6]], 8, OCT);
  m.color(BRICK).at(0, 0, 0, () => m.loft([20 + up, neck].map((y) => ({ ring: circle(drum, 12), y })), { top: false }));
  m.around(8, () => {
    const z = drum + 0.05;
    m.color(WHITE).quad([-0.62, 22.3 + up, z], [0.62, 22.3 + up, z], [0.62, 25.6 + up, z], [-0.62, 25.6 + up, z]);
    m.color("glass").quad([-0.28, 22.6 + up, z + 0.07], [0.28, 22.6 + up, z + 0.07], [0.28, 25.2 + up, z + 0.07], [-0.28, 25.2 + up, z + 0.07]);
  });
  ring(m, 26 + up, drum + 0.55, 1, 12);
  onion(m, neck, r * 1.03, 12, dome);
  m.at(0, neck + 11.4, 0, () => cross(m, 0, 5.4));
}
/** The four small ones between them, over tiers of little gables. */
function small(m: Model, dome: Pattern) {
  m.color(BRICK).loft([9, 12.6].map((y) => ({ ring: rect(6.6, 6.6), y })));
  ring(m, 12, 4.95, 0.6, 4, WHITE, Math.PI / 4);
  m.color(DEEP).lathe(0, 12.4, 0, [[3.5, 0], [2.4, 4.6]], 8, OCT);
  crown(m, 12.6, 3.3, 8, 2.7, 2.5, [TEAL, BRICK], Math.PI / 8);
  crown(m, 14.6, 2.75, 8, 2.2, 2.2, [BRICK, TEAL]);
  m.color(BRICK).loft([15, 20.8].map((y) => ({ ring: circle(2.25, 12), y })), { top: false });
  m.around(7, () => m.color("glass").quad([-0.22, 17.4, 2.27], [0.22, 17.4, 2.27], [0.22, 19.4, 2.27], [-0.22, 19.4, 2.27]));
  ring(m, 20, 2.65, 0.9, 12);
  onion(m, 20.8, 3.05, 6.6, dome);
  m.at(0, 27, 0, () => cross(m, 0, 4.9));
}
/** Porch with a green tent over four arches. */
function porch(m: Model, floor: number, w = 5) {
  if (floor > 1) m.color(BRICK).box(0, 0, 0, w, floor, w);
  m.around(4, () => m.at(0, floor, 0, () => {
    bay(m, straight(0, w / 2), -w / 2, w / 2, 0, 5, { w: w * 0.52, top: 3.9, depth: 0.7, steps: 3, back: true }, WHITE, BRICK);
    m.at(0, 0, w / 2 + 0.06, () => m.color(DEEP).quad([-w / 2, 4.3, 0], [w / 2, 4.3, 0], [w / 2, 4.6, 0], [-w / 2, 4.6, 0]));
  }));
  m.at(0, floor + 5, 0, () => {
    m.color(WHITE).box(0, 0, 0, w + 0.7, 0.5, w + 0.7);
    m.color(ROOF).lathe(0, 0.5, 0, [[w * 0.68, 0], [w * 0.4, 1.9], [0.12, 6.6]], 8, OCT);
    m.color(GOLD).lathe(0, 6.9, 0, [[0.15, 0], [0.35, 0.4], [0, 1.4]], 6);
  });
}

export default monument({
  lat: 55.7524865, lon: 37.623063, size: 250,
  mask: [[[-16, -7], [-13, -23], [-3, -20], [8, -18], [16, -19], [22, -4], [31, -2], [33, 6], [27, 12], [18, 9], [18, 18], [4, 24], [0, 30], [-9, 30], [-13, 14], [-22, 6], [-25, -7], [-28, -10], [-22, -18]]],
  build(m) {
    m.at(0, 0, 0, () => {
      // The gallery that ties the nine churches together: arches below, windows above and a green roof.
      const edge: P2[] = [[-19.5, -4.6], [-14.8, -9.6], [-14.8, -12.6], [-5, -12.6], [-4.8, -18.6], [4.8, -18.6], [5, -12.6], [13, -12.6], [13, -5], [19.6, -4.8], [19.6, 4.8], [13, 5], [13, 12.8], [5, 12.8], [4.8, 19.2], [-4.8, 19.2], [-5, 12.8], [-14.8, 12.8], [-14.8, 9.6], [-19.5, 4.6]];
      edge.forEach((a, i) => {
        const b = edge[(i + 1) % edge.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(long / 3.9)), w = long / n;
        const ux = (b[0] - a[0]) / long, uz = (b[1] - a[1]) / long;
        // The outline turns from the north to the east, so its outside is on the left and `s` runs backwards.
        const line = (s: number, d: number): P2 => [b[0] - ux * s - uz * d, b[1] - uz * s + ux * d];
        for (let k = 0; k < n; k++) {
          bay(m, line, k * w, (k + 1) * w, 0, 5.2, { w: w * 0.62, top: 4.2, depth: 0.6, steps: 3, fill: DARK }, BRICK, WHITE);
          const [p, q] = [line(k * w, 0), line((k + 1) * w, 0)], r = line((k + 0.5) * w, 0);
          m.color(k % 2 ? WHITE : BRICK).quad([p[0], 5.2, p[1]], [q[0], 5.2, q[1]], [q[0], 10, q[1]], [p[0], 10, p[1]]);
          m.at(r[0], 0, r[1], () => { pane(m, 0, 6.2, 0.05, w * 0.6, 3, false, k % 2 ? BRICK : WHITE); pane(m, 0, 6.5, 0.12, w * 0.38, 2.5, true); }, Math.atan2(q[1] - p[1], q[0] - p[0]));
        }
      });
      const grow = (k: number) => edge.map(([x, z]): P2 => [x + Math.sign(x) * k, z + Math.sign(z) * k]);
      m.color(WHITE).loft([{ ring: grow(0.3), y: 5 }, { ring: grow(0.3), y: 5.6 }], { top: false });
      m.color(WHITE).loft([{ ring: grow(0.1), y: 9.6 }, { ring: grow(0.7), y: 10.1 }], { top: false });
      m.color(ROOF).loft([{ ring: grow(0.7), y: 10.1 }, { ring: edge.map(([x, z]): P2 => [x * 0.62, z * 0.62]), y: 13 }]);
      // Covered stairs at the western corners.
      m.mirror("z", () => {
        m.at(-14.4, 0, 14.2, () => porch(m, 4.6));
        m.at(-14.2, 0, 22.6, () => porch(m, 0));
        m.color(WHITE);
        for (const x of [-16.6, -12]) {
          m.quad([x + 0.3, 0, 20.4], [x + 0.3, 0, 16.6], [x + 0.3, 6.2, 16.6], [x + 0.3, 1.6, 20.4]);
          m.quad([x - 0.3, 0, 16.6], [x - 0.3, 0, 20.4], [x - 0.3, 1.6, 20.4], [x - 0.3, 6.2, 16.6]);
          m.quad([x - 0.3, 1.6, 20.4], [x + 0.3, 1.6, 20.4], [x + 0.3, 6.2, 16.6], [x - 0.3, 6.2, 16.6]);
        }
        m.color("#cfc3b0").quad([-16.4, 0.3, 20.4], [-12, 0.3, 20.4], [-12, 4.8, 16.6], [-16.4, 4.8, 16.6]);
      });

      // The central church, under its tent.
      m.color(BRICK).lathe(0, 0, 0, [[7.9, 0], [7.9, 17]], 8, OCT);
      m.color(DEEP).lathe(0, 17, 0, [[7.9, 0], [7.1, 2.6]], 8, OCT);
      crown(m, 16.8, 7.4, 8, 5.4, 3.4, [BRICK]);
      m.color(BRICK).lathe(0, 19, 0, [[7.1, 0], [7.1, 9.6]], 8, OCT);
      ring(m, 21.6, 7.35, 0.5, 8, WHITE, OCT);
      m.around(8, () => {
        const z = 7.1 * FACE + 0.06;
        for (const x of [-2.5, 2.5]) m.color(WHITE).quad([x - 0.22, 22, z], [x + 0.22, 22, z], [x + 0.22, 28.4, z], [x - 0.22, 28.4, z]);
        m.color(WHITE).quad([-1, 23, z], [1, 23, z], [1, 27.6, z], [-1, 27.6, z]);
        m.color("glass").quad([-0.5, 23.5, z + 0.08], [0.5, 23.5, z + 0.08], [0.5, 27, z + 0.08], [-0.5, 27, z + 0.08]);
      });
      ring(m, 28.4, 7.7, 1.2, 8, WHITE, OCT);
      m.color(DEEP).lathe(0, 29.5, 0, [[7, 0], [5, 5.6]], 8, OCT);
      crown(m, 29.6, 6.3, 8, 4.7, 2.7, [TEAL, BRICK]);
      crown(m, 32, 5.6, 8, 3.8, 3, [BRICK, TEAL], OCT);
      m.color(BRICK).lathe(0, 34, 0, [[4.7, 0], [4.7, 5.4]], 8, OCT);
      m.around(8, () => {
        const z = 4.7 * FACE + 0.06;
        m.color(WHITE).quad([-0.9, 35.3, z], [0.9, 35.3, z], [0.9, 38.8, z], [-0.9, 38.8, z]);
        m.color("glass").quad([-0.4, 35.6, z + 0.08], [0.4, 35.6, z + 0.08], [0.4, 38.4, z + 0.08], [-0.4, 38.4, z + 0.08]);
      });
      ring(m, 39.2, 5.7, 1.1, 8, WHITE, OCT);
      crown(m, 40.3, 4.75, 8, 3.3, 1.9, [GREEN, BRICK]);
      const tent = (y: number) => 4.35 - ((y - 40.3) / 12.6) * 3.2;
      m.color("#c4604a").lathe(0, 40.3, 0, [[tent(40.3), 0], [tent(52.9), 12.6]], 8, OCT);
      m.around(8, () => {
        // White ribs on the corners, and rows of tiles on the faces.
        m.color(WHITE).beam([Math.sin(OCT) * tent(40.3), 40.3, Math.cos(OCT) * tent(40.3)], [Math.sin(OCT) * tent(52.9), 52.9, Math.cos(OCT) * tent(52.9)], 0.35);
        for (let k = 0; k < 4; k++) {
          const y = 43 + k * 2.3, z = tent(y) * FACE + 0.1, s = 0.5 - k * 0.05;
          m.color(k % 2 ? GREEN : YELLOW).quad([0, y - s, z + s * 0.24], [s, y, z], [0, y + s, z - s * 0.24], [-s, y, z]);
        }
      });
      ring(m, 52.4, 1.65, 0.8, 8, WHITE, OCT);
      m.color(BRICK).cylinder(0, 53.2, 0, 0.95, 2.6, 8);
      ring(m, 55.4, 1.35, 0.6, 8);
      m.color(GOLD).onion(0, 56, 0, 1.95, 5.2, 14);
      m.at(0, 60.8, 0, () => cross(m, 0, 6));

      m.at(-14.8, 0, 0, () => large(m, 4.7, 1.6, { kind: "diamonds", colors: [RED, TEAL], ribs: 7 }));
      m.at(0.2, 0, -13.6, () => large(m, 4.6, 0, { kind: "stripes", colors: [BLUE, WHITE], ribs: 10 }));
      m.at(14.5, 0, 0, () => large(m, 4.6, 0, { kind: "swirl", colors: [LEAF, "#e3d9a0"], ribs: 10 }));
      m.at(0.2, 0, 14.1, () => large(m, 4.7, 0, { kind: "zigzag", colors: ["#c5505a", WHITE], ribs: 10 }));
      m.at(-8.5, 0, -7.5, () => small(m, { kind: "diamonds", colors: [YELLOW, LEAF], ribs: 6 }));
      m.at(8.6, 0, -7.5, () => small(m, { kind: "swirl", colors: ["#7a4c6d", TEAL], ribs: 6 }));
      m.at(8.6, 0, 7.6, () => small(m, { kind: "swirl", colors: [GREEN, "#dfe3cd"], ribs: 6 }));
      m.at(-8.5, 0, 7.6, () => small(m, { kind: "diamonds", colors: [LEAF, "#cf8b3f"], ribs: 6 }));

      // The low chapel of St Basil, in the north-east corner.
      m.at(16, 0, -7.4, () => {
        m.color(BRICK).lathe(0, 0, 0, [[4.4, 0], [4.4, 8.6]], 8, OCT);
        ring(m, 8.4, 4.8, 0.7, 8, WHITE, OCT);
        m.color(ROOF).lathe(0, 9.1, 0, [[4.4, 0], [2.4, 1.4]], 8, OCT);
        crown(m, 9.4, 2.9, 8, 2, 1.6, [BRICK, TEAL]);
        m.color(BRICK).cylinder(0, 9.6, 0, 2.05, 4.3, 12);
        ring(m, 13.5, 2.4, 0.7, 12);
        onion(m, 14.1, 2.8, 5.4, { kind: "stripes", colors: [RED, LEAF, YELLOW], ribs: 9 });
        m.at(0, 19.1, 0, () => cross(m, 0, 5));
      });
      // The bell tower and its tent of green tiles.
      m.at(22.4, 0, 15.6, () => {
        m.color(BRICK).box(0, 0, 0, 6.4, 7, 6.4);
        m.color(WHITE).box(0, 7, 0, 6.9, 0.6, 6.9);
        m.color(BRICK).lathe(0, 7.6, 0, [[3.2, 0], [3.2, 3]], 8, OCT);
        m.around(8, () => m.at(0, 10.6, 0, () => {
          bay(m, straight(0, 3.2 * FACE), -3.2 * Math.sin(OCT), 3.2 * Math.sin(OCT), 0, 4.6, { w: 1.4, top: 3.6, depth: 0.5, steps: 3, fill: DARK }, BRICK, WHITE);
        }));
        crown(m, 14.8, 3, 8, 2.2, 1.7, [GREEN]);
        ring(m, 14.7, 3.5, 0.6, 8, WHITE, OCT);
        for (let k = 0; k < 5; k++) {
          const r = (y: number) => 3 - y * 0.165;
          m.color(k % 2 ? "#8fb08a" : ROOF).lathe(0, 15.3 + k * 2.88, 0, [[r(k * 2.88), 0], [r((k + 1) * 2.88), 2.88]], 8, OCT);
        }
        m.color(GOLD).onion(0, 29.7, 0, 0.9, 2, 10);
        m.at(0, 31.4, 0, () => cross(m, 0, 3.4));
      });
    }, TURN);
  },
});

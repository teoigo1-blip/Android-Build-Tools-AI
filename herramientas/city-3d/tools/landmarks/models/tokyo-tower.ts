import { monument } from "../landmark";
import type { P2, P3 } from "../model";

/** Half the width of the tower at a height. The legs stand 88 m apart and lean in all the way up. */
const PROFILE: [y: number, half: number][] = [
  [0, 47.5], [12, 40.5], [26, 33.2], [40, 27.4], [53, 23.4], [66, 19.8], [77, 17.2], [88, 15.2], [97, 13.8], [106, 12.6], [120, 11.2], [150, 9], [188, 6.8], [223, 5], [252, 3.7],
];
/** Width of a leg, until the four of them meet. */
const LEG: [number, number][] = [[0, 7.6], [53, 9.6], [88, 11.5]];
const at = (curve: [number, number][], y: number) => {
  const i = Math.max(1, curve.findIndex(([h]) => h >= y)), [a, p] = curve[i - 1], [b, q] = curve[i];
  return p + ((q - p) * (y - a)) / (b - a);
};
const ORANGE = "#e2552f", SHADE = "#c04527", WHITE = "#f3f0ea", GREY = "#d3d0ca";
/** Up to the main deck all is orange. From there to the tip, seven equal bands start and end in orange. */
const DECK = 132, TIP = 333, BAND = (TIP - DECK) / 7;
const bands = Array.from({ length: 8 }, (_, i) => DECK + i * BAND);
const paint = (y: number) => (y < DECK || Math.floor((y - DECK) / BAND) % 2 === 0 ? [ORANGE, SHADE] : [WHITE, GREY]);
/** A square with its corners cut. */
const cut = (half: number, corner: number): P2[] => {
  const k = half - corner;
  return [[half, -k], [half, k], [k, half], [-k, half], [-half, k], [-half, -k], [-k, -half], [k, -half]];
};

export default monument({
  lat: 35.65861, lon: 139.74556, size: 400,
  mask: [[[1.7, 67.5], [-75.4, 14.4], [-22.3, -62.7], [54.8, -9.6]]],
  build(m) {
    m.at(-10.3, 0, 2.4, () => {
      m.around(4, () => {
        // One leg: four rails joined by crosses on its four faces.
        const corner = (y: number, a: number, b: number): P3 => {
          const out = at(PROFILE, y), wide = at(LEG, y);
          return [out - a * wide, y, out - b * wide];
        };
        const [fx, , fz] = corner(0, 0.5, 0.5);
        m.color("#cfcac1").box(fx, 0, fz, 11, 3.4, 11);
        const legs = [3, 14.5, 27, 40, 53, 65, 77, 88];
        for (let i = 1; i < legs.length; i++) {
          const y0 = legs[i - 1], y1 = legs[i], thick = 1.7 - y0 / 120;
          m.color(ORANGE);
          for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) m.beam(corner(y0, a, b), corner(y1, a, b), thick);
          const faces = [[[0, 0], [1, 0]], [[0, 0], [0, 1]], [[1, 1], [1, 0]], [[1, 1], [0, 1]]];
          faces.forEach(([p, q], k) => {
            m.color(k < 2 ? ORANGE : SHADE);
            m.beam(corner(y0, p[0], p[1]), corner(y1, q[0], q[1]), thick * 0.5);
            m.beam(corner(y0, q[0], q[1]), corner(y1, p[0], p[1]), thick * 0.5);
            m.beam(corner(y1, p[0], p[1]), corner(y1, q[0], q[1]), thick * 0.5);
          });
        }
        // Between two legs: a deep girder with a brace under it, and crosses above.
        const face = (y: number, side: number): P3 => { const out = at(PROFILE, y); return [out, y, side * (out - at(LEG, y))]; };
        m.color(ORANGE);
        for (const y of [47, 53, 88]) m.beam(face(y, -1), face(y, 1), 1.3);
        for (let k = 0; k < 6; k++) {
          const [a, b] = [47, 53].map((y) => { const [x, , z] = face(y, 1); return (t: number): P3 => [x, y, z * (t * 2 - 1)]; });
          m.color(SHADE).beam(a(k / 6), b((k + 0.5) / 6), 0.6).beam(b((k + 0.5) / 6), a((k + 1) / 6), 0.6);
        }
        m.color(ORANGE);
        for (const side of [-1, 1]) {
          const [x, y, z] = face(33, side), [x2, y2, z2] = face(47, side);
          m.beam([x, y, z], [x2, y2, z2 * 0.42], 0.9);
        }
        for (const [y0, y1] of [[53, 70], [70, 88]]) {
          m.color(SHADE).beam(face(y0, -1), face(y1, 1), 0.8).beam(face(y0, 1), face(y1, -1), 0.8);
          m.color(ORANGE).beam(face(y1, -1), face(y1, 1), 0.8);
        }
        // Above, a single shaft. Every joint of the paint is a joint of the steel.
        const shaft = [88, 97, 106, 118, DECK, 142, 152, bands[1], 171, 181, bands[2], 200, 209, bands[3], 226, 236, bands[4], 252];
        for (let i = 1; i < shaft.length; i++) {
          const y0 = shaft[i - 1], y1 = shaft[i], a = at(PROFILE, y0), b = at(PROFILE, y1), thick = 1.5 - y0 / 340, [light, dark] = paint((y0 + y1) / 2);
          m.color(light).beam([a, y0, a], [b, y1, b], thick);
          m.beam([b, y1, -b], [b, y1, b], thick * 0.6);
          m.color(dark);
          if (y0 < DECK) {
            m.beam([a, y0, 0], [b, y1, 0], thick * 0.6);
            for (const s of [-1, 1]) m.beam([a, y0, 0], [b, y1, s * b], thick * 0.5).beam([a, y0, s * a], [b, y1, 0], thick * 0.5);
          } else m.beam([a, y0, a], [b, y1, -b], thick * 0.6).beam([a, y0, -a], [b, y1, b], thick * 0.6);
        }
      });

      // FootTown, five floors between the legs, and the lifts that leave from its roof.
      m.color("#cdb9a3").box(-0.5, 0, 0.4, 77, 20, 46);
      for (let floor = 0; floor < 4; floor++) m.color("glass").box(-0.5, 2 + floor * 4.6, 0.4, 77.5, 2.3, 46.5);
      m.color("#e4ddd2").box(-0.5, 20, 0.4, 78, 1, 47);
      m.color("#b8b2a8").box(16, 21, 8, 13, 3, 9).box(-24, 21, -9, 16, 2.6, 8);
      m.color(SHADE).box(0, 21, 0, 8.5, 97, 6.5);
      m.color("glass").box(0, 24, 0, 8.8, 90, 2.6);
      m.color(WHITE).box(0, DECK, 0, 3.4, 90, 3.4);

      // The main deck: two floors of windows, wider at the top.
      m.color(WHITE).loft([{ ring: cut(11.6, 3), y: 117 }, { ring: cut(14, 4), y: 119.6 }, { ring: cut(14, 4), y: 121 }], { bottom: true });
      m.color("glass").loft([{ ring: cut(13.7, 4), y: 121 }, { ring: cut(13.9, 4), y: 124 }], { top: false });
      m.color(WHITE).loft([{ ring: cut(14.3, 4.1), y: 124 }, { ring: cut(14.7, 4.2), y: 126 }], { bottom: true });
      m.color("glass").loft([{ ring: cut(14.4, 4.1), y: 126 }, { ring: cut(14.6, 4.1), y: 129.2 }], { top: false });
      m.color(WHITE).loft([{ ring: cut(15, 4.2), y: 129.2 }, { ring: cut(15, 4.2), y: 131 }, { ring: cut(13.6, 4), y: DECK }], { bottom: true });

      // The top deck, a ring of windows round the shaft.
      m.color(WHITE).lathe(0, 220.4, 0, [[4.8, 0], [7.4, 2.4], [7.4, 3.4]], 16);
      m.color("glass").lathe(0, 223.8, 0, [[7.2, 0], [7.4, 2.8]], 16);
      m.color(WHITE).lathe(0, 226.6, 0, [[7.8, 0], [7.8, 1], [6, 2.2]], 16);

      // The aerials: a drum on the last floor, and a mast in steps with its own bands.
      m.color(ORANGE).cylinder(0, 251.4, 0, 5.2, 1.4, 16).color(SHADE).cylinder(0, 252.8, 0, 4.2, 9.6, 16).color(ORANGE).cylinder(0, 262.4, 0, 4.6, 0.9, 16);
      const mast: [r: number, y0: number, y1: number][] = [[2, 263, bands[5]], [1.6, bands[5], 290], [1.25, 290, bands[6]], [0.95, bands[6], 320], [0.45, 320, TIP]];
      for (const [r, y0, y1] of mast) {
        const [light, dark] = paint((y0 + y1) / 2);
        m.color(light).cylinder(0, y0, 0, r, y1 - y0, 8);
        if (r > 0.9) for (let y = y0 + 1.6; y < y1 - 1; y += 3.4) m.color(dark).cylinder(0, y, 0, r + 0.75, 0.7, 8);
      }
    }, 0.5864);
  },
});

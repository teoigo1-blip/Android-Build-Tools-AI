import { domeProfile, drum, minaret, pane, sector } from "../europe";
import { monument } from "../landmark";
import type { P2, P3 } from "../model";

const WALL = "#dbae97", DEEP = "#cb9a83", PALE = "#e6cbb5", LEAD = "#97a2ab", DARK = "#87929b", STONE = "#ddd4c3", BRICK = "#c27a62", GOLD = "#d9b250";
/** The apse looks 33 degrees south of the east. Here it looks along x. */
const TURN = (32.8 * Math.PI) / 180;

export default monument({
  lat: 41.0085265, lon: 28.9800482, size: 400,
  mask: [([[-73, -44], [-51, -56], [2, -58.5], [22, -56], [22, -43], [58, -45], [65, -36], [63, -13], [54, -13], [48, 40], [46, 62.5], [29, 62.5], [27, 49], [-8, 50], [-17, 63], [-42, 75], [-60, 56], [-73, 44]] as P2[]).map(([x, z]): P2 => [x * Math.cos(TURN) - z * Math.sin(TURN), x * Math.sin(TURN) + z * Math.cos(TURN)])],
  build(m) {
    /** Block with a low lead roof, higher at the side `high` than at the eaves. */
    const block = (x0: number, x1: number, z0: number, z1: number, h: number, wall = WALL, rise = 0, high: "n" | "s" | "e" | "w" | "ridge" = "ridge") => {
      const ring: P2[] = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      m.color(wall).loft([{ ring, y: 0 }, { ring, y: h }], { top: false });
      const o = 0.45, out: P2[] = [[x0 - o, z0 - o], [x1 + o, z0 - o], [x1 + o, z1 + o], [x0 - o, z1 + o]];
      m.color(LEAD).loft([{ ring: out, y: h - 0.1 }, { ring: out, y: h + 0.5 }], { top: false });
      if (high === "ridge") {
        if (x1 - x0 >= z1 - z0) m.gable((x0 + x1) / 2, h + 0.5, (z0 + z1) / 2, x1 - x0 + 0.9, z1 - z0 + 0.9, rise);
        else m.at((x0 + x1) / 2, h + 0.5, (z0 + z1) / 2, () => m.gable(0, 0, 0, z1 - z0 + 0.9, x1 - x0 + 0.9, rise), Math.PI / 2);
      } else {
        const up = ([x, z]: P2) => h + 0.5 + ((high === "n" ? z === z0 - o : high === "s" ? z === z1 + o : high === "e" ? x === x1 + o : x === x0 - o) ? rise : 0);
        m.slope(out, up);
        const corner = out.map((p) => [p[0], up(p), p[1]] as P3);
        corner.forEach((p, i) => { const q = corner[(i + 1) % 4]; m.color(wall).quad([q[0], h + 0.5, q[2]], [p[0], h + 0.5, p[2]], p, q); });
      }
    };
    /** Row of windows on a wall that looks to one of the four sides. */
    const row = (side: "n" | "s" | "e" | "w", at: number, from: number, to: number, n: number, y: number, w: number, h: number) => {
      for (let i = 0; i < n; i++) {
        const s = from + ((to - from) * (i + 0.5)) / n;
        m.at(side === "e" || side === "w" ? at : s, 0, side === "e" || side === "w" ? s : at, () => {
          pane(m, 0, y - 0.35, 0.05, w + 0.8, h + 0.75, true, PALE);
          pane(m, 0, y, 0.12, w, h, true);
        }, { s: 0, w: Math.PI / 2, n: Math.PI, e: -Math.PI / 2 }[side]);
      }
    };

    m.at(0, 0, 0, () => {
      // Aisles and galleries round the nave, under sloping lead roofs.
      block(-38.6, 38.7, 22.4, 37, 20.5, WALL, 4.5, "n");
      block(-38.6, 38.7, -37.7, -22.4, 20.5, WALL, 4.5, "s");
      block(-38.6, 38.7, -22.4, 22.4, 24.5, WALL, 1, "ridge");
      for (const z of [37, -37.7]) for (const y of [4, 12.5]) row(z > 0 ? "s" : "n", z, -38, 38, 17, y, 1.7, y > 10 ? 4.4 : 5);
      row("e", 38.7, 23, 36, 3, 12.5, 1.7, 4.4);
      row("e", 38.7, -37, -23, 3, 12.5, 1.7, 4.4);

      // Two narthexes at the entrance, and the flying buttresses against them.
      block(-49.6, -38.6, -37.7, 37, 19, WALL, 2.4, "e");
      block(-57.1, -49.6, -36, 29.5, 8.6, WALL, 1.6, "e");
      row("w", -49.6, -34, 34, 13, 12.2, 1.9, 4);
      for (const z of [-27.2, -12.5, -5.2, 2, 9, 23]) {
        const at: P2[] = [[-61.4, 0], [-61.4, 10], [-57.5, 13.4], [-49.6, 16.6], [-49.6, 0]];
        m.color(PALE);
        for (let i = 1; i < 4; i++) {
          const [a, b] = [at[i], at[i + 1]];
          m.quad([a[0], 0, z + 1.2], [b[0], 0, z + 1.2], [b[0], i === 3 ? a[1] : b[1], z + 1.2], [a[0], a[1], z + 1.2]);
          m.quad([b[0], 0, z - 1.2], [a[0], 0, z - 1.2], [a[0], a[1], z - 1.2], [b[0], i === 3 ? a[1] : b[1], z - 1.2]);
          if (i < 3) m.color(LEAD).quad([a[0], a[1], z + 1.2], [b[0], b[1], z + 1.2], [b[0], b[1], z - 1.2], [a[0], a[1], z - 1.2]);
          m.color(PALE);
        }
        m.quad([-61.4, 0, z - 1.2], [-61.4, 0, z + 1.2], [-61.4, 10, z + 1.2], [-61.4, 10, z - 1.2]);
      }
      for (const z of [-20, -8.8, -1.6, 5.5, 16]) m.at(-57.1, 0, z, () => pane(m, 0, 1, 0.06, 2.6, 5.4, true, "#6b4a3e"), Math.PI / 2);

      // The square that carries the dome: great arches to the north and the south, half domes to the east and the west.
      const cube: P2[] = [[-20, -22.5], [20, -22.5], [20, 22.5], [-20, 22.5]];
      m.color(WALL).loft([{ ring: cube, y: 24 }, { ring: cube, y: 39.4 }], { top: false });
      m.color(LEAD).loft([{ ring: cube.map(([x, z]): P2 => [x * 1.025, z * 1.025]), y: 39.4 }, { ring: cube.map(([x, z]): P2 => [x * 1.025, z * 1.025]), y: 40 }, { ring: cube.map(([x, z]): P2 => [x * 0.93, z * 0.84]), y: 41.6 }]);
      for (const side of [1, -1]) {
        // The wall under each arch has two rows of windows.
        const face = side > 0 ? "s" : "n";
        m.at(0, 0, 0, () => {
          const arch = Array.from({ length: 13 }, (_, i): P2 => { const t = Math.PI - (i / 12) * Math.PI; return [Math.cos(t) * 11.2, 27 + Math.sin(t) * 11]; });
          m.color(DEEP);
          for (let i = 1; i < 13; i++) m.tri([0, 27, 22.58], [arch[i][0], arch[i][1], 22.58], [arch[i - 1][0], arch[i - 1][1], 22.58]);
        }, side > 0 ? 0 : Math.PI);
        row(face, side * 22.6, -9.4, 9.4, 7, 27.8, 1.5, 3.6);
        row(face, side * 22.6, -6.6, 6.6, 5, 32.6, 1.5, 3.3);
        // Massive buttress towers climb on both sides of the arch.
        for (const x of [-15.1, 14.8]) {
          const z0 = side > 0 ? 22 : -37.6, z1 = side > 0 ? 36.4 : -22;
          block(x - 3.8, x + 3.8, z0, z1, 30.5, WALL, 5.5, side > 0 ? "n" : "s");
          row(face, side > 0 ? z1 : z0, x - 2, x + 2, 1, 24.5, 1.2, 2.8);
          m.color(DARK).dome(x, 31.5, side * 33.4, 2.4, 2, 10, 3);
        }
      }

      // Half domes, each with two smaller ones at its sides.
      for (const side of [0, 1]) m.at(0, 0, 0, () => {
        m.at(19.4, 0, 0, () => {
          drum(m, 25, 16.6, 4, 15, WALL, { from: -Math.PI / 2, arc: Math.PI, fins: 0.7, cap: LEAD });
          m.color(LEAD);
          sector(m, [[17.2, 28.8], ...domeProfile(16.8, 10.4, 29.3, 6)], 18, -Math.PI / 2, Math.PI);
        });
        for (const z of [-14.2, 14.2]) m.at(26.4, 0, z, () => {
          drum(m, 22, 6.9, 2.6, 9, WALL, { from: z > 0 ? -0.6 : -2.2, arc: 2.8, fins: 0 });
          m.color(LEAD);
          sector(m, [[7.3, 24.4], ...domeProfile(7, 5.2, 24.8, 4)], 12, z > 0 ? -0.6 : -2.55, Math.PI);
        });
        // Vaults over the corners.
        m.color(DARK);
        for (const z of [-19.2, 19.2]) m.dome(35.4, 25, z, 2.6, 2.4, 10, 3);
      }, side * Math.PI);
      // The apse, with three sides, and the vault before it.
      m.at(37.5, 0, 0, () => {
        const ring = ([[-2, -7], [2.8, -7], [7, -2.8], [7, 2.8], [2.8, 7], [-2, 7]] as P2[]);
        m.color(WALL).loft([{ ring, y: 0 }, { ring, y: 25 }], { top: false });
        m.color(LEAD).loft([{ ring: ring.map(([x, z]): P2 => [x * 1.06, z * 1.06]), y: 25 }, { ring: ring.map(([x, z]): P2 => [x * 1.06, z * 1.06]), y: 25.6 }, { ring: ring.map(([x, z]): P2 => [x * 0.7 - 0.6, z * 0.7]), y: 28.4 }, { ring: ring.map(([x, z]): P2 => [x * 0.2 - 2, z * 0.2]), y: 29.8 }]);
        for (const y of [9.5, 17.5]) {
          for (const z of [-1.7, 0, 1.7]) m.at(7, 0, z, () => pane(m, 0, y, 0.06, 1.2, 5, true), -Math.PI / 2);
          for (const s of [-1, 1]) m.at(4.9, 0, s * 4.9, () => { for (const x of [-1.6, 0, 1.6]) pane(m, x, y, 0.06, 1.1, 5, true); }, s > 0 ? -Math.PI / 4 : (-Math.PI * 3) / 4);
        }
      });

      // The dome over its crown of forty windows.
      m.color(PALE).lathe(0, 41, 0, [[19.6, 0], [19.6, 0.9]], 40);
      drum(m, 41.6, 17.4, 4.6, 40, PALE, { fins: 1.6, cap: LEAD });
      m.color(LEAD).loft([[18.2, 46], [18, 46.6], ...domeProfile(16.9, 8.9, 46.7, 7).slice(0, -1)].map(([r, y], k) => ({ y, ring: Array.from({ length: 80 }, (_, i): P2 => { const a = (i / 80) * Math.PI * 2, f = r * (i % 2 || k < 2 ? 1 : 0.972); return [Math.cos(a) * f, Math.sin(a) * f]; }) })));
      m.color(DARK).dome(0, 55.2, 0, 3.9, 0.9, 20, 2);
      m.color(GOLD).lathe(0, 55.6, 0, [[0.5, 0], [0.9, 0.9], [0.3, 1.7], [0.6, 2.3], [0.15, 3], [0, 5.6]], 8);

      // Lower halls that lean on the church.
      block(-6.3, 1.9, 36.6, 48.3, 13, DEEP, 1.6, "n");
      block(9.2, 19.1, 37, 47.6, 15, WALL, 2, "n");
      block(26, 38.4, 36.6, 47.7, 11, DEEP, 1.6, "n");
      block(-19.6, -11.5, 36.3, 50.1, 15, WALL, 2, "n");
      block(-3.6, 10.6, -46.8, -37.4, 12, DEEP, 1.6, "s");
      block(-21.4, -7, -49.8, -37.4, 15, WALL, 2, "s");
      block(10.8, 20.8, -55, -37.4, 9.5, DEEP, 1.4, "ridge");
      block(-40, -33.4, -49.7, -37.4, 11, DEEP, 1.4, "s");
      block(38.6, 51, -21.9, -7, 9, DEEP, 1.4, "w");
      block(55, 63, -35.6, -14.5, 7.5, STONE, 1.6, "ridge");
      block(-69, -57.1, 21, 43, 9, DEEP, 1.6, "ridge");
      block(-70.3, -57.1, -41.4, -26.2, 9, DEEP, 1.6, "ridge");
      block(29.9, 45, 47.7, 61.4, 6, STONE, 1.4, "ridge");
      // Windows of those halls, and a pale course of stone along the nave.
      for (const [x0, x1, z, h] of [[-19.6, -11.5, 50.1, 15], [-6.3, 1.9, 48.3, 13], [9.2, 19.1, 47.6, 15], [26, 38.4, 47.7, 11]]) for (const y of [2.4, h - 5.6]) row("s", z, x0 + 0.6, x1 - 0.6, 3, y, 1.1, 2.9);
      for (const [x0, x1, z, h] of [[-21.4, -7, -49.8, 15], [-3.6, 10.6, -46.8, 12], [-40, -33.4, -49.7, 11]]) for (const y of [2, h - 5]) row("n", z, x0 + 0.6, x1 - 0.6, 3, y, 1.1, 2.6);
      row("e", 51, -20.5, -8.5, 4, 3, 1.4, 3.4);
      row("e", 45, 49, 60.5, 4, 1.6, 1.2, 2.6);
      row("s", 61.4, 31, 44, 4, 1.6, 1.2, 2.6);
      row("e", 63, -34.5, -15.5, 7, 2, 1.3, 3.2);
      row("w", -69, 22.5, 41.5, 5, 3, 1.3, 3.2);
      row("w", -70.3, -40, -27.6, 4, 3, 1.3, 3.2);
      m.color(PALE);
      for (const y of [10.9, 18.4]) for (const z of [37.1, -37.8]) m.box(0, y, z, 77.2, 0.6, 0.6);
      // Seams of the lead sheets on the great roofs.
      m.color(DARK);
      for (let x = -36; x <= 36; x += 6) if (Math.abs(Math.abs(x) - 15) > 4.5) for (const s of [1, -1]) m.beam([x, 21.1, s * 37], [x, 25.5, s * 22.6], 0.35);
      for (let z = -34; z <= 34; z += 6) m.beam([-49.6, 19.6, z], [-38.6, 21.9, z], 0.35);
      // The baptistery, which became the tomb of two sultans.
      m.at(-27.8, 0, 54, () => {
        const ring: P2[] = [[-8, -4], [-4.4, -8], [4.4, -8], [8, -4], [8, 4], [4.4, 8], [-4.4, 8], [-8, 4]];
        m.color(WALL).loft([{ ring, y: 0 }, { ring, y: 11.4 }], { top: false });
        m.color(LEAD).loft([{ ring: ring.map(([x, z]): P2 => [x * 1.05, z * 1.05]), y: 11.4 }, { ring: ring.map(([x, z]): P2 => [x * 1.05, z * 1.05]), y: 12 }]);
        drum(m, 12, 6.7, 1.6, 12, WALL, { fins: 0 });
        m.color(LEAD).dome(0, 13.6, 0, 6.9, 5.2, 20, 5);
        m.color(GOLD).lathe(0, 18.7, 0, [[0.3, 0], [0.45, 0.5], [0, 2.2]], 5);
        for (const z of [8, -8]) m.at(0, 0, 0, () => { for (const x of [-2.4, 2.4]) pane(m, x, 3, 8.06, 1.5, 4.4, true); }, z > 0 ? 0 : Math.PI / 2);
      });

      // Four minarets, each of its own time: two stout twins at the entrance, one of brick and a slender one.
      for (const [x, z] of [[-53.2, -39.7], [-53.3, 32.7]]) m.at(x, 0, z, () => {
        m.color(STONE).box(0, 0, 0, 7.6, 21, 7.6);
        m.loft([{ ring: [[-3.8, -3.8], [3.8, -3.8], [3.8, 3.8], [-3.8, 3.8]], y: 21 }, { ring: [[-2.2, -2.2], [2.2, -2.2], [2.2, 2.2], [-2.2, 2.2]], y: 27 }]);
        minaret(m, { r: 2.6, y: 22, balconies: [45], eaves: 53, top: 64, wall: STONE, lead: LEAD, sides: 14 });
      });
      m.at(43.3, 0, 33.2, () => {
        m.color(BRICK).box(0, 0, 0, 7.4, 19, 7.4);
        m.pyramid(0, 19, 0, 7.4, 7.4, 9);
        minaret(m, { r: 1.9, y: 20, balconies: [42.5], eaves: 50, top: 60, wall: BRICK, trim: PALE, lead: LEAD, sides: 12 });
      });
      m.at(53, 0, -39.2, () => {
        m.color(STONE).box(0, 0, 0, 7, 20, 7);
        m.pyramid(0, 20, 0, 7, 7, 10);
        minaret(m, { r: 1.7, y: 21, balconies: [44], eaves: 51.5, top: 62, wall: STONE, lead: LEAD, sides: 12 });
      });
    }, TURN);
  },
});

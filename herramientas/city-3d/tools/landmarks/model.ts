/**
 * A small kit to build monuments out of simple solids, in metres: x to the east, y up, z to the south.
 * Everything ends up as flat triangles with a colour. Used by the OpenStreetMap importer (osm.ts) and
 * by the monuments made by hand (models/).
 */
import { ShapeUtils, Vector2 } from "three";

export type P2 = [x: number, z: number];
export type P3 = [x: number, y: number, z: number];
type Move = (p: P3) => P3;

const same = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.004;

/** Drops the last digits, where machines differ, so that all of them cut a face into the same triangles. */
export const exact = (v: number) => Math.round(v * 1e6) / 1e6;

/** Points of a circle or an ellipse, starting at the east and turning towards the south. */
export function circle(r: number, sides = 24, rz = r, turn = 0): P2[] {
  return Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2 + turn;
    return [Math.cos(a) * r, Math.sin(a) * rz];
  });
}
/** A rectangle centred on the origin: `w` along x, `d` along z. */
export const rect = (w: number, d: number): P2[] => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];

export class Model {
  triangles: { at: [P3, P3, P3]; color: string }[] = [];
  /** Trees that the page plants: x, y, z and radius. Not moved by `at`. */
  trees: [number, number, number, number][] = [];
  private moves: Move[] = [];
  private paint = "#d9c9a8";

  /** Colour of what comes next, as #rrggbb. */
  color(hex: string) {
    this.paint = hex;
    return this;
  }
  /** Runs `make` with everything moved, then turned by `turn` radians (east towards south) and scaled. */
  at(x: number, y: number, z: number, make: () => void, turn = 0, scale = 1) {
    const cos = Math.cos(turn) * scale, sin = Math.sin(turn) * scale;
    this.moves.push(([a, b, c]) => [x + a * cos - c * sin, y + b * scale, z + a * sin + c * cos]);
    make();
    this.moves.pop();
    return this;
  }
  /** Runs `make` n times around the vertical axis. */
  around(n: number, make: (i: number) => void, from = 0, arc = Math.PI * 2) {
    for (let i = 0; i < n; i++) this.at(0, 0, 0, () => make(i), from + (arc * i) / n);
    return this;
  }
  /** Runs `make` as it is and mirrored east-west ("x") or north-south ("z"). */
  mirror(axis: "x" | "z", make: () => void) {
    make();
    this.moves.push(([x, y, z]) => (axis === "x" ? [-x, y, z] : [x, y, -z]));
    this.flips++;
    make();
    this.flips--;
    this.moves.pop();
    return this;
  }
  private flips = 0;

  /** One triangle, counter-clockwise seen from outside. */
  tri(a: P3, b: P3, c: P3) {
    const place = (p: P3) => this.moves.reduceRight((q, move) => move(q), p);
    const [p, q, r] = [a, b, c].map(place) as [P3, P3, P3];
    if (same(p, q) || same(q, r) || same(r, p)) return this;
    this.triangles.push({ at: this.flips % 2 ? [p, r, q] : [p, q, r], color: this.paint });
    return this;
  }
  /** Flat or slightly bent face of four corners, counter-clockwise seen from outside. */
  quad(a: P3, b: P3, c: P3, d: P3) {
    this.tri(a, b, c);
    this.tri(a, c, d);
    return this;
  }
  /** A horizontal face at a height, looking up, or down. `holes` are inside the ring. */
  flat(ring: P2[], y: number, holes: P2[][] = [], down = false) {
    this.slope(ring, () => y, holes, down);
  }
  /** Like `flat`, with a height for each point: a roof. */
  slope(ring: P2[], y: (p: P2) => number, holes: P2[][] = [], down = false) {
    if (ring.length < 3) return;
    const flat = [ring, ...holes].map((r) => r.map(([x, z]) => new Vector2(exact(x), exact(z))));
    const points = flat.flat();
    for (const face of ShapeUtils.triangulateShape(flat[0], flat.slice(1))) {
      const [p, q, r] = face.map((i) => points[i]);
      const up = (q.y - p.y) * (r.x - p.x) - (q.x - p.x) * (r.y - p.y) > 0;
      const at = (v: Vector2): P3 => [v.x, y([v.x, v.y]), v.y];
      if (up !== down) this.tri(at(p), at(q), at(r));
      else this.tri(at(p), at(r), at(q));
    }
  }
  /** Skin between rings with the same number of points, each at its own height, from the bottom up. */
  loft(rings: { ring: P2[]; y: number }[], { top = true, bottom = false } = {}) {
    const turn = (r: P2[]) => r.reduce((s, [x, z], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * z; }, 0);
    // Rings turn from east to south, so that the outside is on the left.
    const all = turn(rings.reduce((a, b) => (Math.abs(turn(a.ring)) > Math.abs(turn(b.ring)) ? a : b)).ring) < 0
      ? rings.map((r) => ({ ...r, ring: [...r.ring].reverse() })) : rings;
    for (let k = 1; k < all.length; k++) {
      const { ring: low, y: y0 } = all[k - 1], { ring: high, y: y1 } = all[k];
      low.forEach((a, i) => {
        const j = (i + 1) % low.length, b = low[j], c = high[j], d = high[i];
        this.quad([a[0], y0, a[1]], [d[0], y1, d[1]], [c[0], y1, c[1]], [b[0], y0, b[1]]);
      });
    }
    if (top) this.flat(all.at(-1)!.ring, all.at(-1)!.y);
    if (bottom) this.flat(all[0].ring, all[0].y, [], true);
    return this;
  }
  /** Upright solid with any outline. */
  prism(ring: P2[], y0: number, y1: number) {
    return this.loft([{ ring, y: y0 }, { ring, y: y1 }]);
  }
  /** Box centred on x, z that stands on y. */
  box(x: number, y: number, z: number, w: number, h: number, d: number) {
    return this.at(x, y, z, () => this.loft([{ ring: rect(w, d), y: 0 }, { ring: rect(w, d), y: h }], { bottom: y > 0.5 }));
  }
  /** Solid of revolution. `profile` goes from the bottom up as [radius, y]; a radius of 0 closes it. */
  lathe(x: number, y: number, z: number, profile: [r: number, y: number][], sides = 24, turn = 0) {
    return this.at(x, y, z, () => this.loft(profile.map(([r, h]) => ({ ring: circle(r, sides, r, turn), y: h })), { top: profile.at(-1)![0] > 0 }));
  }
  cylinder(x: number, y: number, z: number, r: number, h: number, sides = 16, rTop = r) {
    return this.lathe(x, y, z, [[r, 0], [rTop, h]], sides);
  }
  /** Half a sphere, or a taller or flatter dome with `h`. */
  dome(x: number, y: number, z: number, r: number, h = r, sides = 24, rows = 7) {
    const profile = Array.from({ length: rows + 1 }, (_, i): [number, number] => {
      const a = (i / rows) * (Math.PI / 2);
      return [i === rows ? 0 : r * Math.cos(a), h * Math.sin(a)];
    });
    return this.lathe(x, y, z, profile, sides);
  }
  /** Bulb with a point, as on Russian churches and Mughal tombs. */
  onion(x: number, y: number, z: number, r: number, h: number, sides = 20) {
    const p: [number, number][] = [[0.78, 0], [0.95, 0.1], [1, 0.22], [0.93, 0.36], [0.74, 0.5], [0.48, 0.62], [0.26, 0.73], [0.11, 0.86], [0, 1]];
    return this.lathe(x, y, z, p.map(([a, b]) => [a * r, b * h]), sides);
  }
  pyramid(x: number, y: number, z: number, w: number, d: number, h: number) {
    return this.at(x, y, z, () => {
      const ring = rect(w, d);
      this.loft([{ ring, y: 0 }, { ring: ring.map((): P2 => [0, 0]), y: h }], { top: false });
    });
  }
  /** Pitched roof over a rectangle, its ridge along x. `hip` is how far the ridge stops short of each end. */
  gable(x: number, y: number, z: number, w: number, d: number, h: number, hip = 0) {
    return this.at(x, y, z, () => {
      const [a, b, c, e] = rect(w, d).map(([px, pz]): P3 => [px, 0, pz]);
      const p: P3 = [-w / 2 + hip, h, 0], q: P3 = [w / 2 - hip, h, 0];
      this.quad(b, a, p, q);
      this.quad(e, c, q, p);
      this.tri(c, b, q);
      this.tri(a, e, p);
    });
  }
  /** Straight bar of square section between two points. */
  beam(a: P3, b: P3, width: number, high = width) {
    return this.tube([a, b], width / Math.SQRT2, 4, high / Math.SQRT2);
  }
  /** Round bar along a path. With 4 sides it is square. */
  tube(path: P3[], r: number, sides = 6, rUp = r) {
    const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    const rings = path.map((p, i) => {
      const along = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]));
      const side = unit(cross(along, Math.abs(along[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0])), up = cross(side, along);
      return Array.from({ length: sides }, (_, k): P3 => {
        const t = ((k + 0.5) / sides) * Math.PI * 2, s = Math.cos(t) * r, u = Math.sin(t) * rUp;
        return [p[0] + side[0] * s + up[0] * u, p[1] + side[1] * s + up[1] * u, p[2] + side[2] * s + up[2] * u];
      });
    });
    for (let i = 1; i < rings.length; i++) {
      for (let k = 0; k < sides; k++) {
        const n = (k + 1) % sides;
        this.quad(rings[i - 1][k], rings[i][k], rings[i][n], rings[i - 1][n]);
      }
    }
    for (let k = 1; k < sides - 1; k++) {
      this.tri(rings[0][0], rings[0][k], rings[0][k + 1]);
      this.tri(rings.at(-1)![0], rings.at(-1)![k + 1], rings.at(-1)![k]);
    }
    return this;
  }
  /**
   * Wall along x with arched or square openings, `depth` thick, centred on z = 0 and standing on y = 0.
   * Each opening: centre x, width, sill, height to its top; `round` makes the top half a circle.
   */
  arcade(w: number, h: number, depth: number, openings: { x: number; w: number; sill?: number; h: number; round?: boolean }[]) {
    const holes = openings.map(({ x, w: wide, sill = 0, h: top, round = true }) => {
      const r = wide / 2, spring = round ? top - r : top;
      const arch: P2[] = round ? Array.from({ length: 9 }, (_, i): P2 => [x + r * Math.cos((i / 8) * Math.PI), spring + r * Math.sin((i / 8) * Math.PI)]) : [[x + r, top], [x - r, top]];
      return [[x + r, sill], ...arch.filter(([, y]) => y > sill + 0.01), [x - r, sill]] as P2[];
    });
    // Doors reach the ground, so they are notches of the outline and not holes in it.
    const doors = holes.filter((_, i) => !(openings[i].sill ?? 0)).sort((a, b) => b[0][0] - a[0][0]);
    const outline: P2[] = [[-w / 2, 0], [-w / 2, h], [w / 2, h], [w / 2, 0], ...doors.flat()];
    const inside = holes.filter((_, i) => (openings[i].sill ?? 0) > 0);
    const shape = [outline, ...inside].map((r) => r.map(([x, y]) => new Vector2(exact(x), exact(y))));
    const points = shape.flat();
    for (const face of ShapeUtils.triangulateShape(shape[0], shape.slice(1))) {
      const [p, b, c] = face.map((i) => points[i]);
      const [q, r] = (b.x - p.x) * (c.y - p.y) - (b.y - p.y) * (c.x - p.x) < 0 ? [c, b] : [b, c];
      this.tri([p.x, p.y, depth / 2], [q.x, q.y, depth / 2], [r.x, r.y, depth / 2]);
      this.tri([p.x, p.y, -depth / 2], [r.x, r.y, -depth / 2], [q.x, q.y, -depth / 2]);
    }
    const rim = (ring: P2[], closed: boolean) => {
      for (let i = 0; i < ring.length - (closed ? 0 : 1); i++) {
        const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
        this.quad([ax, ay, depth / 2], [ax, ay, -depth / 2], [bx, by, -depth / 2], [bx, by, depth / 2]);
      }
    };
    rim([[w / 2, 0], [w / 2, h], [-w / 2, h], [-w / 2, 0]], false);
    for (const hole of holes) rim([...hole].reverse(), !!inside.includes(hole));
    return this;
  }
}

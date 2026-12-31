import { Color, MathUtils, Vector3 } from "three";
import type { Look } from "./looks";
import type { CityData } from "./tiles";

/**
 * Quarter turns of the opening view round the city, clockwise from above, to have the front of the
 * monument in the middle before the camera. The sun goes along: fronts are never in the shade.
 */
export function quarter({ size, landmarks }: Pick<CityData, "size" | "landmarks">) {
  const main = landmarks.find(({ face, at }) => face !== undefined && at && Math.max(Math.abs(at[0]), Math.abs(at[1])) < size * 0.08);
  return main ? (Math.round((main.face! - 147) / 90) + 4) % 4 : 0;
}

/** Lower the eye a little for a monument, keeping the skyline clear of the rooftops. */
export function openingView(city: Pick<CityData, "size" | "tallest" | "landmarks" | "terrain">) {
  const { size, tallest, landmarks } = city;
  const high = tallest / size;
  const monument = landmarks.length > 0;
  const target = new Vector3(0, Math.max((city.terrain?.relief ?? 0) * 0.45, Math.min(tallest * 0.18, size * 0.06)), 0);
  const back = 1 + Math.max(0, high - (monument ? 0.4 : 0.35)) * 0.95;
  const eye = new Vector3(1.25, monument ? 1.24 : 1.45, 1.95).multiplyScalar(size * back).applyAxisAngle(new Vector3(0, 1, 0), (-quarter(city) * Math.PI) / 2).add(target);
  return { eye, target };
}

/** The sun turns with the front of the monument: `turn` counts quarters. */
export function towardsSun({ sun }: Look, turn = 0) {
  const height = MathUtils.degToRad(sun.height), azimuth = MathUtils.degToRad(sun.azimuth + turn * 90);
  return new Vector3(Math.sin(azimuth) * Math.cos(height), Math.sin(height), -Math.cos(azimuth) * Math.cos(height));
}

/** Khronos PBR Neutral, the tone mapping of the page. Changes the colour in place. */
export function mapTones(c: [number, number, number]) {
  const min = Math.min(c[0], c[1], c[2]);
  const offset = min < 0.08 ? min - 6.25 * min * min : 0.04;
  const peak = Math.max(c[0], c[1], c[2]) - offset;
  const newPeak = peak > 0.76 ? 1 - 0.0576 / (peak - 0.52) : peak;
  const gray = peak > 0.76 ? 1 - 1 / (0.15 * (peak - newPeak) + 1) : 0;
  const scale = peak > 0.76 ? newPeak / peak : 1;
  for (let k = 0; k < 3; k++) c[k] = (c[k] - offset) * scale * (1 - gray) + newPeak * gray;
}

const UP = new Vector3(0, 1, 0);
/** How far round the empty base starts, in radians: it turns into the opening view as the city rises. */
export const SWING = 0.35;

/** The eye over an empty base, waiting for its city. */
export function waitingView(size: number) {
  const { eye, target } = openingView({ size, tallest: 0, landmarks: [] });
  return { eye: eye.sub(target).applyAxisAngle(UP, SWING).add(target), target };
}

/** Cells per side to look for the tallest point of each. */
const CELLS = 14;
/**
 * A few points that take up on screen what the whole model does: the corners of the plinth, from
 * `floor` up, and the top of the tallest thing in each part of the square.
 */
export function outline(size: number, floor: number, solids: ArrayLike<number>[] = []) {
  const best = new Map<number, [number, number, number]>();
  for (const at of solids) {
    for (let i = 0; i < at.length; i += 3) {
      const cell = Math.floor((at[i] / size + 0.5) * CELLS) * 100 + Math.floor((at[i + 2] / size + 0.5) * CELLS);
      const top = best.get(cell);
      if (!top || at[i + 1] > top[1]) best.set(cell, [at[i], at[i + 1], at[i + 2]]);
    }
  }
  const half = size * 0.5175;
  const corners = [0, floor].flatMap((y) => [[-half, y, -half], [half, y, -half], [half, y, half], [-half, y, half]]);
  return [...corners, ...best.values()].map((p) => new Vector3(...p));
}

/** An empty base leaves some air for what will stand on it, not to shrink much when it does. */
export const waitingOutline = (size: number, floor: number) => outline(size, floor, [[0, size * 0.22, 0]]);

/** Left, right, bottom and top of the model, on a screen one unit away from the eye. */
export type Box = [number, number, number, number];

export function boxOf(points: Vector3[], eye: Vector3, target: Vector3): Box {
  const ahead = target.clone().sub(eye).normalize();
  const right = ahead.clone().cross(UP).normalize(), up = right.clone().cross(ahead);
  const box: Box = [Infinity, -Infinity, Infinity, -Infinity], at = new Vector3();
  for (const p of points) {
    const depth = at.copy(p).sub(eye).dot(ahead), x = at.dot(right) / depth, y = at.dot(up) / depth;
    box[0] = Math.min(box[0], x);
    box[1] = Math.max(box[1], x);
    box[2] = Math.min(box[2], y);
    box[3] = Math.max(box[3], y);
  }
  return box;
}

/** The room the model needs all the way round: it turns by itself, and must not breathe as it does. */
export function sweptBox(points: Vector3[], eye: Vector3, target: Vector3): Box {
  const from = new Vector3(), all: Box = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < 24; i++) {
    const box = boxOf(points, from.copy(eye).sub(target).applyAxisAngle(UP, (i * Math.PI) / 12).add(target), target);
    for (const k of [0, 2]) all[k] = Math.min(all[k], box[k]);
    for (const k of [1, 3]) all[k] = Math.max(all[k], box[k]);
  }
  return all;
}

/** An upright picture leaves half of itself empty from the usual height: this one looks from further up. */
export function uprightView(points: Vector3[], eye: Vector3, target: Vector3, shape: number) {
  const away = eye.clone().sub(target), side = away.clone().cross(UP).normalize(), best = eye.clone();
  for (let k = 0; k < 14; k++) {
    const [x0, x1, y0, y1] = boxOf(points, best, target);
    if ((y1 - y0) / (x1 - x0) > shape * 0.8 || away.y / away.length() > 0.64) break;
    best.copy(away.applyAxisAngle(side, 0.035)).add(target);
  }
  return best;
}

/**
 * The empty base as flat shapes, for the page to have it before any script arrives. It is the same
 * that the scene draws first, from the same place.
 */
export function drawnBase(look: Look) {
  const size = 600, { eye, target } = waitingView(size);
  // The measures of the scene: see buildModel in scene.ts.
  const thick = size * 0.012, deck = -3.15, floor = deck - thick - size * 0.055;
  const [x0, x1, y0, y1] = sweptBox(waitingOutline(size, floor), eye, target);
  const ahead = target.clone().sub(eye).normalize();
  const right = ahead.clone().cross(UP).normalize(), up = right.clone().cross(ahead);
  const on = (x: number, y: number, z: number) => {
    const at = new Vector3(x, y, z).sub(eye), depth = at.dot(ahead);
    return `${((at.dot(right) / depth) * 1000).toFixed(1)},${((-at.dot(up) / depth) * 1000).toFixed(1)}`;
  };
  const sun = towardsSun(look);
  /** The colour that the lights of the scene give to a face. */
  const lit = (color: string, normal: Vector3, glow = 0) => {
    const own = new Color(color), sky = new Color(look.ambient.sky), ground = new Color(look.ambient.ground);
    const light = ground.lerp(sky, normal.y / 2 + 0.5).multiplyScalar(look.ambient.power / Math.PI);
    light.add(new Color(look.sun.color).multiplyScalar((look.sun.power / Math.PI) * Math.max(0, normal.dot(sun))));
    const c = own.clone().multiply(light).add(own.multiplyScalar(glow));
    const rgb: [number, number, number] = [c.r, c.g, c.b];
    mapTones(rgb);
    return `#${c.fromArray(rgb).getHexString()}`;
  };
  const face = (points: [number, number, number][], fill: string) => ({ points: points.map((p) => on(...p)).join(" "), fill });
  const h = size / 2, w = size * 0.5175, top = deck - thick;
  const x = new Vector3(1, 0, 0), z = new Vector3(0, 0, 1);
  return {
    viewBox: [x0, -y1, x1 - x0, y1 - y0].map((v) => (v * 1000).toFixed(1)).join(" "),
    faces: [
      face([[-w, top, w], [w, top, w], [w, top, -w], [-w, top, -w]], lit(look.plinth, UP)),
      face([[-w, top, w], [w, top, w], [w, floor, w], [-w, floor, w]], lit(look.plinth, z, look.glow)),
      face([[w, top, w], [w, top, -w], [w, floor, -w], [w, floor, w]], lit(look.plinth, x, look.glow)),
      face([[-h, 0, h], [h, 0, h], [h, top, h], [-h, top, h]], lit(look.soil, z)),
      face([[h, 0, h], [h, 0, -h], [h, top, -h], [h, top, h]], lit(look.soil, x)),
      face([[-h, 0, h], [h, 0, h], [h, 0, -h], [-h, 0, -h]], lit(look.land, UP, look.glow * 0.4)),
    ],
  };
}
export type DrawnBase = ReturnType<typeof drawnBase>;

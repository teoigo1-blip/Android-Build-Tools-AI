import type { Vector3 } from "three";
import { elevationOf } from "./terrain";
import { fillTriangles } from "./card-raster";
import { lampSpots } from "./ground";
import type { MeshData } from "./mesh";
import type { CityData } from "./tiles";
import type { Tree } from "./trees";

/**
 * The soft light of a studio, worked out once per city from a map of heights: how much sky each
 * place sees, the glow of the street lamps, the shallows, and the shadow of the model on the table.
 * The page reads it as a texture and the share card as it is, so that both have the same shades.
 */

/** Cells across the map, which goes from edge to edge of the plinth. */
const SIDE = 384;
/** Of the table: soft shadows need no more. It is `TABLE` times as wide as the city. */
export const TABLE_SIDE = 224;
export const TABLE = 5;
/** Side of the plinth, in sides of the city. */
export const PLINTH = 1.035;

/** How far from a wall it looks for what is in front, and the heights that count as a lot close by and further away. In sides of the city. */
export const REACH = { step: 0.007, near: 0.007, wide: 0.03 };
/** The most light of the sky that they take. */
export const TAKES = { near: 0.5, wide: 0.55 };
/** The sun of a studio is a lamp with a size: corners lose some of it too. */
export const SOFTBOX = 0.4;
/** Metres above the street where the light of the lamps is down to a third. */
export const LAMP_HEIGHT = 9;

/** Three box blurs are as good as a soft brush, and cost the same at any width. */
function blur(map: Float32Array, sigma: number, side = SIDE) {
  const radius = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2)), width = radius * 2 + 1;
  let from = map.slice(), to = new Float32Array(map.length);
  // Each pass blurs the rows and writes them as columns: an even number leaves the map as it was.
  for (let pass = 0; pass < 6; pass++) {
    for (let row = 0; row < side; row++) {
      const o = row * side;
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += from[o + Math.min(side - 1, Math.max(0, i))];
      for (let i = 0; i < side; i++) {
        to[i * side + row] = sum / width;
        sum += from[o + Math.min(side - 1, i + radius + 1)] - from[o + Math.max(0, i - radius)];
      }
    }
    [from, to] = [to, from];
  }
  return from;
}

/** It stops now and then, for the server to answer others. The page runs it in one go: see `atOnce`. */
export function* shadeOf(city: CityData, solids: MeshData[], trees: Tree[], shoresAt: Float32Array) {
  const { size } = city, span = size * PLINTH, scale = SIDE / span, middle = SIDE / 2;

  // The heights: only what faces up matters.
  const heights = new Float32Array(SIDE * SIDE), points: number[] = [];
  if (city.terrain) {
    const getElevation = elevationOf(city);
    for (let i = 0; i < heights.length; i++) {
      const x = (i % SIDE + 0.5 - middle) / scale, z = (Math.floor(i / SIDE) + 0.5 - middle) / scale;
      if (Math.max(Math.abs(x), Math.abs(z)) <= size / 2) heights[i] = getElevation(x, z);
    }
  }
  for (const { position, normal, index, tags } of solids) {
    for (let i = 0; i < (index?.length ?? tags.length); i += 3) {
      if (normal[(index?.[i] ?? i) * 3 + 1] < 0.2) continue;
      for (let k = i; k < i + 3; k++) {
        const c = (index?.[k] ?? k) * 3;
        points.push(position[c] * scale + middle, position[c + 2] * scale + middle, position[c + 1]);
      }
    }
    yield;
  }
  fillTriangles(Float32Array.from(points), SIDE, SIDE, heights);
  yield;
  for (const { x, y = 0, z, r } of trees) {
    const cx = x * scale + middle, cz = z * scale + middle, reach = r * scale;
    for (let row = Math.max(0, Math.round(cz - reach)); row < Math.min(SIDE, cz + reach); row++) {
      for (let col = Math.max(0, Math.round(cx - reach)); col < Math.min(SIDE, cx + reach); col++) {
        heights[row * SIDE + col] = Math.max(heights[row * SIDE + col], y + r * 2);
      }
    }
  }
  let top = 1;
  for (const h of heights) top = Math.max(top, h);

  // As square roots: a lone tower weighs less on the streets around it, and low heights keep their detail.
  const roots = heights.map((h) => Math.sqrt(h / top));
  const near = blur(roots, 1.8);
  yield;
  const wide = blur(roots, 10);
  yield;

  const spots = new Float32Array(SIDE * SIDE), shores = new Float32Array(SIDE * SIDE);
  const drop = (map: Float32Array, x: number, z: number, much: number) => {
    const col = Math.floor(x * scale + middle), row = Math.floor(z * scale + middle);
    if (col >= 0 && row >= 0 && col < SIDE && row < SIDE) map[row * SIDE + col] += much;
  };
  // A lamp every 34 m, blurred over some 7: this makes the middle of a street 0.6, and leaves room for crossings.
  const soft = 7 * scale;
  for (const [x, z] of lampSpots(city)) drop(spots, x, z, 0.6 * 34 * scale * soft * 2.5);
  // Alleys and garden paths have small lamps of their own: whole old towns have nothing else.
  for (const { kind, pts } of city.lines) {
    if (kind !== "path") continue;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], steps = Math.ceil(Math.hypot(bx - ax, bz - az) * scale);
      for (let k = 0; k < steps; k++) drop(spots, ax + ((bx - ax) * (k + 0.5)) / steps, az + ((bz - az) * (k + 0.5)) / steps, 0.2 * soft * 2.5);
    }
  }
  const glow = blur(spots, soft);
  yield;
  const position = shoresAt, edge = size / 2 - 0.1;
  for (let i = 0; i < position.length; i += 12) {
    // Four corners a wall: the first is at one end and the third at the other.
    const [ax, az, bx, bz] = [position[i], position[i + 2], position[i + 6], position[i + 8]];
    if (Math.max(Math.abs(ax + bx), Math.abs(az + bz)) / 2 > edge) continue;
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) * scale);
    for (let k = 0; k < steps; k++) drop(shores, ax + ((bx - ax) * (k + 0.5)) / steps, az + ((bz - az) * (k + 0.5)) / steps, 1);
  }
  yield;
  const shore = blur(shores, 11);
  yield;

  const cells = new Uint8Array(SIDE * SIDE * 4);
  for (let i = 0; i < SIDE * SIDE; i++) {
    cells[i * 4] = near[i] * 255;
    cells[i * 4 + 1] = wide[i] * 255;
    cells[i * 4 + 2] = Math.min(255, glow[i] * 255);
    cells[i * 4 + 3] = 150 * (1 - Math.exp(-shore[i] * 11 * 1.2));
  }

  return { cells, heights, top, size, side: SIDE };
}

/** Plain numbers, so that a worker can send them. */
export type Shade = ReturnType<typeof shadeOf> extends Generator<void, infer R> ? R : never;

/** Reads the map as the graphics card does. */
export function placeIn({ cells, size }: Shade) {
  const scale = SIDE / (size * PLINTH), middle = SIDE / 2, out = [0, 0, 0, 0];
  return (x: number, z: number) => {
    const u = Math.min(SIDE - 1.001, Math.max(0, x * scale + middle - 0.5)), v = Math.min(SIDE - 1.001, Math.max(0, z * scale + middle - 0.5));
    const col = Math.floor(u), row = Math.floor(v), a = u - col, b = v - row, i = (row * SIDE + col) * 4;
    for (let k = 0; k < 4; k++) {
      const p = cells[i + k], q = cells[i + 4 + k], r = cells[i + SIDE * 4 + k], s = cells[i + SIDE * 4 + 4 + k];
      out[k] = (p + (q - p) * a + (r + (s - r) * a - p - (q - p) * a) * b) / 255;
    }
    return out;
  };
}

/**
 * The table: the shadow of the model in the first of two channels, wider and softer the further
 * it falls, and in the second how close the plinth is. `sun` points at it, and `floor` is the table.
 */
export function* tableShadow({ heights, top, size }: Shade, sun: Vector3, floor: number) {
  const span = size * PLINTH, scale = SIDE / span, middle = SIDE / 2;
  const crowns = blur(heights, 1), dark = new Float32Array(TABLE_SIDE * TABLE_SIDE), half = span / 2, cell = (size * TABLE) / TABLE_SIDE;
  const flat = Math.hypot(sun.x, sun.z), dx = sun.x / flat, dz = sun.z / flat, climb = sun.y / flat;
  for (let row = 0; row < TABLE_SIDE; row++) {
    if (row % 32 === 0) yield;
    for (let col = 0; col < TABLE_SIDE; col++) {
      const x = (col + 0.5 - TABLE_SIDE / 2) * cell, z = (row + 0.5 - TABLE_SIDE / 2) * cell, i = row * TABLE_SIDE + col;
      // Where the way to the sun goes over the plinth.
      const x1 = (-half - x) / dx, x2 = (half - x) / dx, z1 = (-half - z) / dz, z2 = (half - z) / dz;
      const from = Math.max(0, Math.min(x1, x2), Math.min(z1, z2)), to = Math.min(Math.max(x1, x2), Math.max(z1, z2), (top - floor) / climb);
      if (from >= to) continue;
      const step = Math.max(1 / scale, (to - from) / 90);
      let open = 1;
      for (let t = from + step * 0.5; t < to && open > 0; t += step) {
        const c = Math.min(SIDE - 1, Math.floor((x + dx * t) * scale + middle)), r = Math.min(SIDE - 1, Math.floor((z + dz * t) * scale + middle));
        open = Math.min(open, 0.5 + (t * climb + floor - crowns[r * SIDE + c]) / (t * 0.3 + cell));
      }
      const much = 1 - Math.max(0, open);
      dark[i] = much * much * (3 - 2 * much);
    }
  }
  const smooth = blur(dark, 1, TABLE_SIDE), shadow = new Uint8Array(dark.length * 2);
  for (let i = 0; i < dark.length; i++) {
    const x = ((i % TABLE_SIDE) + 0.5 - TABLE_SIDE / 2) * cell, z = (Math.floor(i / TABLE_SIDE) + 0.5 - TABLE_SIDE / 2) * cell;
    const gap = Math.hypot(Math.max(0, Math.abs(x) - half), Math.max(0, Math.abs(z) - half));
    shadow[i * 2] = smooth[i] * 255;
    shadow[i * 2 + 1] = 255 * Math.exp(-gap / (size * 0.03));
  }
  return shadow;
}

export function atOnce<R>(steps: Generator<void, R>) {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** Share of the light of the sky that reaches a height `y`, from what `at` says of the place. The page has the same in GLSL: see facade.ts. */
export function openness(near: number, wide: number, y: number, top: number, size: number) {
  const from = Math.max(0, y);
  const a = Math.max(0, near * near * top - from) / (size * REACH.near), b = Math.max(0, wide * wide * top - from) / (size * REACH.wide);
  return (1 - (TAKES.near * a) / (1 + a)) * (1 - (TAKES.wide * b) / (1 + b));
}

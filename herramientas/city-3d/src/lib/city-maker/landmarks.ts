import { inside } from "./geometry";
import { project, type Area } from "./area";
import type { Pt } from "./tiles";

/**
 * Prebuilt monuments. Each file holds one or more
 * pieces; a piece is a building that takes the place of those of the map under its `mask`.
 */
export type Landmark = {
  id: string; name: string; spanish: string; city: string; lat: number; lon: number;
  /** Side of the square that suits it, in metres. */
  size: number;
  /** Whether it has a file. The others can only be searched for. */
  drawn: boolean;
};
/** A crown of radius `r` standing at a height `y`. */
export type Crown = { x: number; y: number; z: number; r: number };
/**
 * Triangles in metres of the model. `paint` is one number per triangle: a colour, and 128 more under rows of windows.
 * `face` is where its front looks, in degrees clockwise from north, and `at` its middle.
 */
export type Solid = { mask: Pt[][]; points: Float32Array; index: Uint16Array; paint: Uint8Array; colors: string[]; long?: boolean; trees?: Crown[]; face?: number; at?: Pt };
/** Where the monuments come from: the page asks the server, and the server its database. */
export type LandmarkSource = {
  /** Those that a square may show. */
  near: (area: Pick<Area, "lat" | "lon" | "size">, signal: AbortSignal) => Promise<Locations>;
  /** A file, without its compression. */
  model: (id: string, signal: AbortSignal) => Promise<Uint8Array<ArrayBuffer>>;
};
/** `reach` is how far it goes from its place, in metres. */
export type Locations = [id: string, lat: number, lon: number, reach: number][];

/** Colour of the panes: they follow the look, and shine at night. */
export const GLASS = "glass";
/** Unit of the coordinates in the files, in metres. */
export const UNIT = 0.05;

export type Row = [id: string, name: string, spanish: string, city: string, lat: number, lon: number, size: number, drawn: 0 | 1];
export const fromRows = (rows: Row[]) =>
  rows.map(([id, name, spanish, city, lat, lon, size, drawn]): Landmark => ({ id, name, spanish, city, lat, lon, size, drawn: !!drawn }));

/** `long` pieces, such as bridges, may stick out of the model and are cut at its edge. */
/** `trees`, four numbers each: x, y, z and ten times the radius. The page plants them like those of the map. */
export type Piece = { mask: Pt[][]; points: number; triangles: number; long?: boolean; trees?: number[]; face?: number };

/** After the length of the header come the header (JSON) and the numbers of all the pieces. */
export function unpack({ buffer: data }: Uint8Array<ArrayBuffer>) {
  const [length] = new Uint32Array(data, 0, 1);
  const { colors, pieces } = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length))) as { colors: string[]; pieces: Piece[] };
  let at = 4 + length;
  return pieces.map(({ mask, points, triangles, long, face, trees = [] }) => {
    const take = (bytes: number) => data.slice(at, (at += bytes));
    const wood = Array.from({ length: trees.length / 4 }, (_, i): Crown => ({ x: trees[i * 4], y: trees[i * 4 + 1], z: trees[i * 4 + 2], r: trees[i * 4 + 3] / 10 }));
    return { mask, long, face, colors, trees: wood, points: new Int16Array(take(points * 6)), index: new Uint16Array(take(triangles * 6)), paint: new Uint8Array(take(triangles)) };
  });
}

/** Cuts the triangles at the border of the model. */
function trim(solid: Solid, half: number): Solid {
  const points: number[] = [], paint: number[] = [];
  solid.paint.forEach((color, t) => {
    let shape = [0, 1, 2].map((k) => [...solid.points.subarray(solid.index[t * 3 + k] * 3, solid.index[t * 3 + k] * 3 + 3)]);
    for (const [axis, sign] of [[0, 1], [0, -1], [2, 1], [2, -1]]) {
      shape = shape.flatMap((a, i) => {
        const b = shape[(i + 1) % shape.length], da = half - a[axis] * sign, db = half - b[axis] * sign;
        const cut = da >= 0 !== db >= 0 ? [a.map((v, k) => v + ((b[k] - v) * da) / (da - db))] : [];
        return da >= 0 ? [a, ...cut] : cut;
      });
    }
    for (let i = 2; i < shape.length; i++) {
      points.push(...shape[0], ...shape[i - 1], ...shape[i]);
      paint.push(color);
    }
  });
  return { ...solid, points: Float32Array.from(points), index: Uint16Array.from({ length: points.length / 3 }, (_, i) => i), paint: Uint8Array.from(paint) };
}

/** The monuments inside a square. The city is still fine without them. */
export async function loadLandmarks(
  area: Pick<Area, "lat" | "lon" | "size">, source: LandmarkSource, signal: AbortSignal,
) {
  let missingLandmarks = false;
  const half = area.size / 2;
  const near = (await source.near(area, signal).catch(() => { missingLandmarks = true; return []; })).flatMap(([id, lat, lon, reach]) => {
    const at = project(area, { lat, lon });
    return Math.max(Math.abs(at[0]), Math.abs(at[1])) <= half + reach ? [{ id, at }] : [];
  });
  const files = await Promise.all(near.map(async ({ id, at: [x, z] }) => {
    try {
      return unpack(await source.model(id, signal)).flatMap(({ points, mask, long, trees, ...rest }) => {
        const placed = new Float32Array(points.length);
        let most = 0;
        for (let i = 0; i < points.length; i += 3) {
          placed[i] = points[i] * UNIT + x;
          placed[i + 1] = points[i + 1] * UNIT;
          placed[i + 2] = points[i + 2] * UNIT + z;
          most = Math.max(most, Math.abs(placed[i]), Math.abs(placed[i + 2]));
        }
        const wood = trees.map((t) => ({ ...t, x: t.x + x, z: t.z + z })).filter((t) => Math.max(Math.abs(t.x), Math.abs(t.z)) < half - t.r);
        const solid = { ...rest, at: [x, z] as Pt, long, trees: wood, points: placed, mask: mask.map((ring) => ring.map(([a, b]): Pt => [a + x, b + z])) };
        if (most <= half) return [solid];
        // Half a tower would show its inside: the plain building of the map, which is cut well, stays.
        const cut = long ? trim(solid, half) : undefined;
        return cut?.paint.length ? [cut] : [];
      });
    } catch {
      missingLandmarks = true;
      return [];
    }
  }));
  return { landmarks: files.flat(), missingLandmarks };
}

/** Whether a point is under one of the monuments. */
export function covered(solids: Solid[]) {
  const masks = solids.flatMap(({ mask }) => mask).map((ring) => {
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
    return { ring, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });
  return (x: number, z: number) =>
    masks.some(({ ring, x0, x1, z0, z1 }) => x >= x0 && x <= x1 && z >= z0 && z <= z1 && inside([x, z], ring));
}

/** Tells the shader that a face is a pane by itself: see facade.ts. */
export const PANE = -100;

/** All the monuments as one mesh with flat faces. A tag is the place of its colour in `colors`. */
export function landmarkMesh(solids: Solid[]) {
  // Flat faces need their own normals, so an index would just count from zero.
  const count = solids.reduce((n, s) => n + s.index.length, 0);
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3);
  const tags = new Uint16Array(count), uvs = new Float32Array(count * 2);
  const colors: string[] = [];
  let offset = 0;
  solids.forEach(({ points, index, paint, colors: own }, order) => {
    const place = own.map((c) => {
      if (!colors.includes(c)) colors.push(c);
      return colors.indexOf(c);
    });
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
      const ux = points[b] - points[a], uy = points[b + 1] - points[a + 1], uz = points[b + 2] - points[a + 2];
      const vx = points[c] - points[a], vy = points[c + 1] - points[a + 1], vz = points[c + 2] - points[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
      const tag = place[paint[i / 3] & 127];
      for (let k = i; k < i + 3; k++) {
        const to = (offset + k) * 3, from = index[k] * 3;
        position[to] = points[from];
        position[to + 1] = points[from + 1];
        position[to + 2] = points[from + 2];
        normal[to] = nx / l;
        normal[to + 1] = ny / l;
        normal[to + 2] = nz / l;
        tags[offset + k] = tag;
      }
    }

    // Adjacent triangles of a wall share one run of windows.
    let from = 0;
    for (let t = 0; t < paint.length; t++) {
      const at = offset + t * 3, face = at * 3;
      if (own[paint[t] & 127] === GLASS) {
        for (let i = at; i < at + 3; i++) {
          uvs[i * 2] = from + t;
          uvs[i * 2 + 1] = PANE;
        }
        continue;
      }
      if (paint[t] < 128 || Math.abs(normal[face + 1]) >= 0.1) continue;
      from = t;
      const nx = normal[face], nz = normal[face + 2];
      if (paint[t + 1] === paint[t] && Math.abs(nx - normal[face + 9]) < 0.001 && Math.abs(nz - normal[face + 11]) < 0.001) t++;
      const end = offset + (t + 1) * 3;
      let start = Infinity, stop = -Infinity;
      for (let i = at; i < end; i++) {
        const along = position[i * 3 + 2] * nx - position[i * 3] * nz;
        uvs[i * 2] = along;
        start = Math.min(start, along);
        stop = Math.max(stop, along);
      }
      const long = stop - start || 1, wide = Math.max(1, Math.round(long / 3.1)), first = ((order * 7 + from) % 120) * 64 + 64;
      for (let i = at; i < end; i++) {
        uvs[i * 2] = first + ((uvs[i * 2] - start) / long) * wide;
        uvs[i * 2 + 1] = Math.max(0, position[i * 3 + 1] / 3.4);
      }
    }
    offset += index.length;
  });
  return { position, normal, index: null, tags, uvs, colors };
}

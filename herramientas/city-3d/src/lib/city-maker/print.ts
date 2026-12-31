import { fillTriangles } from "./card-raster";
import { WIDTH } from "./ground";
import { elevationOf } from "./terrain";
import type { CityData } from "./tiles";

export type PrintMesh = { position: Float32Array; index?: Uint32Array | Uint16Array | null };
export type PrintInput = Pick<CityData, "size" | "terrain"> & {
  water: PrintMesh;
  buildings: PrintMesh[];
  lines?: CityData["lines"];
  credit: string;
};

export const PRINT_WIDTHS = [80, 120, 160] as const;
export const BASE_MM = 2.4;
const SAMPLES_PER_MM = 4;

/** Draw in small batches. The biggest monuments already take up several MB in the scene. */
function project(mesh: PrintMesh, span: number, grid: number, heights: Float32Array) {
  const { position, index } = mesh;
  const count = index?.length ?? position.length / 3;
  const batch = new Float32Array(1024 * 9);
  for (let from = 0; from < count; from += batch.length / 3) {
    const length = Math.min(count - from, batch.length / 3);
    for (let j = 0; j < length; j++) {
      const i = (index ? index[from + j] : from + j) * 3;
      batch[j * 3] = (position[i] / span + 0.5) * grid;
      batch[j * 3 + 1] = (position[i + 2] / span + 0.5) * grid;
      batch[j * 3 + 2] = position[i + 1];
    }
    fillTriangles(batch, grid, grid, heights, undefined, 0, length / 3);
  }
}

/** Engrave the paths that would otherwise disappear along with the map texture.
 * Stamp a mask first, so that a road crossing is never cut twice. */
function streets({ lines, size }: PrintInput, side: number) {
  const mask = new Uint8Array(side * side);
  const pixel = (v: number) => (v / size + 0.5) * (side - 1);
  for (const { kind, level, pts } of lines ?? []) {
    if (level !== 0 || !WIDTH[kind] || kind === "pier") continue;
    const r = Math.max(1.5, WIDTH[kind] * (side - 1) / size / 2);
    for (let i = 1; i < pts.length; i++) {
      const x = pixel(pts[i - 1][0]), y = pixel(pts[i - 1][1]);
      const dx = pixel(pts[i][0]) - x, dy = pixel(pts[i][1]) - y;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
      for (let k = 0; k <= steps; k++) {
        const cx = x + dx * k / steps, cy = y + dy * k / steps;
        for (let row = Math.max(0, Math.ceil(cy - r)); row <= Math.min(side - 1, cy + r); row++) {
          const reach = Math.sqrt(Math.max(0, r * r - (row - cy) ** 2));
          const from = Math.max(0, Math.ceil(cx - reach)), to = Math.min(side - 1, Math.floor(cx + reach));
          if (from <= to) mask.fill(1, row * side + from, row * side + to + 1);
        }
      }
    }
  }
  return mask;
}

/** A single upper surface. Water replaces land, then rooftops and decks win over both.
 * Filling beneath them deliberately closes open facades, underpasses and floating pieces. */
function relief(input: PrintInput, width: number, side: number) {
  const { size, water, buildings } = input;
  const ground = elevationOf(input), roads = streets(input, side);
  const scale = width / size;
  const surface = new Float32Array(side * side).fill(-Infinity);
  project(water, size, side, surface);
  let low = Infinity;
  for (let row = 0; row < side; row++) {
    for (let col = 0; col < side; col++) {
      const i = row * side + col;
      const land = ground((col / (side - 1) - 0.5) * size, (row / (side - 1) - 0.5) * size);
      surface[i] = surface[i] === -Infinity ? land - roads[i] * 0.4 / scale : Math.min(surface[i], land - 0.8 / scale);
      low = Math.min(low, surface[i]);
    }
  }

  // Four samples per vertex catch small spires and narrow bridges between grid points.
  const roofs = new Float32Array(surface.length * 4).fill(-Infinity);
  for (const mesh of buildings) project(mesh, size, side * 2, roofs);
  for (let i = 0; i < surface.length; i++) {
    const at = (Math.floor(i / side) * side * 2 + i % side) * 2;
    const h = Math.max(surface[i], roofs[at], roofs[at + 1], roofs[at + side * 2], roofs[at + side * 2 + 1]);
    surface[i] = BASE_MM + (h - low) * scale;
    if (!Number.isFinite(surface[i])) throw new Error("Missing print elevation");
  }
  // The finest spires may fall between samples. Preserve the summit of each mesh
  // with a 1 mm wide tip if its last half millimetre would otherwise disappear.
  for (const { position, index } of buildings) {
    let peak = -Infinity, col = 0, row = 0;
    const count = index?.length ?? position.length / 3;
    for (let j = 0; j < count; j++) {
      const i = (index ? index[j] : j) * 3;
      if (position[i + 1] <= peak || Math.abs(position[i]) > size / 2 || Math.abs(position[i + 2]) > size / 2) continue;
      peak = position[i + 1];
      col = Math.round((position[i] / size + 0.5) * (side - 1));
      row = Math.round((position[i + 2] / size + 0.5) * (side - 1));
    }
    const tip = BASE_MM + (peak - low) * scale;
    // A flat roof can start exactly on a grid boundary. Do not extend its corner.
    let nearby = -Infinity;
    for (let y = Math.max(0, row - 1); y <= Math.min(side - 1, row + 1); y++) {
      for (let x = Math.max(0, col - 1); x <= Math.min(side - 1, col + 1); x++) {
        nearby = Math.max(nearby, surface[y * side + x]);
      }
    }
    if (tip <= nearby + 0.5) continue;
    for (let y = Math.max(0, row - 2); y <= Math.min(side - 1, row + 2); y++) {
      for (let x = Math.max(0, col - 2); x <= Math.min(side - 1, col + 2); x++) {
        surface[y * side + x] = Math.max(surface[y * side + x], tip);
      }
    }
  }
  return surface;
}

/** Binary STL, millimetres, north along +Y and up along +Z. One shared grid for top
 * and rim prevents cracks. Each bottom edge meets exactly one triangle of the floor. */
export function printSTL(input: PrintInput, width: number): ArrayBuffer {
  if (!PRINT_WIDTHS.some((w) => w === width) || !Number.isFinite(input.size) || input.size <= 0) throw new RangeError("Invalid print size");
  const n = width * SAMPLES_PER_MM, side = n + 1;
  const heights = relief(input, width, side);
  const count = 2 * n * n + 12 * n;
  const data = new ArrayBuffer(84 + count * 50);
  const view = new DataView(data);
  const credit = input.credit.replace("Mapzen Terrain Tiles", "Mapzen");
  new TextEncoder().encodeInto(credit, new Uint8Array(data, 0, 80));
  view.setUint32(80, count, true);
  let offset = 84;
  const vector = (x: number, y: number, z: number) => {
    view.setFloat32(offset, x, true);
    view.setFloat32(offset + 4, y, true);
    view.setFloat32(offset + 8, z, true);
    offset += 12;
  };
  // Indices on the floor are offset by the number of grid points.
  const x = (i: number) => i % side / SAMPLES_PER_MM;
  const y = (i: number) => width - Math.floor(i % heights.length / side) / SAMPLES_PER_MM;
  const triangle = (a: number, b: number, c: number) => {
    const ax = x(a), ay = y(a), az = heights[a] ?? 0;
    const bx = x(b), by = y(b), bz = heights[b] ?? 0;
    const cx = x(c), cy = y(c), cz = heights[c] ?? 0;
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const length = Math.hypot(nx, ny, nz);
    vector(nx / length, ny / length, nz / length);
    vector(ax, ay, az);
    vector(bx, by, bz);
    vector(cx, cy, cz);
    offset += 2;
  };
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const a = row * side + col, b = a + 1, c = a + side, d = c + 1;
      // Use the gentler diagonal to keep opposite roof corners from forming spikes.
      if (Math.abs(heights[a] - heights[d]) < Math.abs(heights[b] - heights[c])) {
        triangle(a, c, d);
        triangle(a, d, b);
      } else {
        triangle(a, c, b);
        triangle(b, c, d);
      }
    }
  }
  const floor = heights.length, centre = floor + (floor - 1) / 2;
  const rim = (a: number, b: number) => {
    triangle(b, a, floor + a);
    triangle(b, floor + a, floor + b);
    triangle(floor + b, floor + a, centre);
  };
  for (let i = 0; i < n; i++) {
    rim(i + 1, i);
    rim(i * side, (i + 1) * side);
    rim(n * side + i, n * side + i + 1);
    rim((i + 1) * side + n, i * side + n);
  }
  return data;
}

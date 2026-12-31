import { fillTriangles } from "./card-raster";
import { printSTL, type PrintInput } from "./print";

export const PREVIEW_WIDTH = 900, PREVIEW_HEIGHT = 540;

/** Read the actual exported faces, including the walls and any filled spaces under roofs. */
export function preparePrint(input: PrintInput, width: number) {
  const file = printSTL(input, width), stl = new DataView(file);
  const W = PREVIEW_WIDTH, H = PREVIEW_HEIGHT, count = stl.getUint32(80, true);
  const read = (offset: number) => stl.getFloat32(offset, true);
  const vertical = (x: number, y: number, z: number) => (0.6 * x - 0.8 * y) * 0.6 - 0.8 * z;
  let height = 0, top = Infinity, bottom = -Infinity;
  for (let t = 0; t < count; t++) {
    for (let i = 0; i < 3; i++) {
      const o = 96 + t * 50 + i * 12, z = read(o + 8);
      const v = vertical(read(o), read(o + 4), z);
      height = Math.max(height, z);
      top = Math.min(top, v);
      bottom = Math.max(bottom, v);
    }
  }
  const scale = Math.min(W * 0.94 / (1.4 * width), H * 0.92 / (bottom - top));
  const depth = new Float32Array(W * H).fill(-Infinity);
  const shade = new Float32Array(W * H);
  const batch = new Float32Array(1024 * 9);
  for (let first = 0; first < count; first += 1024) {
    const length = Math.min(count - first, 1024);
    for (let j = 0; j < length; j++) {
      for (let i = 0; i < 3; i++) {
        const o = 96 + (first + j) * 50 + i * 12;
        const x = read(o), y = read(o + 4), z = read(o + 8);
        const point = j * 9 + i * 3;
        batch[point] = W / 2 + (0.8 * x + 0.6 * y - 0.7 * width) * scale;
        batch[point + 1] = H / 2 + (vertical(x, y, z) - (top + bottom) / 2) * scale;
        batch[point + 2] = ((0.6 * x - 0.8 * y) * 0.8 + z * 0.6) * scale;
      }
    }
    fillTriangles(batch, W, H, depth, undefined, 0, length, (t, col, row) => {
      const o = 84 + (first + t) * 50;
      shade[row * W + col] = Math.max(0, -0.5 * read(o) - 0.34 * read(o + 4) + 0.8 * read(o + 8));
      return true;
    });
  }

  // Nearby ridges shade the side streets. Leave the space outside the part transparent.
  const pixels = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < depth.length; i++) {
    if (depth[i] === -Infinity) continue;
    let light = shade[i];
    for (const step of [2, 6, 14]) {
      if (depth[i - step] > depth[i] + step) light -= 0.09;
      if (depth[i - W * step] > depth[i] + step) light -= 0.08;
    }
    pixels[i * 4] = 118 + light * 157;
    pixels[i * 4 + 1] = 135 + light * 135;
    pixels[i * 4 + 2] = 153 + light * 106;
    pixels[i * 4 + 3] = 255;
  }
  return { file, pixels, width, height };
}
export type PrintResult = ReturnType<typeof preparePrint>;

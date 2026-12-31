import { fillTriangles } from "./card-raster";
import type { Solid } from "./landmarks";
import type { CityData, Pt } from "./tiles";

/** Intersect the actual PlaneGeometry triangles. Bilinear interpolation a second time
 * here would put trees above or below the diagonal of a steep cell. */
export function elevationOf({ size, terrain }: Pick<CityData, "size" | "terrain">) {
  if (!terrain) return () => 0;
  const { segments: n, heights: h } = terrain, stride = n + 1;
  const grid = (v: number) => Math.min(n, Math.max(0, (v / size + 0.5) * n));
  return (x: number, z: number) => {
    const u = grid(x), v = grid(z), col = Math.min(n - 1, Math.floor(u)), row = Math.min(n - 1, Math.floor(v));
    const a = u - col, b = v - row, i = row * stride + col;
    return a + b <= 1
      ? h[i] * (1 - a - b) + h[i + 1] * a + h[i + stride] * b
      : h[i + stride + 1] * (a + b - 1) + h[i + 1] * (1 - b) + h[i + stride] * (1 - a);
  };
}

/** Split a straight edge wherever it crosses a grid line or a triangle diagonal. */
export function profile(a: Pt, b: Pt, size: number, segments: number) {
  const times = [0];
  const cuts = (from: number, to: number) => {
    for (let i = Math.floor(Math.min(from, to)) + 1; i < Math.max(from, to); i++) times.push((i - from) / (to - from));
  };
  const grid = (v: number) => (v / size + 0.5) * segments;
  cuts(grid(a[0]), grid(b[0]));
  cuts(grid(a[1]), grid(b[1]));
  cuts(grid(a[0]) + grid(a[1]), grid(b[0]) + grid(b[1]));
  return times.sort((u, v) => u - v).map((t): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
}

/** Height of the bank above a level water surface. */
export const BANK = Math.fround(0.65);

/** Three hand-built mountain scenes include their own illustrated hills and brown
 * cut faces. Keep the terraces, walls and buildings at their height above that
 * surface, replacing the baked landscape with the continuous DEM. */
function removeHill(solid: Solid) {
  const { colors, points, index, paint, mask } = solid;
  const soil = colors.indexOf("#7a5b40"), earth = colors.indexOf("#8d6b4b");
  if (!solid.trees?.length || soil < 0 || earth < 0 || mask[0]?.length !== 4) return;
  const first = paint.indexOf(soil), end = Math.max(paint.lastIndexOf(soil), paint.lastIndexOf(earth)) + 1;
  if (first < 1 || end <= first) return;

  const [west, north] = mask[0][0], width = Math.round(mask[0][1][0] - west);
  if (width <= 0 || width !== Math.round(mask[0][2][1] - north)) return;
  const surface = new Float32Array(width * width);
  const triangles = new Float32Array(first * 9);
  for (let i = 0; i < first * 3; i++) {
    const k = index[i] * 3;
    triangles[i * 3] = points[k] - west;
    triangles[i * 3 + 1] = points[k + 2] - north;
    triangles[i * 3 + 2] = points[k + 1];
  }
  fillTriangles(triangles, width, width, surface);
  solid.index = index.slice(end * 3);
  solid.paint = paint.slice(end);
  const pixel = (v: number) => Math.max(0, Math.min(width - 1, Math.floor(v)));
  for (let i = 0; i < points.length; i += 3) {
    points[i + 1] -= surface[pixel(points[i + 2] - north) * width + pixel(points[i] - west)];
  }
  // Terraces and ruins are separate pieces. Extend the lower end of each
  // near-ground vertical edge, leaving lintels and roof triangles alone.
  const feet = new Set<number>();
  for (let i = 0; i < solid.index.length; i++) {
    const a = solid.index[i] * 3, b = solid.index[i % 3 === 2 ? i - 2 : i + 1] * 3;
    if (points[a] !== points[b] || points[a + 2] !== points[b + 2]) continue;
    const foot = points[a + 1] < points[b + 1] ? a + 1 : b + 1;
    if (points[foot] < 4) feet.add(foot);
  }
  for (const i of feet) points[i] = Math.min(points[i], -0.5);
  for (const tree of solid.trees) tree.y = 0;
  return true;
}

export function seatLandmarks(city: CityData) {
  const getElevation = elevationOf(city);
  for (const solid of city.landmarks) {
    const { points } = solid;
    if (removeHill(solid) || solid.long) {
      for (let i = 0; i < points.length; i += 3) points[i + 1] += getElevation(points[i], points[i + 2]);
      continue;
    }
    // Keep a rigid monument upright. Only stretch its ground contacts into the slope.
    let low = Infinity, high = 0;
    for (let i = 0; i < points.length; i += 3) {
      if (points[i + 1] > 0.1) continue;
      const y = getElevation(points[i], points[i + 2]);
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
    if (!isFinite(low)) high = low = getElevation(...(solid.at ?? [0, 0]));
    for (let i = 1; i < points.length; i += 3) points[i] += points[i] <= 0.1 ? low - 0.3 : high;
    for (const tree of solid.trees ?? []) tree.y += high - getElevation(tree.x, tree.z);
  }
}

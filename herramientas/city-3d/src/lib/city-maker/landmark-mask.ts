import type { Pt } from "./tiles";

/** A concave outline's centroid may be outside it. Check a few edge
 * midpoints just inside the wall as well, so the tile's plain extrusion
 * does not poke through the detailed one. A shared party wall isn't enough. */
export function overlapsLandmark(pts: Pt[], centre: Pt, taken: (x: number, z: number) => boolean) {
  if (taken(...centre)) return true;
  if (pts.length <= 4) return false;
  const count = Math.min(7, pts.length);
  let hits = 0;
  for (let i = 0; i < count; i++) {
    if (hits + count - i <= count / 2) return false;
    const k = Math.floor(i * pts.length / count), a = pts[k], b = pts[(k + 1) % pts.length];
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    const scale = Math.min(0.08, 0.6 / (Math.hypot(centre[0] - x, centre[1] - z) || 1));
    if (taken(x + (centre[0] - x) * scale, z + (centre[1] - z) * scale)) hits++;
  }
  return hits > count / 2;
}

type Visible = (triangle: number, column: number, row: number, depth: number) => boolean;
export type Breathe = () => Promise<void> | undefined;

/** Lets the server answer other requests: awaited often, it gives way every 8 ms. */
export function breather(): Breathe {
  let last = performance.now();
  return () => {
    if (performance.now() - last < 8) return;
    return new Promise((resolve) =>
      setImmediate(() => {
        last = performance.now();
        resolve();
      }),
    );
  };
}

/**
 * Z-buffer. `points` has three corners per triangle, as x and y in pixels and a nearness that is
 * linear on screen: the largest one wins. `owner`, if given, keeps the number of the winner.
 */
export async function rasterise(
  points: Float32Array, width: number, height: number, near: Float32Array, owner: Int32Array | undefined, breathe: Breathe, visible?: Visible,
) {
  for (let t = 0; t < points.length / 9; t += 1024) {
    await breathe();
    fillTriangles(points, width, height, near, owner, t, Math.min(t + 1024, points.length / 9), visible);
  }
}

/** The same without pauses, for some of the triangles. */
export function fillTriangles(
  points: Float32Array, width: number, height: number, near: Float32Array, owner?: Int32Array, first = 0, end = points.length / 9, visible?: Visible,
) {
  for (let t = first; t < end; t++) {
    const o = t * 9;
    const ax = points[o], ay = points[o + 1], az = points[o + 2];
    const bx = points[o + 3], by = points[o + 4], bz = points[o + 5];
    const cx = points[o + 6], cy = points[o + 7], cz = points[o + 8];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-6) continue;

    const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
    const right = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
    const top = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
    const bottom = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
    if (left > right || top > bottom) continue;

    // How the nearness changes per pixel to the right and down.
    const stepX = ((bz - az) * (cy - ay) - (cz - az) * (by - ay)) / area;
    const stepY = ((cz - az) * (bx - ax) - (bz - az) * (cx - ax)) / area;
    for (let row = top; row <= bottom; row++) {
      const y = row + 0.5;
      // The stretch of this row inside the triangle, from the two sides that cross it.
      let from = Infinity, to = -Infinity;
      if (ay <= y !== by <= y) {
        const x = ax + ((y - ay) / (by - ay)) * (bx - ax);
        from = x;
        to = x;
      }
      if (by <= y !== cy <= y) {
        const x = bx + ((y - by) / (cy - by)) * (cx - bx);
        from = Math.min(from, x);
        to = Math.max(to, x);
      }
      if (cy <= y !== ay <= y) {
        const x = cx + ((y - cy) / (ay - cy)) * (ax - cx);
        from = Math.min(from, x);
        to = Math.max(to, x);
      }
      const start = Math.max(left, Math.ceil(from - 0.5)), last = Math.min(right, Math.ceil(to - 0.5) - 1);
      let z = az + (start + 0.5 - ax) * stepX + (y - ay) * stepY;
      const stop = row * width + last;
      for (let i = row * width + start; i <= stop; i++, z += stepX) {
        if (z <= near[i] || (visible && !visible(t, i - row * width, row, z))) continue;
        near[i] = z;
        if (owner) owner[i] = t;
      }
    }
  }
}

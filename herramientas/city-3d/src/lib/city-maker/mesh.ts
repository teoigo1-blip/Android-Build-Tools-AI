import { Earcut } from "three/src/extras/Earcut.js";
import type { Pt } from "./tiles";

/**
 * Collects quads and triangles into one mesh. `tags` says which part of the palette paints a vertex;
 * `uvs` counts windows along a wall and storeys up it (see facade.ts), and is 0 where there are none.
 */
export function mesher() {
  const position: number[] = [], normal: number[] = [], index: number[] = [], tags: number[] = [], uvs: number[] = [];
  let elevation = 0;
  const push = (x: number, y: number, z: number, n: number[], tag: number, u = 0, v = 0) => {
    position.push(x, y + elevation, z);
    normal.push(n[0], n[1], n[2]);
    tags.push(tag);
    uvs.push(u, v);
    return position.length / 3 - 1;
  };
  return {
    drape(getElevation: (x: number, z: number) => number) {
      for (let i = 0; i < position.length; i += 3) position[i + 1] += getElevation(position[i], position[i + 2]);
    },
    setElevation(y: number) { elevation = y; },
    /**
     * Vertical face over the side a-b of a ring. Faces out of the shape, or into it when `inward`.
     * `windows` is the uv rectangle: from [0], [1] at the foot of a to [2], [3] at the top of b.
     */
    wall(a: number[], b: number[], y0: number, y1: number, tag: number, inward = false, windows = [0, 0, 0, 0], endLow = y0, endHigh = y1) {
      if (inward) [a, b] = [b, a];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 0.0001) return;
      const n = [dz / l, 0, -dx / l];
      const [u0, v0, u1, v1] = windows;
      const i = push(a[0], y0, a[1], n, tag, u0, v0);
      push(a[0], y1, a[1], n, tag, u0, v1);
      push(b[0], endHigh, b[1], n, tag, u1, v1);
      push(b[0], endLow, b[1], n, tag, u1, v0);
      index.push(i, i + 1, i + 2, i, i + 2, i + 3);
    },
    /** Flat face of three or four corners, [x, y, z], turned away from the point `inside`. */
    face(corners: number[][], inside: number[], tag: number) {
      const [p, q, r] = corners;
      const ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = r[0] - p[0], by = r[1] - p[1], bz = r[2] - p[2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z);
      if (l < 0.01) return;
      const out = x * (p[0] - inside[0]) + y * (p[1] - inside[1]) + z * (p[2] - inside[2]) > 0, unit = (out ? 1 : -1) / l;
      const n = [x * unit, y * unit, z * unit];
      const first = position.length / 3;
      for (const c of out ? corners : [...corners].reverse()) push(c[0], c[1], c[2], n, tag);
      for (let i = 2; i < corners.length; i++) index.push(first, first + i - 1, first + i);
    },
    roof(rings: Pt[][], y: number, tag: number) {
      const flat: number[] = [], holes: number[] = [];
      const first = tags.length;
      for (const pts of rings) {
        if (flat.length) holes.push(flat.length / 2);
        for (const [x, z] of pts) {
          flat.push(x, z);
          push(x, y, z, [0, 1, 0], tag);
        }
      }
      const faces = Earcut.triangulate(flat, holes);
      for (let i = 0; i < faces.length; i += 3) {
        // Earcut winds towards +z in the map, so reverse it for a roof facing +y.
        index.push(first + faces[i], first + faces[i + 2], first + faces[i + 1]);
      }
    },
    data: () => ({
      position: new Float32Array(position), normal: new Float32Array(normal), uvs: new Float32Array(uvs),
      index: tags.length < 65535 ? new Uint16Array(index) : new Uint32Array(index),
      // Roof tags contain a seed whose low bits matter to the colour.
      tags: new Float64Array(tags),
    }),
  };
}
export type MeshData = ReturnType<ReturnType<typeof mesher>["data"]> | ReturnType<typeof import("./landmarks").landmarkMesh>;

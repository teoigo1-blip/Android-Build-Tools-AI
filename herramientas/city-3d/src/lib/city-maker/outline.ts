import type { MeshData } from "./mesh";

export const INK = 0.8;

/** The lines that a draughtsman would draw over the buildings, as pairs of points, and over the plinth. */
export function outlines({ position: p, normal: n, index, tags }: MeshData, rim: ArrayLike<number>, plinth: { side: number; top: number; bottom: number }) {
  const out: number[] = [];
  const line = (a: number, b: number) => out.push(p[a * 3], p[a * 3 + 1], p[a * 3 + 2], p[b * 3], p[b * 3 + 1], p[b * 3 + 2]);
  for (let i = 0, last = -1; index && i < index.length; ) {
    const a = index[i], corners = index[i + 3] === a && index[i + 4] === index[i + 2] ? 4 : 3;
    i += (corners - 2) * 3;
    if (tags[a] < 6 && p[a * 3] === p[a * 3 + 3] && p[a * 3 + 2] === p[a * 3 + 5]) {
      // A wall: foot and top of one end, then top and foot of the other. The corner is drawn only if it turns.
      const follows = last >= 0 && p[last * 3 + 6] === p[a * 3] && p[last * 3 + 8] === p[a * 3 + 2];
      if (!follows || n[last * 3] * n[a * 3] + n[last * 3 + 2] * n[a * 3 + 2] < 0.9) line(a, a + 1);
      line(a + 1, a + 2);
      last = a;
    } else if (n[a * 3 + 1] < 0.999) {
      // The slopes and gables of a pitched roof. What is flat ends where its walls or slopes do.
      for (let k = 0; k < corners; k++) line(a + k, a + ((k + 1) % corners));
    }
  }
  for (let i = 0; i < rim.length; i += 12) {
    out.push(rim[i + 3], rim[i + 4], rim[i + 5], rim[i + 6], rim[i + 7], rim[i + 8]);
  }
  for (const [side, y] of [[plinth.side, plinth.top], [plinth.side, plinth.bottom]]) {
    const h = side / 2;
    for (const [x, z] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) out.push(x * h, y, z * h, z * h, y, -x * h);
  }
  for (const [x, z] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const h = plinth.side / 2;
    out.push(x * h, plinth.top, z * h, x * h, plinth.bottom, z * h);
  }
  return Float32Array.from(out);
}

/** Writes the files that src/lib/city-maker/landmarks.ts reads. */
import { gzipSync } from "node:zlib";
import { GLASS, UNIT, type Piece } from "../../src/lib/city-maker/landmarks";
import type { Model, P2 } from "./model";
import { WINDOWS } from "./osm";

export type Part = { mask: P2[][]; model: Model; long?: boolean; face?: number };

/** Triangles of a model as whole numbers, without repeated points nor faces with no area. */
function weld({ model, mask, long, face }: Part, colors: string[]) {
  const seen = new Map<string, number>(), points: number[] = [], index: number[] = [], paint: number[] = [];
  for (const { at, color } of model.triangles) {
    // Sines differ in their last digit between machines. The nudge keeps that from deciding how a half is rounded.
    const three = at.map((p) => p.map((v) => Math.round(v / UNIT + 1e-6)));
    const keys = three.map((p) => p.join());
    if (keys[0] === keys[1] || keys[1] === keys[2] || keys[2] === keys[0]) continue;
    const [p, q, r] = three, u = q.map((v, i) => v - p[i]), w = r.map((v, i) => v - p[i]);
    if (Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) < 0.5) continue;
    keys.forEach((key, i) => {
      if (!seen.has(key)) {
        if (three[i].some((v) => !(Math.abs(v) < 32767))) throw new Error(`Point out of range: ${at[i]}`);
        seen.set(key, points.length / 3);
        points.push(...three[i]);
      }
      index.push(seen.get(key)!);
    });
    const plain = color.replace(WINDOWS, "");
    if (!colors.includes(plain)) colors.push(plain);
    paint.push(colors.indexOf(plain) + (color.endsWith(WINDOWS) ? 128 : 0));
  }
  if (points.length / 3 > 65535) throw new Error("Too many points in a piece");
  const head: Piece = { mask: mask.map((r) => r.map(([x, z]): P2 => [+(x + 1e-6).toFixed(1), +(z + 1e-6).toFixed(1)])), points: points.length / 3, triangles: paint.length, ...(long && { long }), ...(face !== undefined && { face }), ...(model.trees.length && { trees: model.trees.flatMap(([x, y, z, r]) => [Math.round(x), +y.toFixed(1), Math.round(z), Math.round(r * 10)]) }) };
  return { head, body: Buffer.concat([Buffer.from(Int16Array.from(points).buffer), Buffer.from(Uint16Array.from(index).buffer), Buffer.from(paint)]) };
}

export function pack(parts: Part[]) {
  const colors = [GLASS];
  const pieces = parts.map((p) => weld(p, colors)).filter((p) => p.head.triangles);
  if (colors.length > 128) throw new Error(`${colors.length} colours, and there is room for 128`);
  const header = Buffer.from(JSON.stringify({ colors, pieces: pieces.map((p) => p.head) }));
  const length = Buffer.from(Uint32Array.of(header.length).buffer);
  const triangles = pieces.reduce((n, p) => n + p.head.triangles, 0);
  return { data: gzipSync(Buffer.concat([length, header, ...pieces.map((p) => p.body)]), { level: 9 }), triangles, pieces: pieces.length };
}

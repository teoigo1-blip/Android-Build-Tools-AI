/**
 * Pasa un monumento modelado con city-3d (herramientas/city-3d/tools/landmarks/models) al .glb con color por vértice del juego.
 * Uso: bun exportar.ts <id> <salida.glb>      (antes, `bun install` en herramientas/city-3d)
 * Alfa: 0 lámpara, 0.5 zona alumbrada por los focos, 0.75 fachada bañada con luz, 1 piedra de monumento.
 */
import { writeFileSync } from "node:fs";
import { Model } from "../../../../herramientas/city-3d/tools/landmarks/model";
const [id, out] = process.argv.slice(2);
const mod = await import(`../../../../herramientas/city-3d/tools/landmarks/models/${id}.ts`);
const m = new Model(); mod.default.build(m);
const lit = new Set<string>(Object.values(mod.LIT ?? {})), wash = new Set<string>(Object.values(mod.WASH ?? {}));
const lin = (h: string) => [1, 3, 5].map((k) => { const v = parseInt(h.slice(k, k + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const P: number[] = [], N: number[] = [], C: number[] = [], I: number[] = [], seen = new Map<string, number>();
for (const { at: [a, b, c], color } of m.triangles) {
  const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
  if (l < 1e-6) continue;
  const col = [...lin(color), color === mod.LAMP ? 0 : color === "#3f7fe0" ? 0.01 : lit.has(color) ? 0.5 : wash.has(color) ? 0.75 : 1], no = n.map((v) => v / l);
  for (const p of [a, b, c]) {
    const k = [...p, ...no].map((v) => v.toFixed(2)).join() + color;
    if (!seen.has(k)) { seen.set(k, P.length / 3); P.push(...p); N.push(...no); C.push(...col); }
    I.push(seen.get(k)!);
  }
}
const parts = [Buffer.from(Float32Array.from(P).buffer), Buffer.from(Float32Array.from(N).buffer), Buffer.from(Float32Array.from(C).buffer), Buffer.from(Uint32Array.from(I).buffer)];
let o = 0; const views = parts.map((d, i) => { const v = { buffer: 0, byteOffset: o, byteLength: d.length, target: i === 3 ? 34963 : 34962 }; o += d.length; return v; });
const ax = [0, 1, 2].map((k) => P.filter((_, i) => i % 3 === k)), n = P.length / 3;
const acc = [{ bufferView: 0, componentType: 5126, count: n, type: "VEC3", min: ax.map((v) => v.reduce((a, b) => Math.min(a, b))), max: ax.map((v) => v.reduce((a, b) => Math.max(a, b))) }, { bufferView: 1, componentType: 5126, count: n, type: "VEC3" },
  { bufferView: 2, componentType: 5126, count: n, type: "VEC4" }, { bufferView: 3, componentType: 5125, count: I.length, type: "SCALAR" }];
let j = Buffer.from(JSON.stringify({ asset: { version: "2.0", generator: "city-3d + exportar.ts" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: "Malla", mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 }, indices: 3 }] }], accessors: acc, bufferViews: views, buffers: [{ byteLength: o }] }));
j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
const u32 = (...v: number[]) => Buffer.from(Uint32Array.from(v).buffer);
writeFileSync(out, Buffer.concat([Buffer.from("glTF"), u32(2, 28 + j.length + o, j.length), Buffer.from("JSON"), j, u32(o), Buffer.from("BIN\0"), ...parts]));
console.log(out, I.length / 3, "triángulos");

/** Draws a monument made by hand from four sides, to look at it while working. */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import sharp from "sharp";
import { Color, Vector3 } from "three";
import { rasterise } from "../../src/lib/city-maker/card-raster";
import { pack } from "./file";
import { build, loadModel } from "./places";

const SIDE = 1400, light = new Vector3(-0.65, 0.75, 0.55).normalize();
/** Where the camera is: bearing from the centre, clockwise from the north, and height, in degrees. */
const views = [["from the south-east, as the page", 147, 32], ["from the south", 180, 6], ["from the west", 270, 14], ["from above", 180, 80]] as const;

export async function preview(id: string, out: string, zoom = 1) {
  const parts = build(id, await loadModel(id)), faces = parts.flatMap((p) => p.model.triangles);
  const { data, triangles } = pack(parts);

  const all = faces.flatMap((t) => t.at);
  const min = [0, 1, 2].map((i) => all.reduce((a, p) => Math.min(a, p[i]), Infinity)), max = [0, 1, 2].map((i) => all.reduce((a, p) => Math.max(a, p[i]), -Infinity));
  const middle = new Vector3(...min.map((v, i) => (v + max[i]) / 2)), reach = Math.hypot(...max.map((v, i) => v - min[i])) / 2;
  console.log(`${triangles} triangles, ${(data.length / 1024).toFixed(1)} kB; x ${min[0].toFixed(1)}..${max[0].toFixed(1)}, y ${min[1].toFixed(1)}..${max[1].toFixed(1)}, z ${min[2].toFixed(1)}..${max[2].toFixed(1)}`);

  const sheets = await Promise.all(views.map(async ([label, bearing, high]) => {
    const a = (bearing * Math.PI) / 180, b = (high * Math.PI) / 180;
    const back = new Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b));
    const right = new Vector3(0, 1, 0).cross(back).normalize(), up = back.clone().cross(right), scale = ((SIDE / 2) * 0.96 * zoom) / reach;
    const points = new Float32Array(faces.length * 9), shade: number[][] = [], v = new Vector3();
    faces.forEach(({ at, color }, t) => {
      at.forEach((p, k) => {
        v.set(...p).sub(middle);
        points.set([SIDE / 2 + v.dot(right) * scale, SIDE / 2 - v.dot(up) * scale, v.dot(back) + reach * 4], t * 9 + k * 3);
      });
      const [p, q, r] = at.map((c) => new Vector3(...c)), n = q.sub(p).cross(r.sub(p)).normalize();
      // Faces seen from behind come out in magenta: they are turned the wrong way round.
      if (n.dot(back) < -0.001) return shade.push([255, 0, 255]);
      const c = new Color(color === "glass" ? "#3f4c5c" : color.replace("+", "")).multiplyScalar(0.42 + 0.22 * n.y + 0.55 * Math.max(0, n.dot(light)));
      shade.push(c.toArray().map((x) => Math.min(255, 255 * Math.min(1, x) ** (1 / 2.2))));
    });
    const near = new Float32Array(SIDE * SIDE), owner = new Int32Array(SIDE * SIDE).fill(-1);
    await rasterise(points, SIDE, SIDE, near, owner, () => undefined);
    const picture = Buffer.alloc(SIDE * SIDE * 3);
    owner.forEach((t, i) => picture.set(t < 0 ? [205, 222, 232] : shade[t], i * 3));
    const half = await sharp(picture, { raw: { width: SIDE, height: SIDE, channels: 3 } }).resize(SIDE / 2, SIDE / 2).png().toBuffer();
    const text = Buffer.from(`<svg width="${SIDE / 2}" height="30"><text x="10" y="21" font-family="Helvetica" font-size="16">${label}</text></svg>`);
    return sharp(half).composite([{ input: text, left: 0, top: 0 }]).png().toBuffer();
  }));
  mkdirSync(dirname(out), { recursive: true });
  await sharp({ create: { width: SIDE, height: SIDE, channels: 3, background: "#fff" } })
    .composite(sheets.map((input, i) => ({ input, left: (i % 2) * (SIDE / 2), top: Math.floor(i / 2) * (SIDE / 2) }))).png().toFile(out);
}

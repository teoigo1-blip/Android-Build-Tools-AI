import { Color, IcosahedronGeometry } from "three";
import type { Look } from "./looks";

/** The trees that a place grows besides the round ones, if any. */
export type Climate = "cold" | "warm" | undefined;
/** `y`: the height of the ground on the hills of a monument. */
export type Tree = { x: number; y?: number; z: number; r: number; turn: number; kind: "round" | "fir" | "palm" };

/** A rough guess from the latitude: firs up north, palms on warm coasts. */
export function climateOf(lat: number, coast: boolean): Climate {
  if (Math.abs(lat) >= 55) return "cold";
  return Math.abs(lat) <= 32 && coast ? "warm" : undefined;
}

/** Which of them stands at a spot: a share of the trees, always the same ones. */
export function kindAt(climate: Climate, x: number, z: number): Tree["kind"] {
  const share = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
  if (climate === "cold" && share < 0.55) return "fir";
  return climate === "warm" && share < 0.6 ? "palm" : "round";
}

type V = [number, number, number];
/** Triangles in radii of the tree. The first `trunk` of them are wood. */
type Shape = { faces: V[][]; trunk: number };

const around = (n: number, r: number, y: number): V[] =>
  Array.from({ length: n }, (_, i) => [r * Math.cos((i / n) * Math.PI * 2), y, r * Math.sin((i / n) * Math.PI * 2)]);

/** The sides of a cone, or of a tapered post when the top has a radius. */
function cone(sides: number, low: number, high: number, y0: number, y1: number): V[][] {
  const a = around(sides, low, y0), b = around(sides, high, y1);
  return a.flatMap((p, i) => {
    const j = (i + 1) % sides;
    return high ? [[p, b[i], b[j]], [p, b[j], a[j]]] : [[p, [0, y1, 0] as V, a[j]]];
  });
}

function round(): Shape {
  const p = new IcosahedronGeometry(1, 0).attributes.position;
  const corner = (i: number): V => [p.getX(i), 1.05 + p.getY(i) * 1.26, p.getZ(i)];
  return { faces: Array.from({ length: p.count / 3 }, (_, i) => [corner(i * 3), corner(i * 3 + 1), corner(i * 3 + 2)]), trunk: 0 };
}

function fir(): Shape {
  const trunk = cone(4, 0.12, 0.1, -0.1, 0.55);
  return { faces: [...trunk, ...cone(7, 0.95, 0, 0.35, 2.1), ...cone(7, 0.68, 0, 1.35, 2.9)], trunk: trunk.length };
}

function palm(): Shape {
  const trunk = cone(5, 0.17, 0.11, 0, 2.5);
  const fronds = Array.from({ length: 7 }, (_, i) => {
    const at = (angle: number, far: number, y: number): V => [Math.cos(angle) * far, y, Math.sin(angle) * far];
    const a = (i / 7) * Math.PI * 2, top: V = [0, 2.5, 0], left = at(a - 0.3, 0.75, 2.75), right = at(a + 0.3, 0.75, 2.75);
    const tip = at(a, 1.5, 2.1);
    const leaf = [[top, right, left], [left, right, tip]];
    // Seen from both sides.
    return [...leaf, ...leaf.map(([p, q, r]) => [p, r, q])];
  });
  return { faces: [...trunk, ...fronds.flat()], trunk: trunk.length };
}

let shapes: Record<Tree["kind"], Shape> | undefined;

/** All the trees in one mesh, without shared corners. `tone` is how light each corner is, and -1 on wood. */
export function treeMesh(trees: Tree[]) {
  shapes ??= { round: round(), fir: fir(), palm: palm() };
  const count = trees.reduce((sum, t) => sum + shapes![t.kind].faces.length * 3, 0);
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), tone = new Float32Array(count);
  let at = 0;
  trees.forEach(({ x, y = 0, z, r, turn, kind }, n) => {
    const { faces, trunk } = shapes![kind];
    const cos = Math.cos(turn), sin = Math.sin(turn);
    const light = (0.85 + ((n * 0.618) % 1) * 0.35) * (kind === "fir" ? 0.78 : 1);
    faces.forEach((face, f) => {
      const [p, q, s] = face.map(([a, b, c]): V => [x + r * (a * cos + c * sin), y + r * b, z + r * (c * cos - a * sin)]);
      const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [s[0] - p[0], s[1] - p[1], s[2] - p[2]];
      const up = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const length = Math.hypot(up[0], up[1], up[2]) || 1;
      for (const corner of [p, q, s]) {
        position.set(corner, at * 3);
        normal.set([up[0] / length, up[1] / length, up[2] / length], at * 3);
        tone[at++] = f < trunk ? -1 : light;
      }
    });
  });
  return { position, normal, tone };
}

/** The colour (linear) of a corner of a tree under a look. */
export function treeTint(look: Look) {
  const leaf = new Color(look.tree), white = new Color(look.roof), wood = new Color(look.soil), c = new Color();
  return (tone: number, up: number) => {
    if (tone < 0) return c.copy(wood);
    c.copy(leaf).multiplyScalar(tone);
    // Snow stays on top of a crown.
    return look.snow && up > 0.5 ? c.lerp(white, 0.85) : c;
  };
}

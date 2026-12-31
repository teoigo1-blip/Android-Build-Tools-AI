import { offset } from "./offset";
import { joinStreets } from "./streets";
import type { CityData, Line, Pt } from "./tiles";

/** `x`, `z`, the way of the street as a unit vector, and its width. */
export type Crossing = [x: number, z: number, dx: number, dz: number, width: number];
/** Where streets meet: no lane line runs over it. */
export type Junction = [x: number, z: number, radius: number];
export type Markings = { crossings: Crossing[]; junctions: Junction[] };

/** They have no lanes, or marks of their own: see paintRunways in ground.ts. */
const UNMARKED = new Set(["raceway", "taxiway", "runway", "airstrip"]);

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Above this side, in metres, the stripes of a crossing are too fine to paint. */
const FINE = 1000;

/** The point some metres along a line, and the way the line runs there. */
function walk(pts: Pt[], far: number): [Pt, Pt] | undefined {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (far <= l && l > 0) {
      const d: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      return [[a[0] + d[0] * far, a[1] + d[1] * far], d];
    }
    far -= l;
  }
}

/** Points by squares, to ask what is near. */
function grid<T>(step: number) {
  const cells = new Map<string, T[]>();
  const at = (v: number) => Math.floor(v / step);
  return {
    add([x, z]: Pt, item: T) {
      const key = `${at(x)},${at(z)}`;
      (cells.get(key) ?? cells.set(key, []).get(key)!).push(item);
    },
    near: ([x, z]: Pt) =>
      [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => cells.get(`${at(x) + i},${at(z) + j}`) ?? [])),
  };
}

/** Zebra crossings at the mouths of the junctions of streets with houses around. */
export function markingsOf({ lines, blocks, size }: Pick<CityData, "lines" | "blocks" | "size">): Markings {
  const { nodes, edges } = joinStreets(lines, size);
  const arms: { edge: number; pts: Pt[] }[][] = nodes.map(() => []);
  const tarmac = grid<[Pt, number, number]>(16);
  edges.forEach((e, edge) => {
    arms[e.a].push({ edge, pts: e.pts });
    arms[e.b].push({ edge, pts: [...e.pts].reverse() });
    for (let far = 0, at; (at = walk(e.pts, far)); far += 4) tarmac.add(at[0], [at[0], edge, e.width]);
  });
  const homes = grid<Pt>(30);
  for (const { rings } of blocks) homes.add(rings[0].pts[0], rings[0].pts[0]);

  const junctions: Junction[] = [], crossings: Crossing[] = [];
  const taken = grid<Pt>(10);
  const apart = (p: Pt, q: Pt, by: number) => Math.hypot(p[0] - q[0], p[1] - q[1]) > by;
  arms.forEach((ways, node) => {
    if (ways.length < 3) return;
    const widths = ways.map((w) => edges[w.edge].width);
    junctions.push([...nodes[node], Math.max(...widths) * 0.48]);
    // Highways have no crossings.
    if (size > FINE || widths.some((w) => w >= 14) || !homes.near(nodes[node]).length) return;
    ways.forEach(({ edge, pts }, own) => {
      const { width, length, a, b } = edges[edge];
      const setback = Math.max(...widths.filter((_, i) => i !== own)) / 2 + 2.6;
      const both = arms[a].length > 2 && arms[b].length > 2;
      const at = length > (both ? setback * 2 + 5 : setback + 4) ? walk(pts, setback) : undefined;
      if (!at) return;
      const [p, [dx, dz]] = at;
      // Not on top of another street, nor of another crossing.
      if (tarmac.near(p).some(([q, other, wide]) => other !== edge && !apart(p, q, wide / 2 + 1))) return;
      if (taken.near(p).some((q) => !apart(p, q, 9))) return;
      taken.add(p, p);
      crossings.push([p[0], p[1], dx, dz, width]);
    });
  });
  return { crossings, junctions };
}

function path(ctx: Ctx, pts: Pt[], color: string, width: number, dash: number[] = []) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "butt";
  ctx.setLineDash(dash);
  ctx.beginPath();
  pts.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
  ctx.stroke();
}

/** Lane lines by the size of the street: a solid middle and dashed lanes on the large two-way ones. */
function lanes(ctx: Ctx, { pts, oneway }: Line, width: number, color: string) {
  const dashed = (by: number) => path(ctx, by ? offset(pts, by) : pts, color, 0.3, [3, 4.5]);
  if (width < 10 || (oneway && width < 14)) dashed(0);
  else if (oneway) for (const side of [-1, 1]) dashed((side * width) / 6);
  else {
    path(ctx, pts, color, 0.35);
    if (width >= 12) for (const side of [-1, 1]) dashed((side * width) / 4);
  }
}

export function paintMarkings(
  ctx: Ctx, { lines, marks }: CityData, widths: Record<string, number>, colors: { road: string; mark: string },
) {
  for (const line of lines) {
    if (widths[line.kind] >= 8.5 && !UNMARKED.has(line.kind)) lanes(ctx, line, widths[line.kind], colors.mark);
  }
  ctx.fillStyle = colors.road;
  for (const [x, z, r] of marks.junctions) {
    // By hand: the canvas of the share card has no arcs.
    ctx.beginPath();
    for (let i = 0; i < 12; i++) ctx.lineTo(x + r * Math.cos(i * 0.524), z + r * Math.sin(i * 0.524));
    ctx.fill();
  }
  for (const [x, z, dx, dz, width] of marks.crossings) {
    const half = width / 2 - 0.4;
    // A thick dashed line across the street is a zebra.
    path(ctx, [[x + dz * half, z - dx * half], [x - dz * half, z + dx * half]], colors.mark, 2.8, [0.55, 0.55]);
  }
}

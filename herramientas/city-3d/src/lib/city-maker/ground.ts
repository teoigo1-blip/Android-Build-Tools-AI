import { elevationOf } from "./terrain";
import { dice } from "./dice";
import { covered } from "./landmarks";
import type { Look } from "./looks";
import { paintMarkings } from "./markings";
import { paintPitches } from "./pitches";
import { kindAt, type Tree } from "./trees";
import type { CityData, Pt } from "./tiles";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Carriageway width in metres. */
export const WIDTH: Record<string, number> = {
  motorway: 15, trunk: 14, primary: 12, secondary: 10, tertiary: 8.5, minor: 6.5, service: 4, track: 3, path: 2.2,
  busway: 6, raceway: 9, pier: 4, taxiway: 18, runway: 45, airstrip: 20,
};
const STREETS = ["service", "minor", "busway", "raceway", "tertiary", "secondary", "primary", "trunk", "motorway"];
const LAMPLIT = new Set(["minor", "tertiary", "secondary", "primary", "trunk"]);
const RAILS = new Set(["rail", "transit"]);
/** Built-up land, from the widest areas to the ones drawn over them. */
const ZONES: [keyof Look["zones"], Set<string>][] = [
  ["homes", new Set(["residential"])],
  ["works", new Set(["industrial", "garages", "railway", "military", "quarry"])],
  ["trade", new Set(["commercial", "retail", "stadium", "bus_station"])],
  ["civic", new Set(["school", "university", "college", "kindergarten", "library", "hospital"])],
];
const GREEN = new Set(["grass", "wood", "cemetery", "zoo", "farmland", "wetland"]);

function painter(canvas: HTMLCanvasElement | OffscreenCanvas, size: number, read = false) {
  const ctx = canvas.getContext("2d", { willReadFrequently: read }) as Ctx;
  const scale = canvas.width / size;
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
  ctx.lineJoin = "round";
  return ctx;
}

function trace(ctx: Ctx, rings: Pt[][], close: boolean) {
  ctx.beginPath();
  for (const pts of rings) {
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (close) ctx.closePath();
  }
}
function fill(ctx: Ctx, rings: Pt[][], color: string) {
  ctx.fillStyle = color;
  trace(ctx, rings, true);
  ctx.fill("evenodd");
}
function stroke(ctx: Ctx, pts: Pt[], color: string, width: number, dash: number[] = []) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = dash.length ? "butt" : "round";
  ctx.setLineDash(dash);
  trace(ctx, [pts], false);
  ctx.stroke();
}
function carve(ctx: Ctx, city: CityData) {
  ctx.globalCompositeOperation = "destination-out";
  // Adjacent tiles share a cut. Erase it once so antialiasing leaves no seam across a river.
  trace(ctx, city.water.flatMap((rings) => rings.map((r) => r.pts)), true);
  ctx.fillStyle = "#000";
  ctx.fill("nonzero");
  ctx.globalCompositeOperation = "source-over";
}

/** The ground, seen from above. Water is left transparent; bridges are drawn over it. */
export function paintGround(canvas: HTMLCanvasElement, city: CityData, look: Look) {
  const ctx = painter(canvas, city.size);
  const { size } = city;
  ctx.clearRect(-size, -size, size * 2, size * 2);
  ctx.fillStyle = look.land;
  ctx.fillRect(-size, -size, size * 2, size * 2);
  for (const [zone, kinds] of ZONES) {
    for (const { kind, rings } of city.ground) if (kinds.has(kind)) fill(ctx, rings, look.zones[zone]);
  }
  for (const { kind, rings } of city.ground) {
    if (GREEN.has(kind)) fill(ctx, rings, look.green);
    else if (kind === "sand" || kind === "playground") fill(ctx, rings, look.sand);
  }
  for (const { kind, rings } of city.ground) if (kind === "pitch" || kind === "track") fill(ctx, rings, look.pitch);
  paintPitches(ctx, city, look.mark);
  // A mapped river has a centreline too. Leave it only where there is no water polygon.
  for (const { kind, pts } of city.lines) if (kind === "stream") stroke(ctx, pts, look.water, 2.5);
  carve(ctx, city);
  for (const { kind, rings } of city.ground) {
    if (kind === "paved" || kind === "bridge") fill(ctx, rings, look.pavement);
    else if (kind === "swimming_pool") fill(ctx, rings, look.water);
  }

  // The decks of the bridges need paint from edge to edge.
  for (const { left, right } of city.decks.spans) fill(ctx, [[...left, ...[...right].reverse()]], look.pavement);
  for (const rings of city.decks.slabs) fill(ctx, rings, look.pavement);

  const by = (kind: string) => city.lines.filter((l) => l.kind === kind);
  // Pavements first, so that no street has a kerb across its junctions.
  for (const kind of STREETS) {
    if (kind !== "service") for (const { pts } of by(kind)) stroke(ctx, pts, look.pavement, WIDTH[kind] + 5);
  }
  paintRunways(ctx, city, look);
  for (const kind of ["path", "track", "pier"]) for (const { pts } of by(kind)) stroke(ctx, pts, look.pavement, WIDTH[kind]);
  for (const kind of STREETS) for (const { pts } of by(kind)) stroke(ctx, pts, look.road, WIDTH[kind]);
  paintMarkings(ctx, city, WIDTH, look);
  for (const { kind, pts } of city.lines) {
    if (RAILS.has(kind)) {
      stroke(ctx, pts, look.rail, 2.6, [0.6, 0.8]);
      for (const side of [1.7, 0.9]) stroke(ctx, pts, side > 1 ? look.rail : look.land, side);
    }
  }
  if (look.lamps) lightStreets(ctx, city, look.lamps);
}

/** Taxiways, and runways with their middle line and the stripes at both ends. */
function paintRunways(ctx: Ctx, { lines, ground, size }: CityData, look: Look) {
  for (const { kind, rings } of ground) if (kind === "runway") fill(ctx, rings, look.road);
  for (const { kind, pts } of lines) if (kind === "taxiway") stroke(ctx, pts, look.road, WIDTH[kind]);
  const runways = lines.filter(({ kind }) => kind === "runway" || kind === "airstrip");
  for (const { kind, pts } of runways) stroke(ctx, pts, look.road, WIDTH[kind]);
  const ends = runways.flatMap(({ pts }) => [pts[0], pts[pts.length - 1]]);
  for (const { kind, pts } of runways) {
    stroke(ctx, pts, look.mark, Math.max(0.9, size / 900), [30, 20]);
    for (const [p, q] of [[pts[0], pts[1]], [pts[pts.length - 1], pts[pts.length - 2]]]) {
      // Tiles cut a runway in pieces, whose ends meet.
      if (ends.filter((e) => Math.hypot(e[0] - p[0], e[1] - p[1]) < 2).length > 1) continue;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l;
      const half = WIDTH[kind] * 0.42, x = p[0] + dx * 24, z = p[1] + dz * 24;
      stroke(ctx, [[x - dz * half, z + dx * half], [x + dz * half, z - dx * half]], look.mark, 30, [half / 6, half / 6]);
    }
  }
}

/** Pools of light from the street lamps, on one side of the street and then the other. */
function lightStreets(ctx: Ctx, city: CityData, rgb: string) {
  const pool = document.createElement("canvas");
  pool.width = pool.height = 64;
  const brush = pool.getContext("2d")!;
  const fade = brush.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, `rgba(${rgb},.75)`);
  fade.addColorStop(0.35, `rgba(${rgb},.38)`);
  fade.addColorStop(1, `rgba(${rgb},0)`);
  brush.fillStyle = fade;
  brush.fillRect(0, 0, 64, 64);

  const reach = 13, edge = city.size / 2 + reach;
  // Only over what is painted: water stays transparent.
  ctx.globalCompositeOperation = "source-atop";
  for (const [x, y] of lampSpots(city)) {
    if (Math.max(Math.abs(x), Math.abs(y)) < edge) ctx.drawImage(pool, x - reach, y - reach, reach * 2, reach * 2);
  }
  ctx.globalCompositeOperation = "source-over";
}

/** Split the model perimeter into land and water, counting overlapping polygons only once. */
export function perimeterRuns({ size, water }: CityData) {
  const half = size / 2;
  const runs: { side: "n" | "s" | "w" | "e"; from: number; to: number; water: boolean }[] = [];
  for (const side of ["n", "s", "w", "e"] as const) {
    const along = side === "n" || side === "s" ? 0 : 1, at = side === "n" || side === "w" ? -half : half;
    // Water runs one way along an edge, and the holes in it the other: where they add up to zero, it is land.
    const turns: [at: number, change: number][] = [[half, 0]];
    for (const { pts, rim } of water.flat()) {
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length];
        if (!rim[i] || Math.abs(a[1 - along] - at) > 0.01 || Math.abs(b[1 - along] - at) > 0.01) return;
        turns.push([a[along], 1], [b[along], -1]);
      });
    }
    turns.sort((a, b) => a[0] - b[0]);
    let from = -half, wet = 0;
    for (const [to, change] of turns) {
      if (to - from > 0.001) runs.push({ side, from, to, water: wet !== 0 });
      wet += change;
      from = to;
    }
  }
  return runs;
}

function bounds(pts: Pt[]) {
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, z] of pts) [x0, z0, x1, z1] = [Math.min(x0, x), Math.min(z0, z), Math.max(x1, x), Math.max(z1, z)];
  return [x0, z0, x1, z1];
}
/** A few trees grow among the houses of a suburb: not in a packed centre, nor where roofs are flat because it seldom rains. */
const gardens = ({ pitch, blocks, size }: CityData) => pitch > 0 && blocks.reduce((sum, b) => sum + (b.whole ? b.area : 0), 0) < 0.35 * size * size;

/** Tells whether something is close to a wood, a lawn or gardens: the rest has no say in where trees stand. */
function nearGreen(city: CityData) {
  const kinds = ["wood", "grass", "cemetery", ...(gardens(city) ? ["residential"] : [])];
  const greens = city.ground.filter(({ kind }) => kinds.includes(kind)).map(({ rings }) => bounds(rings[0]));
  return (pts: Pt[]) => {
    const [x0, z0, x1, z1] = bounds(pts);
    return greens.some((g) => x0 < g[2] + 9 && x1 > g[0] - 9 && z0 < g[3] + 9 && z1 > g[1] - 9);
  };
}

/** Pixels across the map of where trees can stand: 2 or 3 m each are plenty. */
export const MASK = 512;

/** Trees are illustrative: scattered over woods and grass, clear of streets and buildings. */
export function plantTrees(city: CityData, max: number, canvas: HTMLCanvasElement | OffscreenCanvas = document.createElement("canvas")) {
  canvas.width = canvas.height = MASK;
  paintMask(canvas, city);
  return scatter((canvas.getContext("2d") as Ctx).getImageData(0, 0, MASK, MASK).data, 4, city, max);
}

/** Where trees may grow, in green: the brighter, the denser. Buildings are red. */
export function paintMask(canvas: HTMLCanvasElement | OffscreenCanvas, city: CityData) {
  const ctx = painter(canvas, city.size, true);
  if (gardens(city)) for (const { kind, rings } of city.ground) if (kind === "residential") fill(ctx, rings, "#030");
  for (const { kind, rings } of city.ground) {
    if (kind === "wood") fill(ctx, rings, "#0f0");
    else if (kind === "grass" || kind === "cemetery") fill(ctx, rings, "#070");
  }
  carve(ctx, city);
  for (const { kind, rings } of city.ground) {
    // No tree grows beside a runway.
    if (["airfield", "runway", "pitch", "track", "paved", "bridge", "swimming_pool", "playground"].includes(kind)) fill(ctx, rings, "#000");
  }
  const near = nearGreen(city);
  for (const { kind, pts } of city.lines) if (near(pts)) stroke(ctx, pts, "#000", (WIDTH[kind] ?? 3) + 4);
  // Buildings in red: `scatter` keeps away from them, which is much faster than an outline round each.
  for (const { rings } of city.blocks) if (near(rings[0].pts)) fill(ctx, rings.map((r) => r.pts), "#f00");
}

/** Trees over the pixels of a mask, which has 3 or 4 `channels`. */
export function scatter(data: ArrayLike<number>, channels: number, city: CityData, max: number) {
  // The same trees on every visit.
  const random = dice(7), taken = covered(city.landmarks);
  const trees: Tree[] = [];
  const step = 8;
  const at = (x: number, z: number) => {
    const col = Math.floor((x / city.size + 0.5) * MASK), row = Math.floor((z / city.size + 0.5) * MASK);
    return (Math.min(MASK - 1, Math.max(0, row)) * MASK + Math.min(MASK - 1, Math.max(0, col))) * channels;
  };
  const crowded = (x: number, z: number) => [-2, 2].some((d) => data[at(x + d, z)] > 100 || data[at(x, z + d)] > 100);
  for (let x = -city.size / 2 + 5; x < city.size / 2 - 5; x += step) {
    for (let z = -city.size / 2 + 5; z < city.size / 2 - 5; z += step) {
      const px = x + (random() - 0.5) * step, pz = z + (random() - 0.5) * step;
      const chance = random(), r = 2.2 + random() * 1.9, turn = random() * 6.3;
      const green = data[at(px, pz) + 1];
      if (chance < (green > 200 ? 0.8 : green > 100 ? 0.3 : green > 40 ? 0.1 : 0) && !crowded(px, pz) && !taken(px, pz)) trees.push({ x: px, z: pz, r, turn, kind: kindAt(city.climate, px, pz) });
    }
  }
  // Thin out evenly rather than leaving one side bare.
  const keep = Math.min(1, max / Math.max(1, trees.length));
  const wood = city.landmarks.flatMap((l) => l.trees ?? []).map((t): Tree => ({ ...t, turn: random() * 6.3, kind: kindAt(city.climate, t.x, t.z) }));
  const getElevation = elevationOf(city);
  const planted = [...trees.filter((_, i) => Math.floor(i * keep) !== Math.floor((i - 1) * keep) || i === 0), ...wood];
  for (const t of planted) t.y = (t.y ?? 0) + getElevation(t.x, t.z);
  return planted;
}

/** Street lamps: one every 34 m, on alternate kerbs. */
export function lampSpots(city: CityData): Pt[] {
  const spots: Pt[] = [];
  for (const { kind, pts } of city.lines) {
    if (!LAMPLIT.has(kind)) continue;
    let next = 17, side = 1;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const length = Math.hypot(bx - ax, by - ay);
      for (; next < length; next += 34, side = -side) {
        const t = next / length, kerb = ((WIDTH[kind] / 2) * side) / length;
        spots.push([ax + (bx - ax) * t - (by - ay) * kerb, ay + (by - ay) * t + (bx - ax) * kerb]);
      }
      next -= length;
    }
  }
  return spots;
}

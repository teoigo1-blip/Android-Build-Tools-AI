import type { Terrain } from "./elevation";
import { classifyRings, VectorTile, type VectorTileFeature, type VectorTileLayer } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import type { Area } from "./area";
import { boatsOf, type Boats } from "./boats";
import { waterAt } from "./buildings";
import { clip, slice } from "./clip";
import { decksOf, type Decks } from "./decks";
import { surveyor, type HeightTile } from "./heights";
import { overlapsLandmark } from "./landmark-mask";
import { covered, type LandmarkSource, type Solid } from "./landmarks";
import { markingsOf, type Markings } from "./markings";
import { nameSports, SPORT } from "./pitches";
import { between, inside } from "./geometry";
import { downloadCity, type Download, type ReadTile } from "./source";
import { climateOf, type Climate } from "./trees";

/** Metres from the centre: x to the east, y to the south. */
export type Pt = [number, number];
/** Side i goes from point i to the next. `wall`: not a mere cut between tiles. `rim`: made by a cut. `beside`: height of the building that shares the side, 0 if none does. */
export type Ring = { pts: Pt[]; wall: boolean[]; rim: boolean[]; beside?: number[] };
/** `whole`: no border of a tile or of the model cuts the building. `shed`: large and low, on land for industry or shops. `under`: something taller stands on it, as in towers mapped part by part. */
export type Block = { foundation?: Block; rings: Ring[]; base: number; top: number; seed: number; whole: boolean; area: number; shed?: boolean; under?: boolean };
/** `sport`: of a pitch, where the map tells. */
export type Shape = { kind: string; rings: Pt[][]; sport?: string };
/** `oneway`: 1 along the points, -1 against them. `level`: above the ground for bridges. */
export type Line = { kind: string; pts: Pt[]; oneway: number; level: number };
/** `surveyed`: some heights come from a land registry. `pitch`: buildings lower than this have sloping roofs here. 0 where roofs are flat. `town`: the name that the map gives to the place. */
export type CityData = { town?: string; terrain?: Terrain; surveyed?: boolean; size: number; pitch: number; blocks: Block[]; water: Ring[][]; ground: Shape[]; lines: Line[]; tallest: number; landmarks: Solid[]; marks: Markings; decks: Decks; boats: Boats; climate?: Climate };

/** How far the name of a place reaches, in metres: a city names streets that a neighbourhood does not. */
const NAMES: Record<string, number> = { city: 4000, town: 2500, village: 1500, suburb: 1000, quarter: 600, neighbourhood: 500, hamlet: 500 };

function areaOf(pts: Pt[]) {
  let sum = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    sum += p[0] * q[1] - q[0] * p[1];
  });
  return Math.abs(sum / 2);
}

/** The stretches of a line that are not under something. */
function clear(line: Line, under: (x: number, z: number) => boolean): Line[] {
  const runs: Pt[][] = [[]];
  line.pts.forEach((a, i) => {
    const b = line.pts[i + 1] ?? a, steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12));
    for (let k = 0; k < (b === a ? 1 : steps); k++) {
      const p: Pt = [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps];
      if (!under(...p)) runs.at(-1)!.push(p);
      else if (runs.at(-1)!.length) runs.push([]);
    }
  });
  return runs.filter((pts) => pts.length > 1).map((pts) => ({ ...line, pts }));
}

/**
 * Footpaths over the sands that the tide leaves dry, or to a ford, would be drawn on the water. Only what
 * stands on something is kept, and the few metres between a bank and a jetty.
 */
function ashore(line: Line, afloat: (p: Pt) => boolean): Line[] {
  const step = 3, most = 15, runs: Pt[][] = [[]];
  let wet: Pt[] = [];
  const land = () => {
    if (wet.length * step > most) runs.push([]);
    else runs.at(-1)!.push(...wet);
    wet = [];
  };
  line.pts.forEach((a, i) => {
    const b = line.pts[i + 1], parts = b ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)) : 1;
    for (let k = 0; k < parts; k++) {
      const p: Pt = b ? [mix(a[0], b[0], k / parts), mix(a[1], b[1], k / parts)] : a;
      if (afloat(p)) wet.push(p);
      else {
        land();
        runs.at(-1)!.push(p);
      }
    }
  });
  land();
  return runs.filter((pts) => pts.length > 1).map((pts) => ({ ...line, pts }));
}

/** Centre of mass of a ring. */
function middle(pts: Pt[]): Pt {
  let sum = 0, x = 0, z = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], part = p[0] * q[1] - q[0] * p[1];
    sum += part;
    x += (p[0] + q[0]) * part;
    z += (p[1] + q[1]) * part;
  });
  return sum ? [x / sum / 3, z / sum / 3] : pts[0];
}

/** Land where large low buildings are warehouses and shops, without rows of windows. */
const TRADE = new Set(["industrial", "commercial", "retail", "railway"]);

/** Same place, same number: the city must look the same on every visit. */
function hash(x: number, y: number) {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/**
 * Most of the world has no heights in OpenStreetMap: a plausible one from the footprint and what
 * stands around. `usual` is the height of the neighbours that have one; without it, `town` tells
 * from 0 to 1 how much of the land is built, because the same footprint is a bungalow in a suburb
 * and four storeys in the centre.
 */
function guessHeight(area: number, seed: number, { usual, town }: Around) {
  if (area < 45) return 3 + seed;
  if (usual) return Math.min(30, Math.max(4.5, usual * (0.7 + seed * 0.6)));
  if (area < 160) return mix(4.8 + seed * 2.4, 5.5 + seed * 3.5, town);
  return mix(5 + seed * 3.4, 8 + seed * 9, town);
}

/** Some tiles have the ocean on the wrong side of the coast, over whole towns: a fault in the data. */
function drowned(ocean: VectorTileFeature, buildings?: VectorTileLayer) {
  const homes: { x: number; y: number }[] = [];
  for (let i = 0; i < (buildings?.length ?? 0); i++) for (const [p] of buildings!.feature(i).loadGeometry()) homes.push(p);
  if (homes.length < 30) return false;
  const sides = ocean.loadGeometry().flatMap((ring) => ring.slice(1).map((b, i) => [ring[i], b]));
  // A sample is enough: a real sea has most of the buildings of its tile out of the water.
  const some = homes.filter((_, i) => i % Math.ceil(homes.length / 200) === 0);
  const wet = some.filter(({ x, y }) => {
    let inside = false;
    for (const [a, b] of sides) if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    return inside;
  });
  return wet.length > 0.9 * some.length;
}

/**
 * Up to which height roofs slope, roughly. Flat from the Sahara to India and in most of Mexico;
 * whole streets of tall ones in Europe north of the Mediterranean; just the houses elsewhere.
 */
function pitchedUpTo(lat: number, lon: number) {
  if ((lat > 10 && lat < 37 && lon > -18 && lon < 88) || (lat > 14 && lat < 25.8 && lon > -115 && lon < -88)) return 0;
  if (lat > 36 && lon > -25 && lon < 45) return lat > 43.6 ? 24 : 14.5;
  return 11;
}

type Piece = { block: Block; area: number; guessed: boolean };
type Around = { usual?: number; town: number };

/** Asks what stands around a point, in squares of 100 m. */
function neighbourhood(pieces: Piece[], size: number) {
  const cell = 100, n = Math.ceil(size / cell), at = (v: number) => Math.min(n - 1, Math.max(0, Math.floor((v + size / 2) / cell)));
  const cells = Array.from({ length: n * n }, () => ({ built: 0, count: 0, tops: [] as number[] }));
  for (const { block, area, guessed } of pieces) {
    const [x, z] = block.rings[0].pts[0], c = cells[at(z) * n + at(x)];
    if (block.base) continue;
    c.built += Math.min(area, 1500);
    c.count++;
    if (!guessed) c.tops.push(block.top);
  }
  const known = new Map<number, Around>();
  return ([x, z]: Pt): Around => {
    const col = at(x), row = at(z), key = row * n + col;
    let found = known.get(key);
    if (!found) {
      const near = [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => (row + i < 0 || row + i >= n || col + j < 0 || col + j >= n ? [] : [cells[(row + i) * n + col + j]])));
      const tops = near.flatMap((c) => c.tops).sort((a, b) => a - b), count = near.reduce((sum, c) => sum + c.count, 0);
      const share = near.reduce((sum, c) => sum + c.built, 0) / (near.length * cell * cell);
      found = {
        // A few heights among many without one are those of the towers, which are not usual.
        usual: tops.length > 11 && tops.length > count * 0.5 ? tops[tops.length >> 1] : undefined,
        town: Math.min(1, Math.max(0, (share - 0.2) / 0.18)),
      };
      known.set(key, found);
    }
    return found;
  };
}

/** Notes the height of the building on the other side of each party wall. Both have the same two corners there. */
function meet(blocks: Block[]) {
  const sides = new Map<number, number>();
  // One number for the two corners, far faster than a text: no two sides of a city give the same.
  const key = (a: Pt, b: Pt) => a[0] * 0.7310585786 + a[1] * 1.2247448714 + b[0] * 1.9318516526 + b[1] * 2.6457513111;
  for (const { rings, base, top } of blocks) {
    if (!base) for (const { pts } of rings) for (let i = 0; i < pts.length; i++) sides.set(key(pts[i], pts[i + 1] ?? pts[0]), top);
  }
  for (const { rings } of blocks) for (const ring of rings) ring.beside = ring.pts.map((a, i) => sides.get(key(ring.pts[i + 1] ?? ring.pts[0], a)) ?? 0);
}

/** Side of a piece along a tile border: `line` names the border, `from` and `to` are metres along it. */
type Seam = { line: string; forward: boolean; from: number; to: number; piece: number };

/**
 * Tiles cut buildings, and their features hold many buildings each, so ids cannot tell which
 * pieces go together: those that meet at a border do. They share one height and one colour.
 * Returns whether `survey` knew the height of any.
 */
function join(pieces: Piece[], seams: Seam[], size: number, survey?: ReturnType<typeof surveyor>) {
  const leader = pieces.map((_, i) => i);
  const find = (i: number): number => (leader[i] === i ? i : (leader[i] = find(leader[i])));
  const lines = new Map<string, Seam[]>();
  for (const seam of seams) lines.set(seam.line, [...(lines.get(seam.line) ?? []), seam]);
  for (const line of lines.values()) {
    line.sort((a, b) => a.from - b.from);
    line.forEach((a, i) => {
      for (let k = i + 1; k < line.length && line[k].from < a.to; k++) {
        const b = line[k], p = pieces[a.piece], q = pieces[b.piece];
        const shared = Math.min(a.to, b.to) - b.from;
        const alike = p.guessed === q.guessed && p.block.base === q.block.base && (p.guessed || p.block.top === q.block.top);
        if (a.forward !== b.forward && alike && shared > 0.7 * Math.max(a.to - a.from, b.to - b.from)) leader[find(b.piece)] = find(a.piece);
      }
    });
  }
  const areas = new Map<number, number>();
  pieces.forEach(({ area }, i) => areas.set(find(i), (areas.get(find(i)) ?? 0) + area));
  let surveyed = false;
  if (survey) {
    const unknown = new Map<number, Piece[]>();
    pieces.forEach((piece, i) => {
      if (piece.guessed) unknown.set(find(i), [...(unknown.get(find(i)) ?? []), piece]);
    });
    for (const parts of unknown.values()) {
      const height = survey(parts.map(({ block, area }) => ({ rings: block.rings.map((r) => r.pts), area })));
      if (!height) continue;
      surveyed = true;
      for (const part of parts) {
        part.block.top = height;
        part.guessed = false;
      }
    }
  }
  const around = neighbourhood(pieces, size);
  // Who has each corner: a building that shares none with another one stands alone.
  const corners = new Map<number, number>(), attached = new Set<number>();
  pieces.forEach(({ block }, i) => {
    if (block.base) return;
    const own = find(i);
    for (const { pts } of block.rings) {
      for (const [x, z] of pts) {
        const key = x * 1.2247448714 + z * 2.6457513111, other = corners.get(key);
        if (other === undefined) corners.set(key, own);
        else if (other !== own) attached.add(own).add(other);
      }
    }
  });
  pieces.forEach(({ block, guessed }, i) => {
    const first = pieces[find(i)].block, near = around(first.rings[0].pts[0]);
    if (block !== first) block.foundation = first;
    block.seed = first.seed;
    block.area = areas.get(find(i))!;
    if (guessed) {
      const height = guessHeight(block.area, block.seed, near);
      // A kiosk among blocks of flats is not a tower: alone, no taller than it is wide.
      block.top = attached.has(find(i)) ? height : Math.min(height, Math.max(4 + block.seed, Math.sqrt(block.area)));
    }
    block.shed = block.area > 1100 && block.top < 13 && block.rings.length === 1 && near.town < 0.7;
  });
  return surveyed;
}

/** Finds the parts that carry others: their roofs have to stay clear. */
function stack(blocks: Block[]) {
  const cell = 40, at = (v: number) => Math.floor(v / cell), cells = new Map<number, { p: Pt; top: number }[]>();
  const key = (col: number, row: number) => col * 4096 + row;
  for (const { rings: [{ pts }], top } of blocks) {
    if (top < 12) continue;
    const p = middle(pts), k = key(at(p[0]), at(p[1]));
    (cells.get(k) ?? cells.set(k, []).get(k)!).push({ p, top });
  }
  for (const block of blocks) {
    const { rings: [{ pts }], top, whole } = block;
    if (!whole || top < 9) continue;
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    for (let col = at(x0); col <= at(x1) && !block.under; col++) {
      for (let row = at(z0); row <= at(z1) && !block.under; row++) {
        block.under = cells.get(key(col, row))?.some((o) => o.top > top + 0.5 && o.p[0] > x0 && o.p[0] < x1 && o.p[1] > z0 && o.p[1] < z1 && inside(o.p, pts));
      }
    }
  }
}

export async function loadCity(area: Area, signal: AbortSignal, source?: LandmarkSource, local?: ReadTile, heights?: Promise<HeightTile[] | undefined>) {
  const [map, known] = await Promise.all([downloadCity(area, signal, source, local), heights]);
  return decodeCity({ ...map, heights: known }, signal);
}

export async function decodeCity({ lat, lon, size, cx, cy, metres, tiles, landmarks, heights }: Download, signal?: AbortSignal): Promise<CityData> {
  const half = size / 2;
  const pieces: Piece[] = [], seams: Seam[] = [];
  const sports: { sport: string; at: Pt }[] = [];
  let coast = false, nearest = Infinity;
  const city: CityData = { size, pitch: pitchedUpTo(lat, lon), blocks: [], water: [], ground: [], lines: [], tallest: 0, landmarks, marks: { crossings: [], junctions: [] }, decks: { spans: [], slabs: [] }, boats: { moored: [], cruising: [] } };
  for (const { x, y, bytes } of tiles) {
    // A tile takes some 20 ms: between two, the server answers others.
    if (typeof setImmediate === "function") await new Promise((resolve) => setImmediate(resolve));
    signal?.throwIfAborted();
    const tile = new VectorTile(new PbfReader(bytes));
    const each = (layer: string, visit: (f: VectorTileFeature, p: Record<string, unknown>) => void) => {
      const l = tile.layers[layer];
      for (let i = 0; i < (l?.length ?? 0); i++) {
        const f = l.feature(i);
        visit(f, f.properties);
      }
    };
    const place = (extent: number) => {
      const unit = metres / extent;
      const ox = (x - cx) * metres, oy = (y - cy) * metres;
      const box = {
        x0: Math.max(0, (-half - ox) / unit),
        y0: Math.max(0, (-half - oy) / unit),
        x1: Math.min(extent, (half - ox) / unit),
        y1: Math.min(extent, (half - oy) / unit),
      };
      return { box, extent, to: ([px, py]: Pt): Pt => [ox + px * unit, oy + py * unit] };
    };
    const polygons = (f: VectorTileFeature) =>
      classifyRings(f.loadGeometry()).map((rings) =>
        // The last point of a ring repeats the first one.
        rings.map((ring) => ring.slice(0, -1).map((p): Pt => [p.x, p.y])),
      );
    const cut = (f: VectorTileFeature) => {
      const { box, extent, to } = place(f.extent);
      return polygons(f).flatMap((rings) => {
        const done = rings.map((ring): Ring => {
          const pts = clip(ring, box);
          const wall: boolean[] = [], rim: boolean[] = [];
          pts.forEach((a, i) => {
            const b = pts[(i + 1) % pts.length];
            const on = (axis: 0 | 1, at: number) => a[axis] === at && b[axis] === at;
            wall.push(!(on(0, 0) || on(0, extent) || on(1, 0) || on(1, extent)));
            rim.push(on(0, box.x0) || on(0, box.x1) || on(1, box.y0) || on(1, box.y1));
          });
          return { pts: pts.map(to), wall, rim };
        });
        if (done[0].pts.length < 3) return [];
        return [done.filter((r) => r.pts.length > 2)];
      });
    };

    each("place", (f, p) => {
      const name = p["name:en"] ?? p["name:latin"] ?? p.name, reach = NAMES[`${p.class}`];
      const at = f.loadGeometry()[0]?.[0];
      if (!name || !reach || !at) return;
      const far = Math.hypot(...place(f.extent).to([at.x, at.y])) / reach;
      if (far >= nearest) return;
      nearest = far;
      city.town = `${name}`;
    });

    each("building", (f, p) => {
      const height = Number(p.render_height) || 0, base = Number(p.render_min_height) || 0;
      // Outlines of buildings that are also mapped part by part.
      if (p.hide_3d) return;
      for (const rings of cut(f)) {
        const area = areaOf(rings[0].pts);
        if (area < 2) continue;
        const [px, py] = rings[0].pts[0];
        const seed = hash(Math.round(px + cx * metres), Math.round(py + cy * metres));
        // The tiles write 5 where OpenStreetMap has neither a height nor a floor count.
        const guessed = height === 5 && base === 0;
        if (!guessed && height <= base) continue;
        const [{ pts, wall, rim }] = rings;
        wall.forEach((free, i) => {
          if (free) return;
          const a = pts[i], b = pts[(i + 1) % pts.length];
          const along = Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]) ? 0 : 1;
          // A tile cut is also a rim. Only the outer edge of the selected square has no neighbour.
          const border = a[1 - along];
          if (Math.abs(border) >= half - 1e-6) return;
          seams.push({
            line: `${along} ${Math.round(border)}`, forward: a[along] < b[along],
            from: Math.min(a[along], b[along]), to: Math.max(a[along], b[along]), piece: pieces.length,
          });
        });
        const block = { rings, base, top: height, seed, whole: wall.every(Boolean) && !rim.some(Boolean), area };
        pieces.push({ block, area, guessed });
      }
    });

    // A tile can be several times wider than the model. Keep a margin for lamps and kerbs.
    const edge = half + 32;
    const near = (pts: Pt[]) => !(
      pts.every(([x]) => x < -edge) || pts.every(([x]) => x > edge) ||
      pts.every(([, z]) => z < -edge) || pts.every(([, z]) => z > edge)
    );
    const shapes = (f: VectorTileFeature, kind: string) => {
      const { to } = place(f.extent);
      for (const rings of polygons(f)) {
        const placed = rings.map((r) => r.map(to));
        if (near(placed[0])) city.ground.push({ kind, rings: placed });
      }
    };
    each("landcover", (f, p) => shapes(f, `${p.class}`));
    each("landuse", (f, p) => shapes(f, `${p.class}`));
    each("poi", (f, p) => {
      const sport = `${p.subclass}`.split(";")[0];
      if (p.class !== "pitch" || !SPORT.has(sport)) return;
      const [[{ x: px, y: py }]] = f.loadGeometry();
      sports.push({ sport, at: place(f.extent).to([px, py]) });
    });
    each("water", (f, p) => {
      if (p.brunnel === "tunnel") return;
      if (p.class === "ocean" && drowned(f, tile.layers.building)) return;
      coast ||= p.class === "ocean";
      if (p.class === "swimming_pool") shapes(f, "swimming_pool");
      else city.water.push(...cut(f));
    });
    const strokes = (f: VectorTileFeature, kind: string) => {
      const { to, extent } = place(f.extent);
      const { oneway, layer, brunnel } = f.properties;
      const level = Number(layer) || (brunnel === "bridge" ? 1 : 0);
      for (const line of f.loadGeometry()) {
        // Tiles repeat a strip of their neighbours: without this cut there would be two streets there.
        const own = slice(line.map((q): Pt => [q.x, q.y]), { x0: 0, y0: 0, x1: extent, y1: extent });
        for (const part of own) {
          const pts = part.map(to);
          if (near(pts)) city.lines.push({ kind, pts, oneway: Number(oneway) || 0, level });
        }
      }
    };
    each("waterway", (f, p) => {
      if (p.brunnel !== "tunnel" && p.class !== "canal") strokes(f, "stream");
    });
    each("aeroway", (f, p) => {
      if (f.type === 3) shapes(f, p.class === "aerodrome" ? "airfield" : p.class === "runway" ? "runway" : "paved");
      else if (p.class === "taxiway") strokes(f, "taxiway");
      else if (p.class === "runway") {
        // The map has no widths. A short runway that fits in the tile is that of a small airfield.
        const inner = (q: { x: number; y: number }) => Math.min(q.x, q.y) > 0 && Math.max(q.x, q.y) < f.extent;
        const [line] = f.loadGeometry(), a = line[0], b = line[line.length - 1];
        strokes(f, inner(a) && inner(b) && Math.hypot(b.x - a.x, b.y - a.y) * (metres / f.extent) < 1400 ? "airstrip" : "runway");
      }
    });
    each("transportation", (f, p) => {
      // Corridors are indoors, and would show between the buildings that they join.
      if (p.brunnel === "tunnel" || p.class === "ferry" || p.subclass === "corridor") return;
      if (f.type === 3) shapes(f, p.class === "bridge" ? "bridge" : "paved");
      else if (f.type === 2) strokes(f, `${p.class}`.replace("_construction", ""));
    });
  }
  let survey: ReturnType<typeof surveyor> | undefined;
  try {
    if (heights?.length) survey = surveyor(heights, { cx, cy, metres, size });
  } catch {
    // A damaged tile of the registry: the city is drawn with estimates.
  }
  city.surveyed = join(pieces, seams, size, survey);
  city.climate = climateOf(lat, coast);
  nameSports(city.ground, sports, inside);
  const taken = covered(city.landmarks);
  city.blocks = pieces.map((p) => p.block).filter(({ rings: [{ pts }] }) => !city.landmarks.length || !overlapsLandmark(pts, middle(pts), taken));
  meet(city.blocks);
  stack(city.blocks);
  // A bridge made by hand has its own road: the one of the map would lie on the water under it.
  const bridges = city.landmarks.filter((l) => l.long);
  if (bridges.length) {
    const under = covered(bridges);
    city.lines = city.lines.flatMap((line) => (line.level > 0 ? clear(line, under) : [line]));
    city.ground = city.ground.filter(({ kind, rings }) => (kind !== "paved" && kind !== "bridge") || !under(...middle(rings[0])));
  }
  if (city.water.length) {
    const wet = waterAt(city), decked = city.ground.filter(({ kind }) => kind === "paved" || kind === "bridge").map(({ rings }) => rings[0]);
    const afloat = (p: Pt) => wet(p) && !decked.some((ring) => inside(p, ring));
    city.lines = city.lines.flatMap((line) => ((line.kind === "path" || line.kind === "track") && line.level <= 0 && line.pts.some((p, i) => wet(p) || (i && wet(between(line.pts[i - 1], p)))) ? ashore(line, afloat) : [line]));
  }
  const trade = city.ground.filter(({ kind }) => TRADE.has(kind));
  for (const block of city.blocks) {
    block.shed &&= trade.some((zone) => inside(middle(block.rings[0].pts), zone.rings[0]));
  }
  city.marks = markingsOf(city);
  city.decks = decksOf(city);
  city.boats = boatsOf(city);
  city.tallest = city.blocks.reduce((most, b) => Math.max(most, b.top), 0);
  for (const { points } of city.landmarks) for (let i = 1; i < points.length; i += 3) city.tallest = Math.max(city.tallest, points[i]);
  return city;
}

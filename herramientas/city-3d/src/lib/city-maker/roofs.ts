import { dice } from "./dice";
import { between, distance, inside } from "./geometry";
import type { mesher } from "./mesh";
import { inset } from "./offset";
import type { Block, Pt } from "./tiles";

type Mesh = ReturnType<typeof mesher>;

export const windowStart = (seed: number) => (Math.floor(seed * 9973) % 125) * 64 + 64;

/** How sharply a ring turns at a corner: 1 for a square one out, -1 for a square one in. */
function turn(a: Pt, p: Pt, b: Pt) {
  return ((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) / (distance(a, p) * distance(p, b) || 1);
}

/** The rectangles that a ridge can run along: one for a plain house, two that cross for one shaped like an L. */
function wings(pts: Pt[]): Pt[][] {
  if (pts.length !== 4 && pts.length !== 6) return [];
  const turns = pts.map((p, i) => turn(pts.at(i - 1)!, p, pts[(i + 1) % pts.length]));
  const way = Math.sign(turns.reduce((sum, t) => sum + t, 0));
  // Four sides need not be square: old plots seldom are.
  if (pts.length === 4) return turns.every((t) => t * way > 0.8) ? [pts] : [];
  if (turns.some((t) => Math.abs(t) < 0.93) || turns.filter((t) => t * way < 0).length !== 1) return [];
  const inner = turns.findIndex((t) => t * way < 0);
  const [p0, p1, p2, p3, p4, p5] = [...pts.slice(inner), ...pts.slice(0, inner)];
  // The sides that meet at the inner corner, carried on to the far side.
  const x = between(p3, p4, distance(p1, p2) / distance(p3, p4)), y = between(p2, p3, distance(p0, p1) / distance(p2, p3));
  return [[p1, p2, p3, x], [p3, p4, p5, y]];
}

/** `foot`: where the walls end. `cover` draws what is above them. */
export type Roof = { foot: number; cover: (tone: number) => void };

/** Two slopes and a ridge, or four slopes, over each wing. */
function ridged(mesh: Mesh, pts: Pt[], beside: number[], top: number, steep: number, seed: number): Roof | undefined {
  const roofs = wings(pts);
  const sides = roofs.flatMap(([a, b, c]) => [distance(a, b), distance(b, c)]);
  if (!roofs.length || sides.some((l) => l < 2.5 || l > 32) || roofs.some(([a, b, c]) => Math.min(distance(a, b), distance(b, c)) > 14)) return;
  const quads = roofs.map((quad) => (distance(quad[0], quad[1]) > distance(quad[1], quad[2]) ? quad : [...quad.slice(1), quad[0]]));
  // Between two neighbours, a house of the south slopes to the street and to the yard.
  if (steep < 0.7 && pts.length === 4 && [0, 1].some((i) => beside[i] && beside[i + 2])) return;
  const rises = quads.map(([a, b, c]) => Math.min(Math.min(distance(a, b), distance(b, c)) * 0.5 * steep, top * 0.42, 5));
  const foot = top - Math.max(...rises);
  return {
    foot,
    cover(tone) {
      quads.forEach(([a, b, c, d], k) => {
        const at = ([x, z]: Pt, y = foot) => [x, y, z], ridge = foot + rises[k];
        const p = between(b, c), q = between(d, a), core = at(between(p, q), foot - 1);
        // Some houses slope on all four sides. Wings do not, as their ends meet the walls.
        const hip = roofs.length === 1 && (seed * 31) % 1 < 0.35 && !beside.some(Boolean);
        const back = hip ? Math.min(0.46, distance(b, c) / 2 / distance(p, q)) : 0;
        const e = at(between(p, q, back), ridge), f = at(between(q, p, back), ridge);
        mesh.face([at(a), at(b), e, f], core, 7 + seed);
        mesh.face([at(c), at(d), f, e], core, 7 + seed);
        mesh.face([at(b), at(c), e], core, hip ? 7 + seed : tone);
        mesh.face([at(d), at(a), f], core, hip ? 7 + seed : tone);
      });
    },
  };
}

/** Slopes from the free walls up to a flat top: any other shape, courtyards too. Party walls stay upright. */
function skirted(mesh: Mesh, rings: Pt[][], beside: number[][], top: number, area: number, steep: number, seed: number): Roof | undefined {
  if (rings.reduce((n, r) => n + r.length, 0) > (steep < 0.7 ? 28 : 44)) return;
  const round = rings.reduce((sum, pts) => sum + pts.reduce((l, p, i) => l + distance(p, pts[(i + 1) % pts.length]), 0), 0);
  // Twice the area by the outline is about the width of a wing, whatever its shape.
  const width = (2 * area) / round;
  for (const part of [0.45, 0.3, 0.18]) {
    const deep = Math.min(6, width * part);
    if (deep < 0.8) return;
    const inner = inset(rings, beside.map((ring) => ring.map((b) => (b ? 0 : deep))));
    if (!inner) continue;
    const rise = Math.min(deep * steep, top * 0.4), foot = top - rise;
    return {
      foot,
      cover(tone) {
        rings.forEach((pts, r) => pts.forEach((a, i) => {
          const k = (i + 1) % pts.length, b = pts[k], c = inner[r][k], d = inner[r][i];
          // A point behind the face, inside the building: walls have it on this side of a and b.
          const l = distance(a, b) || 1, back = [(a[0] + b[0]) / 2 - (b[1] - a[1]) / l, foot - 1, (a[1] + b[1]) / 2 + (b[0] - a[0]) / l];
          mesh.face([[a[0], foot, a[1]], [b[0], foot, b[1]], [c[0], top, c[1]], [d[0], top, d[1]]], back, beside[r][i] ? tone : 7 + seed);
        }));
        mesh.roof(inner, top, 7 + seed);
      },
    };
  }
}

/** A roof with slopes, where the place and the building call for one and the shape allows it. */
export function pitched(mesh: Mesh, { base, top: full, seed, whole, area, shed }: Block, rings: Pt[][], beside: number[][], top: number, limit: number) {
  if (!limit || !whole || shed || base > 0 || full >= limit) return;
  const north = limit > 20;
  if (area > (north ? 2600 : 800)) return;
  // Modern blocks among the old ones.
  if (full > 10 && (seed * 89) % 1 < (area > 900 ? 0.45 : 0.14)) return;
  const steep = north ? 0.85 : 0.6;
  return (rings.length === 1 ? ridged(mesh, rings[0], beside[0], top, steep, seed) : undefined) ?? skirted(mesh, rings, beside, top, area, steep, seed);
}

/** Boxes on a flat roof, lined up with its longest wall: stair heads, lift rooms and machines, or the skylights of a shed. */
function boxes(mesh: Mesh, pts: Pt[], holes: Pt[][], top: number, { seed, area, shed }: Block) {
  let long = 0, ux = 1, uz = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length], l = distance(a, b);
    if (l > long) [long, ux, uz] = [l, (b[0] - a[0]) / l, (b[1] - a[1]) / l];
  });
  // The box around the building, along that wall.
  for (const [x, z] of pts) {
    const u = x * ux + z * uz, v = z * ux - x * uz;
    x0 = Math.min(x0, u);
    x1 = Math.max(x1, u);
    z0 = Math.min(z0, v);
    z1 = Math.max(z1, v);
  }
  const random = dice(Math.floor(seed * 1e6));
  const put = (u: number, v: number, w: number, d: number, h: number) => {
    const at = (a: number, b: number, by = 0): Pt => {
      const p = u + a * (w / 2 + by), q = v + b * (d / 2 + by);
      return [p * ux - q * uz, p * uz + q * ux];
    };
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    if (!corners.every(([a, b]) => inside(at(a, b, 1.2), pts) && !holes.some((hole) => inside(at(a, b, 1.2), hole)))) return false;
    const box = corners.map(([a, b]) => at(a, b));
    box.forEach((p, i) => mesh.wall(p, box[(i + 1) % 4], top, top + h, Math.floor(seed * 997) % 6));
    mesh.roof([box], top + h, 6 + seed);
    return true;
  };
  if (shed) {
    // Rows of skylights across the longest way.
    const rows = Math.min(9, Math.floor((x1 - x0) / 11)), deep = Math.min(46, (z1 - z0) * 0.72);
    for (let i = 0; i < rows; i++) put(x0 + ((i + 0.5) * (x1 - x0)) / rows, (z0 + z1) / 2, 2.4, deep, 0.9);
    return;
  }
  // The roof of a shopping centre has more of them, and larger.
  const wanted = area < 5000 ? Math.min(4, 1 + Math.floor(area / 420)) : Math.min(16, Math.floor(area / 1200)), spots: Pt[] = [];
  const large = area < 5000 ? 1 : 1.8;
  for (let tries = 0; tries < 10 + wanted * 3 && spots.length < wanted; tries++) {
    // The first is the stair head. The others are lower.
    const main = !spots.length, w = main ? 4.5 + random() * 2.5 : 2 + random() * 2.2, d = main ? 3 + random() * 1.4 : 1.6 + random() * 1.4;
    const h = main ? 2.7 : 1.1 + random() * 0.7;
    const at: Pt = [x0 + random() * (x1 - x0), z0 + random() * (z1 - z0)];
    if (spots.some((s) => distance(s, at) < 7 * large) || !put(...at, w * large, d * large, h)) continue;
    spots.push(at);
  }
}

const PARAPET = 0.9;
const STOREY = 3.2;
/** Tells the façade that a wall has no windows. */
export const BLIND = [0, -1, 0, -1];

/**
 * A flat roof. Large ones have a parapet; on others the last floor stands back from the street, as
 * attics do, or the lift machinery of a tower. All of it is under the height that the map gives.
 */
export function flat(mesh: Mesh, block: Block, rings: Pt[][], beside: number[][], top: number): Roof {
  const { seed, whole, area, shed, under, top: full, base } = block;
  const corners = rings.reduce((n, r) => n + r.length, 0), pick = (seed * 71) % 1;
  if (!whole || full - base < 9 || area < 110) {
    return { foot: top, cover: () => {
      mesh.roof(rings, top, 6 + seed);
      // A piece of a building that tiles cut has room for its own, if it is a large one.
      if (shed ? whole : area > 1500 && full - base > 6) boxes(mesh, rings[0], rings.slice(1), top, block);
    } };
  }
  const tower = full > 45, attic = !shed && !under && corners <= 14 && (tower ? area > 350 : area > 140 && area < 1400 && pick < 0.42);
  const inner = attic ? inset(rings, beside.map((ring) => ring.map((b) => (b ? 0 : tower ? 3.6 : 2.8)))) : undefined;
  if (inner) {
    const floor = top - (tower ? 4 : STOREY);
    return { foot: floor, cover(tone) {
      mesh.roof(rings, floor, 6 + seed);
      const windows = windowStart(seed);
      inner.forEach((pts) => pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length];
        mesh.wall(a, b, floor, top, tone, false, tower ? BLIND : [windows, 0, windows + Math.max(1, Math.round(distance(a, b) / 3.1)), 1]);
      }));
      mesh.roof(inner, top, 6 + seed);
    } };
  }
  const rail = !shed && !under && area > 260 && corners <= 16 ? PARAPET : 0, floor = top - rail;
  return { foot: top, cover(tone) {
    mesh.roof(rings, floor, 6 + seed);
    if (rail) rings.forEach((pts, r) => pts.forEach((a, i) => {
      // Not where a taller neighbour already stands.
      if (beside[r][i] < full) mesh.wall(a, pts[(i + 1) % pts.length], floor, top, tone, true, BLIND);
    }));
    boxes(mesh, rings[0], rings.slice(1), floor, block);
  } };
}

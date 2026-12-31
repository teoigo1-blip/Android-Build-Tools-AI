import { BANK, elevationOf, profile } from "./terrain";
import { between, distance } from "./geometry";
import { mesher } from "./mesh";
import { BLIND, flat, pitched, windowStart } from "./roofs";
import type { Block, CityData, Pt } from "./tiles";
import { wallsOf } from "./walls";

/** Water level on the flat model, also used as the local origin for boats. */
export const WATER = -3;

/** Tells whether a point is over water. The sides of the shores wait in rows, so that asking is cheap. */
export function waterAt({ size, water }: CityData) {
  const step = 10, rows: [Pt, Pt][][] = [];
  const row = (z: number) => Math.max(0, Math.floor((z + size / 2) / step));
  for (const { pts } of water.flat()) {
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      for (let r = row(Math.min(a[1], b[1])); r <= row(Math.max(a[1], b[1])); r++) (rows[r] ??= []).push([a, b]);
    });
  }
  return ([x, z]: Pt) => {
    // Holes turn the other way round and take one off; waters that overlap add up.
    let turns = 0;
    for (const [a, b] of rows[row(z)] ?? []) {
      if (a[1] <= z === b[1] <= z) continue;
      if (a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) > x) turns += a[1] <= z ? 1 : -1;
    }
    return turns !== 0;
  };
}

/** The outline without the points that hardly bend it. Those of a party wall stay, to meet the neighbour. */
function corners(pts: Pt[], beside: number[], most: number) {
  const out = pts.map((p, i) => ({ p, next: beside[i] ?? 0 }));
  for (let i = 0; i < out.length && out.length > 3; ) {
    const before = out.at(i - 1)!, a = before.p, { p, next } = out[i], b = out[(i + 1) % out.length].p;
    const off = Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / (distance(a, b) || 1);
    if (off < most && !next && !before.next) {
      out.splice(i, 1);
      i = Math.max(0, i - 1);
    } else i++;
  }
  return { pts: out.map((o) => o.p), beside: out.map((o) => o.next) };
}

/** Determine heights before splitting a large city into batches for a social card. */
export function foundations(city: CityData) {
  // Pieces split by a tile boundary share one foundation and roof datum.
  const ranges = new Map<Block, { low: number; high: number }>();
  const getElevation = elevationOf(city);
  if (city.terrain) {
    const { segments } = city.terrain;
    for (const block of city.blocks) {
      const { rings, foundation = block } = block;
      const range = ranges.get(foundation) ?? { low: Infinity, high: -Infinity };
      for (const { pts } of rings) {
        pts.forEach((a, i) => {
          for (const p of profile(a, pts[(i + 1) % pts.length], city.size, segments)) {
            const y = getElevation(...p);
            range.low = Math.min(range.low, y);
            range.high = Math.max(range.high, y);
          }
        });
      }
      ranges.set(foundation, range);
    }
  }
  return ranges;
}

/**
 * The shape and colour of the buildings, without a browser: the page and the share card
 * both draw from here, so that a card shows exactly the city behind the link.
 * Tags: below 6, a wall of that tone; from 6 to 7, a flat roof, and from 7 to 8, a pitched one,
 * both with the building's seed after the point.
 */
export function buildingMesh(city: CityData, ranges = foundations(city)) {
  const drawn = mesher(), { mesh: shell, finish } = wallsOf(drawn);
  const foundationMargin = BANK + 0.1;
  const wet = city.terrain ? undefined : waterAt(city);
  city.blocks.forEach((block, order) => {
    const { rings, base, top: full, seed, whole, shed } = block;
    const range = ranges.get(block.foundation ?? block);
    const datum = range?.high ?? 0;
    shell.setElevation(datum);
    const tone = Math.floor(seed * 997) % 6;
    // Neighbours often have the same height: a few centimetres apart, their roofs do not flicker.
    const top = full + (order % 8) * 0.03;
    const slopes = full < city.pitch;
    const outline = whole
      ? rings.map((r) => ({ ...corners(r.pts, r.beside ?? [], slopes ? 0.6 : 0.3), wall: undefined, rim: undefined }))
      : rings.map((r) => ({ ...r, beside: r.beside ?? [] }));
    const plan = outline.map((r) => r.pts), beside = outline.map((r) => r.beside);
    const { foot: eaves, cover } = pitched(shell, block, plan, beside, top, city.pitch) ?? flat(shell, block, plan, beside, top);

    // Every building starts its windows at another number, which is what tells them apart in facade.ts.
    const house = full < 5 || (slopes && full < 13.5 && eaves < top - 0.5);
    const storeys = Math.max(1, Math.round((eaves - base) / 3.3)), pitch = house ? 4.2 : 3.1;
    let u = windowStart(seed);
    for (const { pts, wall, rim, beside: next } of outline) {
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length], l = distance(a, b);
        if ((wall && !wall[i]) || l < 0.01) return;
        // Behind a neighbour that is taller, nobody sees it. Slopes and attics leave its corners up to 5 m lower.
        if (!range && next[i] > eaves + 5) return;
        // A whole number of windows on a proper wall; round towers are made of short ones, and share theirs.
        const from = l < 2.2 ? u : Math.ceil(u), to = l < 2.2 ? u + l / pitch : from + Math.max(1, Math.round(l / pitch));
        u = to;
        const reach = rim?.[i] ? -0.4 : 0.4;
        const out: Pt = [((b[1] - a[1]) / l) * reach, ((a[0] - b[0]) / l) * reach];
        const swims = wet && base === 0 && [0.1, 0.5, 0.9].some((t) => {
          const p = between(a, b, t);
          return wet([p[0] + out[0], p[1] + out[1]]);
        });
        // Extend the basement below the lowest slope without stretching the windows.
        const foot = range ? range.low - foundationMargin - datum : swims ? WATER : base;
        const sign = house ? -1 : 1;
        shell.wall(a, b, foot, eaves, tone, false, shed ? BLIND : [from * sign, ((foot - base) / (eaves - base)) * storeys, to * sign, storeys]);
      });
    }
    cover(tone);
  });
  finish();
  return drawn.data();
}

import { waterAt } from "./buildings";
import { clip, slice } from "./clip";
import { WIDTH } from "./ground";
import { distance, inside } from "./geometry";
import { covered } from "./landmarks";
import { offset } from "./offset";
import type { CityData, Pt } from "./tiles";

/** How high the top of a bridge stands over the ground, and how thick it is: it swallows the paint under it. */
export const RISE = 0.6;
export const THICK = 1.2;
/** Metres of bank that a bridge takes to come down. */
const RAMP = 8;
const SAMPLE = 4;

/** A bridge along a street: its two edges, and the height of each cross-section. */
export type Span = { left: Pt[]; right: Pt[]; y: number[]; wet: boolean[] };
/** `slabs`: the bridges that the map draws as areas, flat. */
export type Decks = { spans: Span[]; slabs: Pt[][][] };

const RAILS = new Set(["rail", "transit"]);
const NARROW = new Set(["path", "track", "service"]);

/** Width of the deck: never less than the paint of its street. */
function deckWidth(kind: string) {
  if (RAILS.has(kind)) return 5;
  if (!(kind in WIDTH) || kind === "pier") return 0;
  return WIDTH[kind] + (NARROW.has(kind) ? 1 : 5);
}

/** A point every few metres. */
function fine(pts: Pt[]) {
  return pts.flatMap((a, i): Pt[] => {
    const b = pts[i + 1];
    if (!b) return [a];
    const parts = Math.max(1, Math.ceil(distance(a, b) / SAMPLE));
    return Array.from({ length: parts }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / parts, a[1] + ((b[1] - a[1]) * k) / parts]);
  });
}

/** Full height over water, down to nothing a few metres up the bank. It depends on the place alone, so that joints match. */
function heights(wet: (p: Pt) => boolean) {
  const around = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
  return ([x, z]: Pt) => {
    if (wet([x, z])) return RISE;
    for (let far = 2; far <= RAMP; far += 2) {
      if (around.some(([dx, dz]) => wet([x + dx * far, z + dz * far]))) return RISE * (1 - far / (RAMP + 2));
    }
    return 0;
  };
}

/** The bridges over water. Those under a monument have a shape of their own. */
export function decksOf(city: CityData): Decks {
  const half = city.size / 2, square = { x0: -half, y0: -half, x1: half, y1: half };
  const wet = waterAt(city), height = heights(wet), taken = covered(city.landmarks);
  const spans: Span[] = [];
  for (const { kind, pts, level } of city.lines) {
    const width = level > 0 ? deckWidth(kind) : 0;
    if (!width) continue;
    for (const piece of slice(pts, square)) {
      let run: { p: Pt; y: number; wet: boolean }[] = [];
      const close = () => {
        if (run.length > 1 && run.some((s) => s.wet)) {
          const line = run.map((s) => s.p);
          spans.push({
            left: offset(line, -width / 2), right: offset(line, width / 2),
            y: run.map((s) => s.y), wet: run.map((s) => s.wet),
          });
        }
        run = [];
      };
      for (const p of fine(piece)) {
        const y = taken(...p) ? 0 : height(p);
        if (y) run.push({ p, y, wet: wet(p) });
        else close();
      }
      close();
    }
  }
  const slabs = city.ground
    .filter(({ kind, rings }) => kind === "bridge" && rings[0].some(wet) && !rings[0].some((p) => taken(...p)))
    .map(({ rings }) => rings.map((r) => clip(r, square)).filter((r) => r.length > 2))
    // Nothing left of the outline: it lay outside the model.
    .filter((rings) => rings.length);
  return { spans, slabs };
}

/** The deck at a point: its height, and whose it is. Pieces wait in squares, so that asking is cheap. */
export function deckAt({ spans, slabs }: Decks) {
  const cell = 24, cells = new Map<string, { ring: Pt[]; y: number; owner: number }[]>();
  const put = (ring: Pt[], y: number, owner: number) => {
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
    for (let i = Math.floor(Math.min(...xs) / cell); i <= Math.floor(Math.max(...xs) / cell); i++) {
      for (let j = Math.floor(Math.min(...zs) / cell); j <= Math.floor(Math.max(...zs) / cell); j++) {
        const key = `${i},${j}`;
        (cells.get(key) ?? cells.set(key, []).get(key)!).push({ ring, y, owner });
      }
    }
  };
  spans.forEach(({ left, right, y }, n) => {
    for (let i = 1; i < y.length; i++) put([left[i - 1], left[i], right[i], right[i - 1]], (y[i - 1] + y[i]) / 2, n);
  });
  slabs.forEach(([outline], n) => put(outline, RISE, spans.length + n));
  /** The highest deck over the point, leaving out that of `but`. 0 where there is none. */
  return (p: Pt, but = -1) => {
    let top = 0;
    for (const { ring, y, owner } of cells.get(`${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)}`) ?? []) {
      if (owner !== but && y > top && inside(p, ring)) top = y;
    }
    return top;
  };
}

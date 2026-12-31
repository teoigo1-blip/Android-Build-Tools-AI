import { WATER } from "./buildings";
import { deckAt, RISE, THICK, type Decks } from "./decks";
import { distance, inside } from "./geometry";
import type { mesher } from "./mesh";
import type { Pt } from "./tiles";

/** Tags of the props: see tint.ts. */
export const STONE = 0, COPING = 1;

const PARAPET = 0.9, WALL = 0.45;
/** Metres between piers. */
const PIERS = 18;

type Mesh = ReturnType<typeof mesher>;

/** The side of a deck between two points, with its parapet standing on it. `toward` is a point of the deck. */
function edge(mesh: Mesh, a: Pt, b: Pt, ya: number, yb: number, toward: Pt) {
  const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const l = distance(a, b);
  if (l < 0.05) return;
  let nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
  if ((toward[0] - mid[0]) * nx + (toward[1] - mid[1]) * nz < 0) [nx, nz] = [-nx, -nz];
  const c: Pt = [a[0] + nx * WALL, a[1] + nz * WALL], d: Pt = [b[0] + nx * WALL, b[1] + nz * WALL];
  const at = ([x, z]: Pt, y: number) => [x, y, z];
  const inner = [mid[0] + (nx * WALL) / 2, (ya + yb) / 2, mid[1] + (nz * WALL) / 2];
  // The ends of a ramp have low parapets, so that it starts from the ground.
  const ta = ya + PARAPET * Math.min(1, ya / RISE), tb = yb + PARAPET * Math.min(1, yb / RISE);
  mesh.face([at(a, ya - THICK), at(b, yb - THICK), at(b, tb), at(a, ta)], inner, STONE);
  mesh.face([at(c, ya), at(d, yb), at(d, tb), at(c, ta)], inner, STONE);
  mesh.face([at(a, ta), at(b, tb), at(d, tb), at(c, ta)], inner, COPING);
}

/** A pier across the deck, from the water to its underside. */
function pier(mesh: Mesh, left: Pt, right: Pt, along: Pt) {
  const mid: Pt = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2];
  const across: Pt = [(right[0] - left[0]) * 0.42, (right[1] - left[1]) * 0.42];
  const corner = (s: number, t: number): Pt => [mid[0] + across[0] * s + along[0] * t, mid[1] + across[1] * s + along[1] * t];
  const ring = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % 4];
    mesh.face([[a[0], WATER, a[1]], [b[0], WATER, b[1]], [b[0], RISE - THICK, b[1]], [a[0], RISE - THICK, a[1]]], [mid[0], -1, mid[1]], STONE);
  });
}

/** Sides, parapets and piers go into `props`; the tops, which wear the paint of the ground, into `top`. */
export function buildBridges(decks: Decks, props: Mesh, top: Mesh, wet: (p: Pt) => boolean) {
  const over = deckAt(decks);
  const piers: Pt[] = [];
  decks.spans.forEach(({ left, right, y, wet: afloat }, n) => {
    for (let i = 1; i < y.length; i++) {
      const a = [left[i - 1][0], y[i - 1], left[i - 1][1]], b = [left[i][0], y[i], left[i][1]];
      const c = [right[i][0], y[i], right[i][1]], d = [right[i - 1][0], y[i - 1], right[i - 1][1]];
      top.face([a, b, c, d], [a[0], -10, a[2]], 0);
      for (const [side, other] of [[left, right], [right, left]]) {
        const mid: Pt = [(side[i - 1][0] + side[i][0]) / 2, (side[i - 1][1] + side[i][1]) / 2];
        const wide = Math.hypot(mid[0] - other[i][0], mid[1] - other[i][1]) || 1;
        const beyond: Pt = [mid[0] + ((mid[0] - other[i][0]) / wide) * 4, mid[1] + ((mid[1] - other[i][1]) / wide) * 4];
        // No parapet across a wider bridge, or where another one runs alongside: they are one bridge.
        if (!over(mid, n) && !over(beyond, n)) edge(props, side[i - 1], side[i], y[i - 1], y[i], other[i]);
      }
      const mid: Pt = [(left[i][0] + right[i][0]) / 2, (left[i][1] + right[i][1]) / 2];
      if (i === y.length - 1 || !afloat[i - 1] || !afloat[i] || !afloat[i + 1]) continue;
      if (piers.some((p) => Math.hypot(p[0] - mid[0], p[1] - mid[1]) < PIERS)) continue;
      const dx = left[i + 1][0] - left[i - 1][0], dz = left[i + 1][1] - left[i - 1][1], l = Math.hypot(dx, dz) || 1;
      piers.push(mid);
      pier(props, left[i], right[i], [dx / l, dz / l]);
    }
  });
  decks.slabs.forEach((rings, n) => {
    // A hair above the spans, so that the two do not flicker.
    top.roof(rings, RISE + 0.02, 0);
    for (const ring of rings) {
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (!wet(mid) || over(mid, decks.spans.length + n)) return;
        const l = distance(a, b) || 1, step: Pt = [(-(b[1] - a[1]) / l) * 0.3, ((b[0] - a[0]) / l) * 0.3];
        const sign = inside([mid[0] + step[0], mid[1] + step[1]], rings[0]) ? 1 : -1;
        edge(props, a, b, RISE, RISE, [mid[0] + step[0] * sign, mid[1] + step[1] * sign]);
      });
    }
  });
}

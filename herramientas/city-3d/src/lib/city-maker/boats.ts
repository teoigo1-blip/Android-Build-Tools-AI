import { WATER, waterAt } from "./buildings";
import { deckAt } from "./decks";
import { dice } from "./dice";
import { distance } from "./geometry";
import { covered } from "./landmarks";
import { mesher } from "./mesh";
import type { CityData, Pt } from "./tiles";

export type Boat = { x: number; z: number; dx: number; dz: number; length: number; width: number; paint: number };
/** A boat going round a long oval: along `dx, dz` on one side and back on the other. `from`: metres gone at the start. */
export type Cruise = Boat & { half: number; turn: number; from: number };
export type Boats = { moored: Boat[]; cruising: Cruise[] };

/** Metres a second. */
const SPEED = 2.2;
/** Water narrower than this, and ponds smaller than this many square metres, stay empty. */
const WIDE = 17, POND = 6000;
const CELL = 8;

/** Which cells of a coarse grid belong to water worth a boat: it is large, or it leaves the model. */
function seas(size: number, wet: (p: Pt) => boolean) {
  const n = Math.ceil(size / CELL), half = size / 2;
  const cells = Array.from({ length: n * n }, (_, i) => wet([(i % n) * CELL - half + CELL / 2, Math.floor(i / n) * CELL - half + CELL / 2]));
  const large = new Uint8Array(n * n), seen = new Uint8Array(n * n);
  cells.forEach((water, start) => {
    if (!water || seen[start]) return;
    seen[start] = 1;
    const body = [start];
    let open = false;
    for (let k = 0; k < body.length; k++) {
      const col = body[k] % n, row = Math.floor(body[k] / n);
      if (!col || !row || col === n - 1 || row === n - 1) open = true;
      for (const [c, r] of [[col - 1, row], [col + 1, row], [col, row - 1], [col, row + 1]]) {
        const next = r * n + c;
        if (c < 0 || r < 0 || c >= n || r >= n || seen[next] || !cells[next]) continue;
        seen[next] = 1;
        body.push(next);
      }
    }
    if (open || body.length * CELL * CELL > POND) for (const i of body) large[i] = 1;
  });
  const at = (v: number) => Math.min(n - 1, Math.max(0, Math.floor((v + half) / CELL)));
  return ([x, z]: Pt) => large[at(z) * n + at(x)] === 1;
}

/** Tells whether there is room for something round: water, and nothing built over it. */
function harbour(city: CityData) {
  const wet = waterAt(city), deck = deckAt(city.decks), taken = covered(city.landmarks), large = seas(city.size, wet);
  const built = new Set<string>();
  const key = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  const mark = ([ax, az]: Pt, [bx, bz]: Pt) => {
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 4) || 1;
    for (let i = 0; i <= steps; i++) built.add(key(ax + ((bx - ax) * i) / steps, az + ((bz - az) * i) / steps));
  };
  // Houses on the water, piers and jetties.
  for (const { rings } of city.blocks) if (rings[0].pts.some(wet)) rings[0].pts.forEach((p, i, all) => mark(p, all[(i + 1) % all.length]));
  for (const { kind, pts } of city.lines) if (kind === "pier") pts.forEach((p, i) => mark(p, pts[i + 1] ?? p));
  for (const { kind, rings } of city.ground) if (kind === "paved") rings[0].forEach((p, i, all) => mark(p, all[(i + 1) % all.length]));
  const open = (p: Pt) => wet(p) && !deck(p) && !taken(...p) && !built.has(key(...p));
  const free = ([x, z]: Pt, r: number) =>
    open([x, z]) && Array.from({ length: 8 }, (_, i) => i * (Math.PI / 4)).every((a) => open([x + Math.cos(a) * r, z + Math.sin(a) * r]));
  return { wet, free, large };
}

/** Where a cruise is after `seconds`, and which way it looks. */
export function cruisePose({ x, z, dx, dz, half, turn, from }: Cruise, seconds: number) {
  const straight = half * 2, bend = Math.PI * turn, lap = (straight + bend) * 2;
  let s = (from + seconds * SPEED) % lap;
  const second = s >= straight + bend;
  if (second) s -= straight + bend;
  // Along and across the oval; the other half of the lap is the same, turned about.
  let along = s - half, across = turn, fa = 1, fc = 0;
  if (s > straight) {
    const a = (s - straight) / turn;
    along = half + Math.sin(a) * turn;
    across = Math.cos(a) * turn;
    fa = Math.cos(a);
    fc = -Math.sin(a);
  }
  const flip = second ? -1 : 1;
  along *= flip;
  across *= flip;
  fa *= flip;
  fc *= flip;
  return { x: x + dx * along - dz * across, z: z + dz * along + dx * across, dx: dx * fa - dz * fc, dz: dz * fa + dx * fc };
}

/** Boats tied along the banks of wide water. */
function moor(city: CityData, port: ReturnType<typeof harbour>, random: () => number): Boat[] {
  const most = Math.min(24, Math.round(city.size / 40));
  // Drawn a little large on the wider squares, as cars are: at their real size they would be specks.
  const scale = Math.min(1.5, Math.max(1, city.size / 700));
  const spots: Boat[] = [];
  for (const rings of city.water) {
    for (const { pts, rim } of rings) {
      let next = 8 + random() * 30;
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length], l = distance(a, b);
        if (rim[i] || l < 1) return;
        const dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
        for (; next < l; next += 24 + random() * 50) {
          const at: Pt = [a[0] + dx * next, a[1] + dz * next];
          // Into the water, whichever side it is.
          const side = port.wet([at[0] - dz * 2, at[1] + dx * 2]) ? 1 : -1;
          const out = (far: number): Pt => [at[0] - dz * side * far, at[1] + dx * side * far];
          const broad = (far: number) => [6, 10, 14, WIDE, far].every((d) => port.wet(out(Math.min(d, far))));
          if (Math.max(Math.abs(at[0]), Math.abs(at[1])) > city.size / 2 - 10 || !broad(WIDE) || !port.large(out(8))) continue;
          const barge = broad(70) && random() < 0.3;
          const length = (barge ? 28 + random() * 12 : 10 + random() * 7) * scale, width = (barge ? 7 : 3.6 + random()) * scale;
          const [x, z] = out(width / 2 + 1.2);
          const room = [-0.55, -0.25, 0, 0.25, 0.55].every((t) => port.free([x + dx * length * t, z + dz * length * t], width / 2 + 0.3));
          if (!room || spots.some((s) => Math.hypot(s.x - x, s.z - z) < (s.length + length) / 2 + 3)) continue;
          const way = random() < 0.5 ? 1 : -1;
          spots.push({ x, z, dx: dx * way, dz: dz * way, length, width, paint: Math.floor(random() * 3) });
        }
        next -= l;
      });
    }
  }
  // Fewer, but from all round the model.
  const keep = Math.min(1, most / Math.max(1, spots.length));
  return spots.filter((_, i) => Math.floor(i * keep) !== Math.floor((i - 1) * keep));
}

/** A few boats under way where there is room to go round. */
function cruise(city: CityData, port: ReturnType<typeof harbour>, random: () => number): Cruise[] {
  const half = city.size / 2, most = Math.min(4, Math.ceil(city.size / 300));
  const found: Cruise[] = [];
  const shore = ([x, z]: Pt) =>
    [60, 130].some((far) => Array.from({ length: 8 }, (_, i) => i * (Math.PI / 4)).some((a) => !port.wet([x + Math.cos(a) * far, z + Math.sin(a) * far])));
  for (let tries = 0; tries < 500 && found.length < most; tries++) {
    const x = (random() - 0.5) * (city.size - 80), z = (random() - 0.5) * (city.size - 80);
    if (!port.free([x, z], 16) || !port.large([x, z]) || !shore([x, z])) continue;
    let best: Cruise | undefined;
    for (let k = 0; k < 12; k++) {
      const angle = (k * Math.PI) / 12, dx = Math.cos(angle), dz = Math.sin(angle);
      for (let reach = best ? best.half + 10 : 30; reach <= 130; reach += 10) {
        const oval: Cruise = { x, z, dx, dz, half: reach, turn: 7, from: 0, length: 17, width: 5, paint: found.length % 3 };
        const lap = 4 * reach + 14 * Math.PI;
        const fits = Array.from({ length: Math.ceil(lap / 8) }, (_, i) => cruisePose(oval, (i * 8) / SPEED))
          .every((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) < half - 8 && port.free([p.x, p.z], 7));
        if (!fits) break;
        best = oval;
      }
    }
    if (!best || found.some((o) => Math.hypot(o.x - x, o.z - z) < o.half + best.half + 20)) continue;
    // A long way to go is room for a large one.
    if (best.half >= 70) [best.length, best.width] = [27, 7.5];
    best.from = random() * (4 * best.half + 14 * Math.PI);
    found.push(best);
  }
  return found;
}

export function boatsOf(city: CityData): Boats {
  if (!city.water.length) return { moored: [], cruising: [] };
  const port = harbour(city), random = dice(23);
  return { moored: moor(city, port, random), cruising: cruise(city, port, random) };
}

/** Tags of a boat, after those of the bridges: see tint.ts. */
const HULL = 2, PLANKS = 5, CABIN = 6, COVER = 7;

/** A boat of some forty triangles. */
export function buildBoat(mesh: ReturnType<typeof mesher>, { x, z, dx, dz, length, width, paint }: Boat) {
  const at = (ahead: number, beside: number): Pt => [x + dx * ahead * length - dz * beside * width, z + dz * ahead * length + dx * beside * width];
  const block = (ring: Pt[], y0: number, y1: number, side: number, lid: number) => {
    const middle = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      mesh.face([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [middle[0], (y0 + y1) / 2, middle[1]], side);
    });
    mesh.roof([ring], y1, lid);
  };
  const freeboard = WATER + Math.min(1.1, width * 0.3);
  // The bow is pointed. Seen from above, the ring turns the way earcut expects.
  block([at(-0.5, -0.45), at(0.22, -0.5), at(0.5, 0), at(0.22, 0.5), at(-0.5, 0.45)], WATER, freeboard, HULL + paint, PLANKS);
  const back = length > 16 ? -0.4 : -0.3, front = length > 16 ? -0.2 : 0.08;
  block([at(back, -0.32), at(front, -0.32), at(front, 0.32), at(back, 0.32)], freeboard, freeboard + 1.3, CABIN, COVER);
}

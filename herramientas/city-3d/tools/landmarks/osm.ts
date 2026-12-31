/** Turns buildings of OpenStreetMap (wiki: Simple 3D Buildings) into solids, with their roofs and colours. */
import { Color } from "three";
import { Model, type P2 } from "./model";

type LatLon = { lat: number; lon: number };
export type Element = {
  type: "way" | "relation"; id: number; group?: string; tags: Record<string, string>;
  geometry?: LatLon[]; members?: { role: string; geometry?: LatLon[] }[];
};
export type Building = { id: string; group?: string; tags: Record<string, string>; polygons: { outer: P2[]; holes: P2[][] }[] };

/** Painted on glass: the page lights it up at night. */
export const GLASS = "glass";
/** Appended to the colour of walls that the page covers with rows of windows. */
export const WINDOWS = "+";

export const area = (r: P2[]) => r.reduce((s, [x, z], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * z; }, 0) / 2;
export const centre = (r: P2[]): P2 => {
  const a = area(r) * 6 || 1;
  const sum = r.reduce(([sx, sz], [x, z], i) => { const [p, q] = r[(i + 1) % r.length], c = x * q - p * z; return [sx + (x + p) * c, sz + (z + q) * c]; }, [0, 0]);
  return Math.abs(a) < 0.01 ? r[0] : [sum[0] / a, sum[1] / a];
};
export const inside = ([x, z]: P2, ring: P2[]) => {
  let is = false;
  ring.forEach(([ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) is = !is; });
  return is;
};
/** Without repeated points nor those that bend the ring less than `by` metres. */
export function simple(ring: P2[], by = 0.08) {
  const out = ring.filter((p, i) => { const q = ring[(i + 1) % ring.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05; });
  for (let i = 0; i < out.length && out.length > 3; ) {
    const a = out.at(i - 1)!, p = out[i], b = out[(i + 1) % out.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l < by) { out.splice(i, 1); i = Math.max(0, i - 1); } else i++;
  }
  return out;
}

export function read(e: Element, project: (p: LatLon) => P2): Building | undefined {
  const ringsOf = (parts: LatLon[][]) => {
    const open = parts.map((p) => [...p]), rings: P2[][] = [];
    const key = (p: LatLon) => `${p.lat},${p.lon}`;
    while (open.length) {
      let line = open.pop()!;
      while (key(line[0]) !== key(line.at(-1)!)) {
        const i = open.findIndex((o) => [key(o[0]), key(o.at(-1)!)].includes(key(line.at(-1)!)));
        if (i < 0) break;
        const [next] = open.splice(i, 1);
        line = [...line, ...(key(next[0]) === key(line.at(-1)!) ? next : next.reverse()).slice(1)];
      }
      if (line.length > 3 && key(line[0]) === key(line.at(-1)!)) rings.push(simple(line.slice(0, -1).map(project)));
    }
    return rings.filter((r) => r.length > 2 && Math.abs(area(r)) > 0.05);
  };
  const of = (role: string) => ringsOf((e.members ?? []).filter((m) => m.geometry && (m.role || "outer") === role).map((m) => m.geometry!));
  const outers = e.type === "way" ? ringsOf(e.geometry ? [e.geometry] : []) : of("outer");
  const inners = e.type === "way" ? [] : of("inner");
  if (!outers.length) return;
  // Every outline turns the same way: from the east to the south.
  const way = (r: P2[], sign: number) => (Math.sign(area(r)) === sign ? r : [...r].reverse());
  return {
    id: e.type[0] + e.id, group: e.group, tags: e.tags ?? {},
    polygons: outers.map((o) => ({ outer: way(o, 1), holes: inners.filter((i) => inside(i[0], o)).map((i) => way(i, -1)) })),
  };
}

const metres = (v?: string) => {
  if (!v) return undefined;
  const feet = v.match(/^([\d.]+)\s*(?:'|ft|feet)/);
  const n = feet ? +feet[1] * 0.3048 : parseFloat(v.replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
};
const MATERIAL: Record<string, string> = {
  brick: "#a5614a", stone: "#cfc0a2", sandstone: "#d9bd8b", limestone: "#ddd2b8", marble: "#efece4", granite: "#b5afa8", plaster: "#eee3cf",
  concrete: "#c4c0b8", glass: "#8fb0bf", metal: "#a3abb0", steel: "#a3abb0", wood: "#8c6646", copper: "#7fae98", gold: "#e0b040", bronze: "#8a6d45",
  roof_tiles: "#b5603f", tile: "#b5603f", tiles: "#b5603f", slate: "#5f6872", lead: "#8b949a", zinc: "#99a2a6", eternit: "#8f8f8a", thatch: "#a58a58", tar_paper: "#77736e", grass: "#87a35f",
};
/** Colours in the map are written by hand and often raw: this brings them to the palette of the model. */
function paint(...tries: (string | undefined)[]) {
  for (const raw of tries) {
    if (!raw) continue;
    const t = raw.toLowerCase().trim().split(";")[0];
    const c = new Color();
    if (MATERIAL[t]) return MATERIAL[t];
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(t)) c.set(t);
    else if (t in Color.NAMES) c.setHex(Color.NAMES[t as keyof typeof Color.NAMES]);
    else continue;
    const hsl = c.getHSL({ h: 0, s: 0, l: 0 }, "srgb");
    // Blue is how the map says glass.
    const blue = hsl.h > 0.5 && hsl.h < 0.72, green = hsl.h > 0.2 && hsl.h <= 0.5, red = hsl.h < 0.07 || hsl.h > 0.93;
    c.setHSL(hsl.h, Math.min(hsl.s, blue ? 0.32 : green ? 0.36 : red ? 0.5 : 0.68), Math.min(0.94, Math.max(red && hsl.s > 0.5 ? 0.46 : 0.2, hsl.l)), "srgb").lerp(new Color("#d8c9ae"), 0.08);
    return `#${c.getHexString()}`;
  }
  return "";
}

const SACRED = /church|cathedral|chapel|mosque|temple|monastery|shrine|synagogue|basilica|religious|abbey|convent|minster/;
const OLD = /castle|fort|tower|ruins|monument|gate|wall|tomb|mausoleum|pagoda|bridge|amphitheatre|triumphal|obelisk|citadel|lighthouse|statue|palace_ruins/;
export const kindOf = (t: Record<string, string>) => {
  const all = [t.building, t["building:part"], t.amenity, t.historic, t.man_made, t.tourism, t["tower:type"], t.religion && "religious", t["name:en"], t.name].join(" ").toLowerCase();
  return SACRED.test(all) ? "sacred" : OLD.test(all) ? "old" : "plain";
};
/** Height for the monuments that have none in the map. */
function usual(t: Record<string, string>, footprint: number) {
  const all = `${t.building} ${t.historic} ${t.man_made} ${t.name ?? ""} ${t["name:en"] ?? ""}`.toLowerCase();
  const size = Math.sqrt(footprint);
  if (/tower|minaret|campan|torre/.test(all) && size < 20) return Math.max(18, size * 3.2);
  if (/ruins|archaeolog/.test(all)) return 3.5;
  if (/cathedral|basilica/.test(all)) return Math.min(30, 12 + size * 0.25);
  if (/church|mosque|temple|chapel|synagogue|monastery/.test(all)) return Math.min(20, 6 + size * 0.25);
  if (/castle|palace|fort|gate/.test(all)) return Math.min(18, 8 + size * 0.12);
  return Math.min(16, 5 + size * 0.2);
}

/** Longest direction of a ring, and its extent along (s) and across (d) it. */
function axis(ring: P2[]) {
  let best = { ux: 1, uz: 0, s0: 0, s1: 0, d0: 0, d1: 0, size: Infinity };
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.3) return;
    const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
    const s = ring.map(([x, z]) => x * ux + z * uz), d = ring.map(([x, z]) => -x * uz + z * ux);
    const [s0, s1, d0, d1] = [Math.min(...s), Math.max(...s), Math.min(...d), Math.max(...d)];
    if ((s1 - s0) * (d1 - d0) < best.size - 0.01) best = { ux, uz, s0, s1, d0, d1, size: (s1 - s0) * (d1 - d0) };
  });
  return best.s1 - best.s0 >= best.d1 - best.d0 ? best : { ...best, ux: -best.uz, uz: best.ux, s0: best.d0, s1: best.d1, d0: -best.s1, d1: -best.s0 };
}
/** The part of a ring where f, which is linear, is not negative. */
function keep(ring: P2[], f: (p: P2) => number) {
  const out: P2[] = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if (fa >= 0 !== fb >= 0) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  });
  return out;
}
const convex = (r: P2[]) => r.every((a, i) => { const b = r[(i + 1) % r.length], c = r[(i + 2) % r.length]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > -0.3; });

type Around = { tall: boolean; warm: boolean; covered?: (p: P2, y: number) => boolean; parent?: Building; hero?: boolean };

/** Draws one building or part. Returns false when there is nothing to draw. */
export function draw(m: Model, b: Building, around: Around): boolean {
  // Detached roofs in one multipolygon have separate axes and ridge lines.
  if (b.polygons.length > 1 && b.tags["roof:shape"] && b.tags["roof:shape"] !== "flat") {
    let drawn = false;
    for (const polygon of b.polygons) if (draw(m, { ...b, polygons: [polygon] }, around)) drawn = true;
    return drawn;
  }
  const { tall, warm, covered, parent, hero } = around;
  const t = b.tags, up = parent?.tags ?? {};
  const kind = kindOf({ ...t, "name:en": t["name:en"] ?? up["name:en"], building: t.building ?? up.building ?? "", name: `${t.name ?? ""} ${up.name ?? ""}`, religion: t.religion ?? up.religion, historic: t.historic ?? up.historic });
  const footprint = b.polygons.reduce((s, p) => s + Math.abs(area(p.outer)), 0);
  const levels = metres(t["building:levels"]), roofLevels = metres(t["roof:levels"]) ?? 0;
  const base = metres(t.min_height) ?? (metres(t["building:min_level"]) ?? 0) * 3.4;
  const known = metres(t.height) ?? (levels ? (levels + roofLevels * 0.7) * 3.4 : undefined);
  const top = known ?? (hero || parent ? base + usual({ ...up, ...t, building: t.building ?? up.building ?? "" }, footprint) : undefined);
  if (top === undefined || top - base < 0.2) return false;

  let shape = (t["roof:shape"] ?? "").toLowerCase().replace("half_hipped", "half-hipped");
  const { outer: first } = b.polygons[0], box = axis(first), wide = box.d1 - box.d0, long = box.s1 - box.s0;
  const boxy = Math.abs(area(first)) > 0.86 * wide * long;
  // A circular drum above a mosque, distinct from its slender minarets.
  const mosque = up.building === "mosque";
  if (!shape && mosque && first.length >= 8 && wide > 8 && wide > long * 0.9 && top > 25) shape = "dome";
  if (shape === "spherical") shape = "dome";
  if (!shape) shape = hero && !t["building:part"] && boxy && wide < 34 && top < 32 && kind !== "old" && t.building !== "mosque" ? (kind === "sacred" ? "gabled" : "hipped") : "flat";
  const body = top - base;
  const wall = paint(t["building:colour"], t["building:color"], t["building:facade:colour"], t["building:material"], t["building:facade:material"], up["building:colour"], up["building:material"])
    || (kind === "sacred" ? "#dccdb0" : kind === "old" ? "#cdbb98" : "#e2d6c2");
  const pitched = shape !== "flat";
  const domed = /dome|onion|round|cone/.test(shape);
  const roof = paint(t["roof:colour"], t["roof:color"], t["roof:material"], up["roof:colour"], up["roof:material"])
    || (!pitched ? `#${new Color(wall).lerp(new Color("#a9a29a"), 0.35).getHexString()}` : domed ? "#8fa3a0" : warm ? "#b5674a" : "#66707a");
  let rise = metres(t["roof:height"]) ?? (roofLevels && pitched ? roofLevels * 3 : undefined);
  const lean = metres(t["roof:angle"]);
  rise ??= lean ? Math.tan((lean * Math.PI) / 180) * (wide / 2)
    : /dome/.test(shape) ? Math.min(wide / 2, body)
    : /onion/.test(shape) ? Math.min(wide * 1.1, body)
    : /pyramid|cone|spire/.test(shape) ? Math.min(wide * (wide < 12 && top > 18 ? 1.6 : 0.5), body * 0.7)
    : /skillion/.test(shape) ? Math.min(wide * 0.3, body * 0.4) : Math.min(wide * 0.42, body * 0.5, 14);
  // A profile needs a single uninterrupted span. Do not cut the top
  // off unsupported roofs, or cover courtyards with a dome.
  const profileRoof = /^(gabled|half-hipped|cross_gabled|pitched|gambrel|saltbox|butterfly|sawtooth|round|skillion|lean_to|shed)$/;
  // A small concentric opening is an oculus, not a courtyard. Stop the
  // dome short of its apex and leave a lip around the opening.
  const [hole] = b.polygons[0].holes;
  const eye = shape === "dome" && b.polygons[0].holes.length === 1 && inside(centre(first), hole)
    ? Math.sqrt(Math.abs(area(hole) / area(first))) : 0;
  const oculus = eye > 0 && eye < 0.4;
  if (oculus) rise = Math.min(rise, wide / 2);
  if (!pitched || (hole && !oculus) ||
      !(profileRoof.test(shape) || /dome|onion|pyramid|cone|spire|hipped|mansard/.test(shape))) rise = 0;
  rise = Math.max(0, Math.min(rise, body));
  const eaves = top - rise;

  // Offices and homes get rows of windows from the page; temples get tall panes of their own.
  const panes = kind === "sacred" && body > 6 && tall;
  const rows = (kind === "plain" || (kind === "old" && (levels ?? 0) >= 15)) && body > 5 && (t["building:colour"] !== "glass");
  const skin = rows ? wall + WINDOWS : wall;

  const { ux, uz, s0, s1, d0, d1 } = box;
  const across = ([x, z]: P2) => -x * uz + z * ux, along = ([x, z]: P2) => x * ux + z * uz;
  const orient = t["roof:orientation"] === "across";
  const [side, lo, hi] = orient ? [along, s0, s1] : [across, d0, d1];
  const mid = (lo + hi) / 2, half = (hi - lo) / 2 || 1;

  for (const { outer, holes } of b.polygons) {
    /** Heights over the eaves at the stops of a profile that runs from one side of the roof to the other. */
    let profile: [number, number][] | undefined;
    if (!rise) profile = undefined;
    else if (/^(gabled|half-hipped|cross_gabled|pitched)$/.test(shape)) profile = [[-1, 0], [0, 1], [1, 0]];
    else if (shape === "gambrel") profile = [[-1, 0], [-0.62, 0.62], [0, 1], [0.62, 0.62], [1, 0]];
    else if (shape === "saltbox") profile = [[-1, 0], [-0.3, 1], [1, 0]];
    else if (/butterfly/.test(shape)) profile = [[-1, 1], [0, 0], [1, 1]];
    else if (/sawtooth/.test(shape)) profile = [[-1, 0], [-0.5, 1], [-0.49, 0], [0, 1], [0.01, 0], [0.5, 1], [0.51, 0], [1, 1]];
    else if (shape === "round") profile = Array.from({ length: 9 }, (_, i): [number, number] => { const v = -Math.cos((i / 8) * Math.PI); return [v, Math.sqrt(Math.max(0, 1 - v * v))]; });
    else if (/skillion|lean_to|shed/.test(shape)) profile = [[-1, 0], [1, 1]];

    let f = (p: P2) => (side(p) - mid) / half;
    if (/skillion|lean_to|shed/.test(shape)) {
      // roof:direction is the compass bearing towards which the roof goes down.
      const compass = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
      const raw = t["roof:direction"] ?? "", named = compass.indexOf(raw.toUpperCase());
      const bearing = ((named >= 0 ? named * 22.5 : parseFloat(raw)) * Math.PI) / 180;
      if (Number.isFinite(bearing)) {
        const v = outer.map(([x, z]) => -(x * Math.sin(bearing) - z * Math.cos(bearing))), a = Math.min(...v), c = Math.max(...v);
        f = ([x, z]) => ((-(x * Math.sin(bearing) - z * Math.cos(bearing)) - a) / (c - a || 1)) * 2 - 1;
      }
    }
    const height = (p: P2) => {
      if (!profile) return eaves;
      const v = Math.min(1, Math.max(-1, f(p))), i = Math.max(1, profile.findIndex(([at]) => at >= v - 1e-9)), [a, ya] = profile[i - 1], [c, yc] = profile[i];
      return eaves + rise! * (ya + ((yc - ya) * (v - a)) / (c - a || 1));
    };

    for (const ring of [outer, ...holes]) {
      ring.forEach((a, i) => {
        const c = ring[(i + 1) % ring.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]);
        // The wall breaks where the roof does.
        const stops = [0, 1];
        if (profile) { const fa = f(a), fc = f(c); for (const [at] of profile) { const v = (at - fa) / (fc - fa); if (v > 0.001 && v < 0.999) stops.push(v); } }
        stops.sort((p, q) => p - q);
        const spot = (v: number): P2 => [a[0] + (c[0] - a[0]) * v, a[1] + (c[1] - a[1]) * v];
        m.color(skin);
        for (let k = 1; k < stops.length; k++) {
          const p = spot(stops[k - 1]), q = spot(stops[k]);
          m.quad([p[0], base, p[1]], [p[0], height(p), p[1]], [q[0], height(q), q[1]], [q[0], base, q[1]]);
        }
        const low = base, high = eaves;
        if (panes && l > 3.4 && high - low > 5) {
          const n = Math.max(1, Math.floor(l / 6)), out: P2 = [(c[1] - a[1]) / l, (a[0] - c[0]) / l];
          const h = Math.min(9, (high - low) * 0.5), w = Math.min(1.7, h * 0.24, (l / n) * 0.4), sill = low + (high - low) * 0.26;
          for (let k = 0; k < n; k++) {
            const o = spot((k + 0.5) / n), probe: P2 = [o[0] + out[0] * 0.7, o[1] + out[1] * 0.7];
            if (covered?.(probe, sill + h / 2)) continue;
            const at = (s: number, y: number): [number, number, number] => [o[0] + ((c[0] - a[0]) / l) * s + out[0] * 0.08, y, o[1] + ((c[1] - a[1]) / l) * s + out[1] * 0.08];
            const spring = sill + h - w * 0.9;
            m.color(GLASS);
            m.quad(at(-w / 2, sill), at(-w / 2, spring), at(w / 2, spring), at(w / 2, sill));
            m.tri(at(-w / 2, spring), at(0, sill + h), at(w / 2, spring));
          }
        }
      });
    }
    if (base > 0.5) { m.color(wall); m.flat(outer, base, holes, true); }
    m.color(roof);
    const c = centre(outer), scaled = (r: number): P2[] => outer.map(([x, z]) => [c[0] + (x - c[0]) * r, c[1] + (z - c[1]) * r]);
    const star = outer.every((a, i) => { const q = outer[(i + 1) % outer.length]; return (a[0] - c[0]) * (q[1] - c[1]) - (a[1] - c[1]) * (q[0] - c[0]) > -0.05; });
    if (!rise) m.flat(outer, top, holes);
    else if (profile && !holes.length) {
      for (let k = 1; k < profile.length; k++) {
        const [from] = profile[k - 1], [to] = profile[k];
        const strip = keep(keep(outer, (p) => f(p) - from + 1e-9), (p) => to - f(p) + 1e-9);
        if (strip.length > 2 && Math.abs(area(strip)) > 0.01) m.slope(simple(strip, 0.001), height);
      }
    } else if (/dome|onion/.test(shape) && star) {
      const curve: [number, number][] = /onion/.test(shape)
        ? [[1, 0], [1.12, 0.12], [1.14, 0.25], [1, 0.4], [0.72, 0.55], [0.4, 0.69], [0.16, 0.82], [0, 1]]
        : [[1, 0], [0.966, 0.259], [0.866, 0.5], [0.707, 0.707], [0.5, 0.866], [0.259, 0.966], [0, 1]];
      const bands = curve.filter(([r]) => !oculus || r > eye).map(([r, h]) => ({ ring: scaled(r), y: eaves + rise! * h }));
      if (oculus) {
        const ring = scaled(eye);
        bands.push({ ring, y: top });
        m.color(wall).loft([{ ring: [...ring].reverse(), y: top }, { ring: [...ring].reverse(), y: eaves }], { top: false });
        m.color(roof);
      }
      m.loft(bands, { top: false });
    } else if (/pyramid|cone|spire/.test(shape) && star || (/hipped/.test(shape) && star && wide > 0.92 * long)) {
      m.loft([{ ring: outer, y: eaves }, { ring: scaled(0), y: top }], { top: false });
    } else if (/hipped|mansard|side_hipped/.test(shape) && convex(outer) && !holes.length) {
      // Each side of the ring owns the points that are nearer to it than to any other.
      const sides = outer.map((a, i) => {
        const q = outer[(i + 1) % outer.length], l = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1;
        return ([x, z]: P2) => ((q[0] - a[0]) * (z - a[1]) - (q[1] - a[1]) * (x - a[0])) / l;
      });
      const steep = shape === "mansard" ? 0.28 : 1, reach = (wide / 2) * steep;
      sides.forEach((mine, i) => {
        let zone = keep(outer, (p) => reach - mine(p));
        sides.forEach((other, k) => { if (k !== i && zone.length > 2) zone = keep(zone, (p) => other(p) - mine(p) + 1e-7); });
        if (zone.length > 2 && Math.abs(area(zone)) > 0.01) m.slope(simple(zone, 0.001), (p) => eaves + rise! * Math.min(1, Math.max(0, mine(p) / reach)));
      });
      if (steep < 1) { let flat = outer; for (const s of sides) flat = keep(flat, (p) => s(p) - reach); if (flat.length > 2) m.flat(simple(flat, 0.001), top); }
    } else {
      // A concave outline cannot be lofted to its centre without folding.
      m.color(wall);
      m.loft([{ ring: outer, y: eaves }, { ring: outer, y: top }], { top: false });
      m.color(roof).flat(outer, top, holes);
    }
  }
  return true;
}

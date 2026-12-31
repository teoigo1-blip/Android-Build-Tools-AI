import type { CityData, Pt, Shape } from "./tiles";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Points in metres along and across a ground, from its middle. */
type Draw = (pts: Pt[]) => void;

/** A part of a circle, as a line: the canvas of the share card has no arcs. */
const arc = ([x, y]: Pt, r: number, from = 0, to = Math.PI * 2): Pt[] =>
  Array.from({ length: 17 }, (_, i) => [x + r * Math.cos(from + ((to - from) * i) / 16), y + r * Math.sin(from + ((to - from) * i) / 16)]);
const box = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];

/** The lines of each sport, for a ground of `l` by `w` metres. */
const SPORTS: Record<string, (line: Draw, l: number, w: number) => void> = {
  soccer(line, l, w) {
    const x = l / 2 - 1, y = w / 2 - 1;
    line(box(-x, -y, x, y));
    line([[0, -y], [0, y]]);
    line(arc([0, 0], Math.min(9, w * 0.14)));
    for (const s of [-1, 1]) line(box(s * x, -w * 0.29, s * (x - l * 0.16), w * 0.29));
  },
  basketball(line, l, w) {
    const x = Math.min(l / 2 - 0.4, 14), y = Math.min(w / 2 - 0.4, 7.5);
    line(box(-x, -y, x, y));
    line([[0, -y], [0, y]]);
    line(arc([0, 0], 1.8));
    for (const s of [-1, 1]) {
      line(box(s * x, -2.45, s * (x - 5.8), 2.45));
      line(arc([s * (x - 1.6), 0], Math.min(6.7, y - 0.5), Math.PI / 2 + (s > 0 ? 0 : Math.PI), (Math.PI * 3) / 2 + (s > 0 ? 0 : Math.PI)));
    }
  },
  tennis(line, l, w) {
    // Courts side by side share one ground.
    const courts = Math.max(1, Math.floor(w / 15));
    const x = Math.min(l / 2 - 0.5, 11.9), y = Math.min(w / courts / 2 - 0.5, 5.5);
    for (let i = 0; i < courts; i++) {
      const at = (i - (courts - 1) / 2) * (w / courts);
      line(box(-x, at - y, x, at + y));
      line([[0, at - y], [0, at + y]]);
      for (const s of [-1, 1]) {
        line([[-x, at + s * y * 0.75], [x, at + s * y * 0.75]]);
        line([[s * x * 0.54, at - y * 0.75], [s * x * 0.54, at + y * 0.75]]);
      }
      line([[-x * 0.54, at], [x * 0.54, at]]);
    }
  },
  padel(line, l, w) {
    const courts = Math.max(1, Math.floor(w / 10));
    const x = Math.min(l / 2 - 0.3, 10), y = Math.min(w / courts / 2 - 0.3, 5);
    for (let i = 0; i < courts; i++) {
      const at = (i - (courts - 1) / 2) * (w / courts);
      line(box(-x, at - y, x, at + y));
      line([[0, at - y], [0, at + y]]);
      line([[-x * 0.7, at], [x * 0.7, at]]);
      for (const s of [-1, 1]) line([[s * x * 0.7, at - y], [s * x * 0.7, at + y]]);
    }
  },
};
export const SPORT = new Set(Object.keys(SPORTS));

/** The rectangle around a ground, along its longest way. Nothing if the ground is far from one. */
function frame(ring: Pt[]) {
  let best: { cx: number; cz: number; dx: number; dz: number; l: number; w: number } | undefined;
  let area = 0;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    area += (a[0] * b[1] - b[0] * a[1]) / 2;
    if (length < 1) return;
    let dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
    const along = ring.map(([x, z]) => x * dx + z * dz), across = ring.map(([x, z]) => z * dx - x * dz);
    let l = Math.max(...along) - Math.min(...along), w = Math.max(...across) - Math.min(...across);
    if (best && l * w >= best.l * best.w) return;
    const u = (Math.max(...along) + Math.min(...along)) / 2, v = (Math.max(...across) + Math.min(...across)) / 2;
    const cx = u * dx - v * dz, cz = u * dz + v * dx;
    if (w > l) [l, w, dx, dz] = [w, l, -dz, dx];
    best = { cx, cz, dx, dz, l, w };
  });
  return best && Math.abs(area) > best.l * best.w * 0.8 ? best : undefined;
}

/** The sport of each pitch, from the points of the map that name it. */
export function nameSports(ground: Shape[], points: { sport: string; at: Pt }[], inside: (p: Pt, ring: Pt[]) => boolean) {
  for (const shape of ground) {
    if (shape.kind === "pitch") shape.sport = points.find(({ at }) => inside(at, shape.rings[0]))?.sport;
  }
}

export function paintPitches(ctx: Ctx, { ground }: CityData, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.35;
  ctx.lineCap = "butt";
  ctx.setLineDash([]);
  for (const { sport, rings } of ground) {
    const at = sport ? frame(rings[0]) : undefined;
    if (!at || at.l < 14 || at.w < 7) continue;
    const { cx, cz, dx, dz, l, w } = at;
    SPORTS[sport!]((pts) => {
      ctx.beginPath();
      for (const [u, v] of pts) ctx.lineTo(cx + u * dx - v * dz, cz + u * dz + v * dx);
      ctx.stroke();
    }, l, w);
  }
}

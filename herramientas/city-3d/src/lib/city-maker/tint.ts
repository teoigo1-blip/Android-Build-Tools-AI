import { Color } from "three";
import { GLASS } from "./landmarks";
import type { Look } from "./looks";

/** Turns a tag into its colour (linear) under a look. */
export function buildingTint(look: Look) {
  const walls = look.walls.map((c) => new Color(c)), roof = new Color(look.roof), c = new Color();
  return (tag: number) => {
    if (tag < 6) return c.copy(walls[tag]);
    // Roofs keep some of the colour of their walls, so that blocks do not melt together. Tiles keep less.
    const some = (tag * 53) % 1, share = look.snow ? 0.88 + some * 0.12 : tag < 7 ? 0.12 + some * 0.5 : 0.55 + some * 0.4;
    return c.copy(walls[Math.floor((tag - (tag < 7 ? 6 : 7)) * 997) % 6]).lerp(roof, share);
  };
}

/** The colour of a face (linear) under a look. `up` is how much it looks at the sky, from -1 to 1. */
export function landmarkTint(look: Look, colors: string[]) {
  const own = colors.map((c) => new Color(c === GLASS ? look.glass : c)), snow = new Color(look.roof), c = new Color();
  const grey = (v: Color) => Math.sqrt(0.2126 * v.r + 0.7152 * v.g + 0.0722 * v.b);
  const pale = new Color("#e3ecff"), deep = new Color(look.zones.homes);
  return (tag: number, up: number) => {
    const color = own[tag];
    if (look.trace) return colors[tag] === GLASS ? c.copy(color) : c.copy(deep).lerp(pale, 0.35 + grey(color) * 0.65);
    // Recesses under cornices and arches catch less of the sky.
    c.copy(color).multiplyScalar(look.monuments.shade * (1 + 0.24 * Math.min(0, up)));
    // Snow lies on what is flat enough, and slides off spires.
    if (look.snow && colors[tag] !== GLASS) c.lerp(snow, Math.min(1, Math.max(0, (up - 0.35) / 0.3)) * 0.9);
    return c;
  };
}

/** The colour (linear) of a prop by its tag: the bridges and the boats. */
export function propTint(look: Look) {
  const stone = new Color(look.pavement).lerp(new Color(look.soil), 0.3);
  // Snow covers whatever is flat.
  const coping = new Color(look.snow ? look.roof : look.pavement);
  const white = new Color(look.walls[0]).lerp(new Color("#ffffff"), 0.5);
  // A drawing has one ink: boats differ by their tone alone.
  const hulls = look.trace ? look.walls.slice(1, 4) : [look.walls[0], look.soil, look.roof];
  const cover = look.snow || look.trace ? new Color(look.roof) : new Color(look.plinth).lerp(white, 0.3);
  const planks = look.snow ? new Color(look.roof) : new Color(look.sand);
  const colors = [stone, coping, ...hulls.map((h) => new Color(h)), planks, white, cover];
  return (tag: number) => colors[tag];
}

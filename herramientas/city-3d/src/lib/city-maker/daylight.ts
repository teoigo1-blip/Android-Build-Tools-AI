import { Color, MathUtils } from "three";
import { LOOK, type Look } from "./looks";

// A stylised solar day, starting at noon. Keep the daytime ground texture
// throughout playback so the map and its geometry only need painting once.
export function daylight(progress: number): Look {
  const hours = progress * 24;
  const distance = Math.min(hours, 24 - hours);
  const dusk = distance > 6;
  const a = dusk ? LOOK.sunset : LOOK.day;
  const b = dusk ? LOOK.night : LOOK.sunset;
  const t = dusk ? MathUtils.smoothstep(distance, 6, 9) : MathUtils.smoothstep(distance, 1, 6);
  const mix = (x: number, y: number) => MathUtils.lerp(x, y, t);
  const color = (x: string, y: string) => "#" + new Color(x).lerp(new Color(y), t).getHexString();
  return {
    ...LOOK.day,
    sky: color(a.sky, b.sky),
    ink: distance > 7.8 ? LOOK.night.ink : LOOK.day.ink,
    glass: color(a.glass, b.glass),
    shallow: color(a.shallow, b.shallow),
    sheen: color(a.sheen, b.sheen),
    lit: mix(a.lit, b.lit),
    glow: mix(a.glow, b.glow),
    street: {
      color: color(a.street?.color ?? LOOK.sunset.street!.color, b.street!.color),
      power: mix(a.street?.power ?? 0, b.street!.power),
    },
    monuments: { shade: 1, flood: mix(a.monuments.flood, b.monuments.flood) },
    table: {
      pool: color(a.table.pool, b.table.pool),
      shadow: color(a.table.shadow, b.table.shadow),
      dark: mix(a.table.dark, b.table.dark),
    },
    sun: {
      color: color(a.sun.color, b.sun.color),
      power: mix(a.sun.power, b.sun.power),
      height: mix(a.sun.height, b.sun.height),
      azimuth: LOOK.day.sun.azimuth + progress * 360,
    },
    ambient: {
      sky: color(a.ambient.sky, b.ambient.sky),
      ground: color(a.ambient.ground, b.ambient.ground),
      power: mix(a.ambient.power, b.ambient.power),
    },
  };
}

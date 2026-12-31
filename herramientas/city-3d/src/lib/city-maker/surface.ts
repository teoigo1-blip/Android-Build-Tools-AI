import { MathUtils, PlaneGeometry } from "three";
import type { CityData } from "./tiles";

/** The same north-to-south grid, triangle diagonals and smooth normals in WebGL and link previews. */
export function surfaceOf({ size, terrain }: Pick<CityData, "size" | "terrain">) {
  const segments = terrain?.segments ?? 1;
  const ground = new PlaneGeometry(size, size, segments, segments).rotateX(-Math.PI / 2);
  terrain?.heights.forEach((y, i) => ground.attributes.position.setY(i, y));
  ground.computeVertexNormals();
  return ground;
}

/** Snow gathers on gentle slopes and leaves steep rock exposed. */
export function exposedRock(up: number, snow?: number) {
  return (snow ? 1 : 0.38) * (1 - MathUtils.smoothstep(up, 0.45, 0.97));
}

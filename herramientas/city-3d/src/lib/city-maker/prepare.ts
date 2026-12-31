import { banksOf, levelWater } from "./banks";
import { seatLandmarks } from "./terrain";
import { buildingMesh } from "./buildings";
import { plantTrees } from "./ground";
import { landmarkMesh } from "./landmarks";
import { propsMesh } from "./props";
import { atOnce, shadeOf } from "./shade";
import type { Download } from "./source";
import { decodeCity, type CityData } from "./tiles";
import type { Terrain } from "./elevation";

export function applyTerrain(city: CityData, terrain: Terrain) {
  city.terrain = terrain;
  levelWater(city, terrain);
  seatLandmarks(city);
}

export function measureCity(city: CityData, meshes: { position: Float32Array }[]) {
  if (!city.terrain) return;
  city.tallest = city.terrain.relief;
  for (const { position } of meshes) {
    for (let i = 1; i < position.length; i += 3) city.tallest = Math.max(city.tallest, position[i]);
  }
}

export async function prepare(data: Download, maxTrees: number, signal?: AbortSignal) {
  const city = await decodeCity(data, signal);
  if (data.terrain) applyTerrain(city, data.terrain);
  const shell = buildingMesh(city), marks = landmarkMesh(city.landmarks), props = propsMesh(city);
  measureCity(city, [shell, marks]);
  let trees: ReturnType<typeof plantTrees> | undefined;
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(1, 1);
    if (canvas.getContext("2d", { willReadFrequently: true })) trees = plantTrees(city, maxTrees, canvas);
  }
  // The page works out what is missing here.
  const banks = banksOf(city);
  const shade = trees && atOnce(shadeOf(city, [shell, marks], trees, banks.crust.position));
  return { city, shell, marks, banks, trees, shade, ...props };
}

export type Model = Awaited<ReturnType<typeof prepare>>;

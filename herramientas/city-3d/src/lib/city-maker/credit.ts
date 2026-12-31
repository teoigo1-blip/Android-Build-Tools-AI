import type { CityData } from "./tiles";

/** Who made the data of a city, for its pictures and files. `more` goes after the map. */
export function creditOf({ terrain, surveyed }: Pick<CityData, "terrain" | "surveyed">, more: string[] = []) {
  return ["© OpenStreetMap contributors", "Overture Maps Foundation", ...more, surveyed && "EUBUCCO", terrain?.credit].filter(Boolean).join(", ");
}

import { buildBoat } from "./boats";
import { buildBridges } from "./bridges";
import { WATER, waterAt } from "./buildings";
import { BANK, elevationOf } from "./terrain";
import { mesher } from "./mesh";
import type { CityData } from "./tiles";

/**
 * What stands on the map besides buildings, in two meshes: `deck` wears the paint of the ground
 * and `props` has tags of its own. The page and the share card both build them here.
 */
export function propsMesh(city: CityData) {
  const props = mesher(), top = mesher();
  buildBridges(city.decks, props, top, waterAt(city));
  const getElevation = elevationOf(city);
  if (city.terrain) {
    // Bridge spans already have a cross-section every four metres.
    for (const mesh of [props, top]) mesh.drape(getElevation);
  }
  for (const boat of city.boats.moored) {
    if (city.terrain) props.setElevation(getElevation(boat.x, boat.z) - BANK - WATER);
    buildBoat(props, boat);
  }
  const deck = top.data();
  deck.uvs.forEach((_, i) => {
    const k = i >> 1;
    deck.uvs[i] = i % 2 ? 0.5 - deck.position[k * 3 + 2] / city.size : deck.position[k * 3] / city.size + 0.5;
  });
  return { props: props.data(), deck };
}

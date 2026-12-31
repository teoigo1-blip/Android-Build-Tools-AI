import type { Model, P2 } from "./model";

/** A monument made by hand. The name of its file is its ID in LANDMARKS.md. Its origin is `lat`, `lon`; x goes east, y up and z south, in metres. */
export type Monument = {
  lat: number; lon: number;
  /** Side of the square that suits it: 250, 400, 600, 1000 or 1600. */
  size?: 250 | 400 | 600 | 1000 | 1600;
  /** Outlines on the ground. Buildings of the map under them are taken away. */
  mask: P2[][];
  /** Bridges and walls that may stick out of the model, and are then cut at its edge. */
  long?: boolean;
  /** Where its front looks, in degrees clockwise from north: 90 is east. The page opens on that side. South-east without it. */
  face?: number;
  build: (m: Model) => void;
  /**
   * More pieces, for a place with several buildings. On a slope each piece stands at its own height, and a
   * `long` one, such as a wall, follows the ground. One that does not fit in the square gives way to the map.
   */
  more?: Pick<Monument, "mask" | "long" | "build">[];
};
export const monument = (m: Monument) => m;

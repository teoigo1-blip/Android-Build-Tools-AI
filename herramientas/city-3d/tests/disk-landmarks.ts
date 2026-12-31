import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { project } from "../src/lib/city-maker/area";
import type { LandmarkSource } from "../src/lib/city-maker/landmarks";
import { readRows } from "../tools/landmarks/places";

/** The landmarks chosen by hand, from their files: the tests run before the database is made. */
export const diskLandmarks: LandmarkSource = {
  near: async (area) => readRows().flatMap(([id, , , , lat, lon, size, drawn]) => {
    const far = Math.max(...project(area, { lat, lon }).map(Math.abs));
    return drawn && far <= area.size / 2 + size ? [[id, lat, lon, size]] : [];
  }),
  model: async (id) => new Uint8Array(gunzipSync(await readFile(`public/projects/landmarks/${id}.bin`))),
};

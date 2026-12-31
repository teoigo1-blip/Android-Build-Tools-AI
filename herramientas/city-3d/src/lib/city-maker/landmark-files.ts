import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { catalogue } from "./catalogue";
import type { LandmarkSource } from "./landmarks";

/** `bun run landmarks` makes it, and so do `dev` and `build`. */
async function open() {
  const { DatabaseSync } = await import("node:sqlite");
  return catalogue(new DatabaseSync(join(process.cwd(), "build/landmarks.sqlite"), { readOnly: true }) as unknown as Parameters<typeof catalogue>[0]);
}
let opened: ReturnType<typeof open> | undefined;
export const landmarkCatalogue = () => opened ??= open();

/** Monuments for the share cards: this server does not know its own address. */
export const serverLandmarks: LandmarkSource = {
  near: async (area) => (await landmarkCatalogue()).near(area),
  async model(id) {
    const data = (await landmarkCatalogue()).model(id);
    if (!data) throw new Error(`No model of ${id}`);
    return new Uint8Array(gunzipSync(data));
  },
};

/** The page and the card use the same local edition of example tiles. */
export async function tileFile(x: number, y: number, signal: AbortSignal) {
  return new Uint8Array(await readFile(join(process.cwd(), "public/projects/tiles", `${x}-${y}.pbf`), { signal }));
}

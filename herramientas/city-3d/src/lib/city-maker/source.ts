import type { Terrain } from "./elevation";
import type { HeightTile } from "./heights";
import { CITY_RESOURCES } from "@/lib/city-path";
import { EXAMPLES, mercator, worldSide, type Area } from "./area";
import { loadLandmarks, type LandmarkSource } from "./landmarks";
import { fetchWithin, ResponseError } from "./request";

/**
 * Map data comes from OpenFreeMap: OpenStreetMap as vector tiles, free, without keys and
 * behind a CDN. The browser asks for it directly, so this server does no work per city.
 */
export const SOURCE = "https://tiles.openfreemap.org/planet";
const WAIT = 8000;

/** Spread retries after an outage, and respect rate limits. */
async function backoff(error: unknown) {
  if (error instanceof ResponseError && error.status === 429) throw error;
  await new Promise((resolve) => setTimeout(resolve, 200 + Math.random() * 200));
}

/** The server also follows this address, so an answer that has been tampered with must not send it elsewhere. */
function readTemplate(bytes: Uint8Array) {
  const url: unknown = JSON.parse(new TextDecoder().decode(bytes)).tiles?.[0];
  if (typeof url !== "string" || !url.startsWith(`${new URL(SOURCE).origin}/`)) throw new Error("Unexpected address of the tiles");
  return url;
}

let template: Promise<string> | undefined;
/** The address of the tiles changes with every edition of the map. */
function tileUrl() {
  // All tiles share the retry too.
  template ??= fetchWithin(SOURCE, 3500)
    .catch(async (error) => {
      await backoff(error);
      return fetchWithin(SOURCE, 3500);
    })
    .then(readTemplate)
    .catch((error) => {
      template = undefined;
      throw error;
    });
  return template;
}

type Place = Pick<Area, "lat" | "lon" | "size">;
export type ReadTile = (x: number, y: number, signal: AbortSignal) => Promise<Uint8Array<ArrayBuffer>>;
const localTile: ReadTile = (x, y, signal) => fetchWithin(`${CITY_RESOURCES}/tiles/${x}-${y}.pbf`, 3500, signal);

/** Its tiles weigh more than those of all the others, and the network of the map is closer to Japan than this server. */
const FAR = "Tokyo";
/** The local tiles cover up to 1 km. */
export function hasTiles({ lat, lon, size }: Place) {
  return size <= 1000 && EXAMPLES.some((spot) => spot.name !== FAR && Math.abs(spot.lat - lat) <= 0.00005 && Math.abs(spot.lon - lon) <= 0.00005);
}

async function tileBytes(x: number, y: number, local: ReadTile | undefined, signal: AbortSignal) {
  if (local) {
    try {
      return await local(x, y, signal);
    } catch {
      signal.throwIfAborted();
    }
  }
  const read = (url: string) => fetchWithin(url.replace("{z}", "14").replace("{x}", `${x}`).replace("{y}", `${y}`), WAIT, signal);
  const edition = tileUrl();
  const url = await edition;
  try {
    return await read(url);
  } catch (error) {
    signal.throwIfAborted();
    // Only a missing edition needs a new address. Another tile may have refreshed it.
    if (template === edition && error instanceof ResponseError && [404, 410].includes(error.status)) template = undefined;
    await backoff(error);
    signal.throwIfAborted();
    return read(await tileUrl());
  }
}

/** Changes with the landmarks, so that no cache on the way answers with those of the last release. */
const EDITION = process.env.LANDMARKS_EDITION ?? "";
/** The address of the list of monuments in a square. The page asks for the first one in advance. */
export const nearUrl = ({ lat, lon, size }: Place) => `${CITY_RESOURCES}/near?at=${lat.toFixed(5)},${lon.toFixed(5)}&size=${size}&v=${EDITION}`;

const webLandmarks: LandmarkSource = {
  near: async (area, signal) => JSON.parse(new TextDecoder().decode(await fetchWithin(nearUrl(area), 3500, signal))),
  async model(id, signal) {
    const bytes = await fetchWithin(`${CITY_RESOURCES}/landmarks/${id}.bin?v=${EDITION}`, 3500, signal);
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  },
};

export async function downloadCity({ lat, lon, size }: Area, signal: AbortSignal, source = webLandmarks, local = localTile) {
  const monuments = loadLandmarks({ lat, lon, size }, source, signal);
  const first = hasTiles({ lat, lon, size }) ? local : undefined;
  const n = 2 ** 14;
  const [cx, cy] = mercator({ lat, lon }).map((v) => v * n);
  const metres = worldSide(lat) / n;
  const half = size / 2;
  const reach = half / metres;

  const jobs: Promise<{ x: number; y: number; bytes: Uint8Array<ArrayBuffer> }>[] = [];
  for (let x = Math.floor(cx - reach); x <= Math.floor(cx + reach); x++) {
    for (let y = Math.max(0, Math.floor(cy - reach)); y <= Math.min(n - 1, Math.floor(cy + reach)); y++) {
      const wrapped = ((x % n) + n) % n;
      jobs.push(tileBytes(wrapped, y, first, signal).then((bytes) => ({ x, y, bytes })));
    }
  }

  const [tiles, sights] = await Promise.all([Promise.all(jobs), monuments]);
  return { lat, lon, size, cx, cy, metres, tiles, ...sights };
}
export type Download = Awaited<ReturnType<typeof downloadCity>> & { terrain?: Terrain; heights?: HeightTile[] };

import type { Area } from "@/lib/city-maker/area";
import { renderCard, renderNameCard } from "@/lib/city-maker/card";
import { tilePixels } from "@/lib/city-maker/card-ink";
import { fetchTerrain } from "@/lib/city-maker/elevation";
import { fetchHeights } from "@/lib/city-maker/heights";
import { applyTerrain } from "@/lib/city-maker/prepare";
import { parseCard } from "@/lib/city-maker/card-url";
import { serverLandmarks, tileFile } from "@/lib/city-maker/landmark-files";
import { loadCity } from "@/lib/city-maker/tiles";

/** Pictures kept in memory, at some 150 kB each. */
const KEPT = 200;
/** Cards that may wait for their turn. They are drawn one at a time. */
const WAITING = 30;
const TILES_MS = 5000;
/** X does not wait much longer for a picture. */
const PATIENCE_MS = 8000;

type Card = { jpg: Buffer; partial: boolean };
const done = new Map<string, Card>();
const working = new Map<string, Promise<Card>>();
const queue: (() => void)[] = [];
let busy = false;

function late(ms: number, what: string) {
  return new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error(`${what} took too long`)), ms).unref();
  });
}

async function draw(area: Area) {
  if (busy) {
    if (queue.length >= WAITING) throw new Error("Too many cards are waiting");
    // Whoever finishes hands its turn over, so `busy` stays true.
    await new Promise<void>((turn) => queue.push(turn));
  }
  busy = true;
  try {
    // The race also covers what the signal does not reach.
    const heights = fetchHeights(area, AbortSignal.timeout(TILES_MS)).catch(() => undefined);
    const [city, terrain, known] = await Promise.all([
      Promise.race([loadCity(area, AbortSignal.timeout(TILES_MS), serverLandmarks, tileFile, heights), late(TILES_MS, "Map data")]),
      fetchTerrain(area, 128, AbortSignal.timeout(TILES_MS), tilePixels).catch(() => undefined),
      heights,
    ]);
    if (terrain) applyTerrain(city, terrain);
    return { jpg: await renderCard(city, area), partial: !terrain || !known };
  } finally {
    const next = queue.shift();
    if (next) next();
    else busy = false;
  }
}

function card(file: string, area: Area): Promise<Card> {
  const ready = done.get(file);
  if (ready) {
    // Back to the end: the first one is always the least used.
    done.delete(file);
    done.set(file, ready);
    return Promise.resolve(ready);
  }
  const started = working.get(file);
  if (started) return started;
  const job = draw(area)
    .then((result) => {
      // Retry the elevation and the heights on a later visit instead of retaining a temporary outage for a month.
      if (result.partial) return result;
      done.set(file, result);
      if (done.size > KEPT) done.delete(done.keys().next().value!);
      return result;
    })
    .finally(() => working.delete(file));
  working.set(file, job);
  return job;
}

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const file = decode((await params).file);
  const area = parseCard(file);
  if (!area || new URL(request.url).search) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=3600" } });
  }
  try {
    const { jpg, partial } = await Promise.race([card(file, area), late(PATIENCE_MS, "The card")]);
    return picture(jpg, partial ? "public, max-age=60" : "public, max-age=86400, s-maxage=2592000");
  } catch (error) {
    console.error(`City card ${encodeURIComponent(file)}: ${error instanceof Error ? error.message : error}`);
  }
  // Social networks keep what they get under this address, redirects included: it can only show this place.
  try {
    return picture(await renderNameCard(area), "no-store");
  } catch (error) {
    console.error(`City name card ${encodeURIComponent(file)}: ${error instanceof Error ? error.message : error}`);
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
  }
}

function picture(jpg: Buffer, cache: string) {
  return new Response(new Uint8Array(jpg), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": `${jpg.length}`,
      "Cache-Control": cache,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function decode(file: string) {
  try {
    return decodeURIComponent(file);
  } catch {
    return file;
  }
}

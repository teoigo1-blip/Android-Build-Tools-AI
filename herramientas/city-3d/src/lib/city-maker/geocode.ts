import { mercator, onMap, project, worldSide } from "./area";
import { fromRows, type Landmark } from "./landmarks";
import { fetchWithin } from "./request";
import { CITY_RESOURCES } from "@/lib/city-path";
import { plain, matchLandmarks } from "./landmark-search";

/** Place search by Photon (komoot), on OpenStreetMap data. Meant for typing, unlike Nominatim. */
export type Hit = {
  id: string; name: string; detail: string; lat: number; lon: number;
  /** Side of the square in metres, when the place has a preferred view. */
  size?: number;
  /** Catalogued places either have a dedicated model or use the ordinary city scene. */
  model?: boolean;
};

type Feature = {
  geometry: { coordinates: [number, number] };
  properties: Record<"osm_type" | "type" | "name" | "city" | "county" | "state" | "country", string | undefined> & {
    osm_id: number;
  };
};

async function ask(path: string, wait: number, signal?: AbortSignal): Promise<Feature[]> {
  const bytes = await fetchWithin(`https://photon.komoot.io/${path}`, wait, signal);
  return JSON.parse(new TextDecoder().decode(bytes)).features;
}

/** Whether two places are closer than some kilometres. */
function near(a: Pick<Hit, "lat" | "lon">, b: Pick<Hit, "lat" | "lon">, km: number) {
  const [x, y] = project(a, b);
  return Math.hypot(x, y) < km * 1000;
}

/** The landmarks of the catalogue that have to do with a query. */
const results = new Map<string, Landmark[]>();
async function lookup(query: string, signal: AbortSignal) {
  const cached = results.get(query);
  if (cached) return cached;
  try {
    const bytes = await fetchWithin(`${CITY_RESOURCES}/places?q=${encodeURIComponent(query)}`, 3500, signal);
    const list = fromRows(JSON.parse(new TextDecoder().decode(bytes)));
    results.set(query, list);
    if (results.size > KEPT) results.delete(results.keys().next().value!);
    return list;
  } catch {
    signal.throwIfAborted();
    return [];
  }
}

/**
 * A city of the list, for when the search does not know its Spanish name: "Nueva York" only gives villages.
 * It is centred on the landmark with the least distance to the others, and needs three of them to be sure of the place.
 */
function cityOf(sights: Landmark[]): Hit | undefined {
  // Large cities can have hundreds of landmarks. Project each once and
  // score each possible centre once, outside the sort comparator.
  if (sights.length < 3) return;
  const points = sights.map(mercator);
  const [best] = sights.map((place, i) => {
    const [x, y] = points[i], scale = worldSide(place.lat);
    let count = 0, distance = 0;
    for (const [u, v] of points) {
      const dx = u - x;
      const metres = Math.hypot(dx - Math.round(dx), v - y) * scale;
      if (metres < 30000) {
        count++;
        distance += metres;
      }
    }
    return { place, count, distance };
  }).sort((a, b) => b.count - a.count || a.distance - b.distance);
  const middle = best.count > 2 ? best.place : undefined;
  return middle && { id: `city-${middle.id}`, name: middle.city, detail: "City", lat: middle.lat, lon: middle.lon };
}

/** Mix dedicated models with places best seen as part of the surrounding city. */
function cityHighlights(sights: Landmark[], home: Hit) {
  const close = sights.filter((l) => near(home, l, 30));
  const models = close.filter((l) => l.drawn), places = close.filter((l) => !l.drawn);
  return [...models.slice(0, 2), ...places.slice(0, 2), ...models.slice(2), ...places.slice(2)].slice(0, 4);
}

export async function searchPlaces(query: string, signal: AbortSignal): Promise<Hit[]> {
  signal.throwIfAborted();
  const control = new AbortController();
  const stop = () => control.abort();
  signal.addEventListener("abort", stop);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const all = lookup(query, signal);
    const local = all.then((list) => matchLandmarks(list, query));
    const same = (name: string) => plain(name) === plain(query);
    // The list has the cities in Spanish: "Londres" is London before the villages that have that name.
    const namesakes = all.then((list) => list.filter((l) => same(l.city)));
    const fallback = namesakes.then((list) => cityOf(list));
    const places = searchTowns(query, control.signal).catch(async (error) => {
      if ((await local).length || await fallback) return [];
      throw error;
    });
    const matches = await local, sights = await namesakes, city = await fallback;
    // With a landmark in hand there is no need to wait for a search that is down. A slow phone still
    // needs its time: without the towns, "Girona" would only offer the cathedral.
    if (matches.length || city) timer = setTimeout(stop, 2500);
    const found = await places;
    signal.throwIfAborted();
    const home: Town | undefined = found.find((p) => p.type === "city" && sights.some((l) => near(p, l, 30))) ?? city;
    // A verified city can suggest places whose names do not contain the query.
    // Keep an exact landmark match first even when it shares a name with a city.
    const exact = matches[0] && (same(matches[0].name) || same(matches[0].spanish));
    const known = home && !exact ? cityHighlights(sights, home) : matches;
    const rest = (home ? [home, ...found.filter((p) => p !== home)] : found)
      // The map also has the landmarks of the list.
      .filter((p) => !known.some((l) => [l.name, l.spanish].some((n) => plain(n) === plain(p.name)) && near(p, l, 1)));
    // A town called like the query goes before a landmark that only begins like it.
    const first = rest[0], town = first && (first === home || (same(first.name) && first.type !== "house" && first.type !== "street"));
    const ahead = town && !exact ? 1 : 0;
    const hits = known.map((l): Hit => ({ id: l.id, name: l.name, detail: l.city, model: l.drawn, lat: l.lat, lon: l.lon, size: l.size }));
    return [...rest.slice(0, ahead).map(toHit), ...hits, ...rest.slice(ahead).map(toHit)].slice(0, 7);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

type Town = Hit & { type?: string };
const toHit = ({ id, name, detail, lat, lon }: Town): Hit => ({ id, name, detail, lat, lon });

/** The last answers, so that deleting a letter or searching again asks nothing: the service is free and shared. */
const answers = new Map<string, Feature[]>();
const KEPT = 50;

const searchPath = (query: string) => `api/?limit=15&lang=en&q=${encodeURIComponent(query)}`;
export const hasSearch = (query: string) => answers.has(searchPath(query));

async function searchTowns(query: string, signal: AbortSignal): Promise<Town[]> {
  const path = searchPath(query);
  let features = answers.get(path);
  if (!features) {
    features = await ask(path, 8000, signal);
    answers.set(path, features);
    if (answers.size > KEPT) answers.delete(answers.keys().next().value!);
  }
  const towns = features.flatMap(({ geometry, properties: p }): Town[] => {
    const [lon, lat] = geometry.coordinates;
    if (!p.name || !onMap(lat, lon)) return [];
    const detail = [...new Set([p.city, p.state, p.country])].filter((part) => part && part !== p.name).join(", ");
    return [{ id: `${p.osm_type}${p.osm_id}`, name: p.name, detail, lat, lon, type: p.type }];
  });
  // The middle of a province is open country: its city goes before it.
  const region = towns[0]?.type === "county" || towns[0]?.type === "state" ? towns[0] : undefined;
  const capital = region && towns.find((t) => t.type === "city" && near(region, t, 100));
  const seen = new Set<string>();
  return (capital ? [capital, ...towns.filter((t) => t !== capital)] : towns).filter(({ name, detail }) => {
    // A city often comes twice: as a point and as its boundary.
    const key = `${name}|${detail}`;
    return !seen.has(key) && seen.add(key);
  });
}

/** The town at a point, or nothing if there is none or the search does not answer. */
export async function nameAt(lat: number, lon: number, signal?: AbortSignal) {
  try {
    const [found] = await ask(`reverse?lang=en&lat=${lat}&lon=${lon}`, 4000, signal);
    const p = found?.properties;
    // The centre of a city is the city itself, and it does not say that it is in one.
    if (p?.type === "city" && p.name) return p.name;
    return p?.city ?? p?.county ?? p?.state ?? p?.name;
  } catch {
    return undefined;
  }
}

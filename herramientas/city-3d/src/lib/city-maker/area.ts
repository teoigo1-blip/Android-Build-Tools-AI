/** What the page is showing. It lives in the URL, so any view can be shared as a link. */
export type Area = { name: string; lat: number; lon: number; size: number; look: LookId };

export const LOOKS = ["snow", "day", "sunset", "night", "blueprint"] as const;
export type LookId = (typeof LOOKS)[number];

/** Side of the square, in metres. */
export const SIZES = [250, 400, 600, 1000, 1600] as const;

type Place = Pick<Area, "lat" | "lon">;
type Spot = Omit<Area, "look">;
/** Side of the square for towns and any other place. */
export const USUAL = 1000;
/** Offered at the top of the page, each at the size that suits it. The first one opens it. */
export const EXAMPLES: Spot[] = [
  { name: "Eiffel Tower", lat: 48.85826, lon: 2.2945, size: 600 },
  { name: "New York", lat: 40.7095, lon: -74.0118, size: USUAL },
  { name: "Tokyo", lat: 35.65858, lon: 139.74543, size: 600 },
  { name: "Colosseum", lat: 41.89021, lon: 12.49232, size: 600 },
  { name: "Machu Picchu", lat: -13.16325, lon: -72.5453, size: 400 },
  { name: "Taj Mahal", lat: 27.17502, lon: 78.04209, size: 600 },
  { name: "Great Wall", lat: 40.43139, lon: 116.56444, size: 600 },
  { name: "Sydney", lat: -33.85706, lon: 151.21507, size: 600 },
  { name: "Granollers", lat: 41.6081, lon: 2.2877, size: 600 },
];

/** Snow until Epiphany, the last day of Christmas in Spain. */
const THAW = Date.parse("2027-01-07T00:00+01:00");
export const START: Area = {
  ...EXAMPLES[0],
  // Asked every time: the server runs for days. The page gets the answer from the server.
  get look(): LookId {
    return Date.now() < THAW ? "snow" : "day";
  },
};

/** The name of a place until the map gives a better one. */
export const NOWHERE = "Somewhere";

/** The same square, whatever its name and look. */
export const sameSquare = (a: Area, b: Area) =>
  a.size === b.size && a.lat.toFixed(5) === b.lat.toFixed(5) && a.lon.toFixed(5) === b.lon.toFixed(5);

// Web Mercator ends at atan(sinh(π)), rounded to the five decimals used in links.
export const onMap = (lat: number, lon: number) => Math.abs(lat) <= 85.05113 && Math.abs(lon) <= 180;

export function readPlace(params: URLSearchParams) {
  const at = params.get("at")?.split(",") ?? [];
  const [lat, lon] = at.map((v) => (v.trim() ? Number(v) : NaN));
  if (at.length === 2 && onMap(lat, lon)) return { lat, lon };
}

const EARTH = 40075016.686;

/** Web Mercator: the whole world as a square of side 1, from the north-west corner. */
export function mercator({ lat, lon }: Place): [number, number] {
  return [(lon + 180) / 360, (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2];
}
/** Length in metres of that square, measured at one latitude. */
export const worldSide = (lat: number) => EARTH * Math.cos((lat * Math.PI) / 180);

/** From a place to metres in the model centred on `centre`: x to the east, y to the south. */
export function project(centre: Place, place: Place): [number, number] {
  const [cx, cy] = mercator(centre), [x, y] = mercator(place), side = worldSide(centre.lat);
  // The short way round, for models over the 180° meridian.
  const across = x - cx - Math.round(x - cx);
  return [across * side, (y - cy) * side];
}

/** Anyone can write the name in a link. Without control characters or marks that turn the text around it. */
const cleanName = (raw: string) => raw.slice(0, 60).replace(/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/gu, "").trim();

export function parseArea(params: URLSearchParams, place = readPlace(params)): Area {
  const size = Number(params.get("size"));
  const look = params.get("look") as LookId;
  return {
    ...(place ? { name: cleanName((params.get("q") ?? "").trim()) || NOWHERE, ...place } : EXAMPLES[0]),
    size: SIZES.find((s) => s === size) ?? (place ? USUAL : START.size),
    look: LOOKS.includes(look) ? look : START.look,
  };
}

export function areaQuery({ name, lat, lon, size, look }: Area) {
  const params = new URLSearchParams({ q: name, at: `${lat.toFixed(5)},${lon.toFixed(5)}`, size: `${size}`, look });
  return params.toString().replaceAll("%2C", ",");
}

export function coordinates({ lat, lon }: Place) {
  return `${Math.abs(lat).toFixed(4)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(4)}° ${lon < 0 ? "W" : "E"}`;
}

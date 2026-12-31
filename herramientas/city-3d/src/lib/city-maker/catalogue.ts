import { mercator, project, worldSide, type Area } from "./area";
import { matchLandmarks, plain, wordsOf } from "./landmark-search";
import { fromRows, type Locations, type Row } from "./landmarks";

/** The part of SQLite that this needs, which Node.js and Bun share. */
export type Db = {
  exec(sql: string): unknown;
  prepare(sql: string): { all(...values: unknown[]): unknown[]; get(...values: unknown[]): unknown; run(...values: unknown[]): { lastInsertRowid: number | bigint } };
};

/**
 * Models are filed by the tiles of the map that they touch, at the zoom of the city tiles.
 * A view covers a few of them, so finding its models takes the same time with a thousand or a million.
 */
const SIDE = 2 ** 14;
export function cells({ lat, lon }: Pick<Area, "lat" | "lon">, half: number) {
  const [x, y] = mercator({ lat, lon }).map((v) => v * SIDE), reach = (half / worldSide(lat)) * SIDE;
  const list: number[] = [];
  for (let i = Math.floor(x - reach); i <= Math.floor(x + reach); i++) {
    for (let k = Math.max(0, Math.floor(y - reach)); k <= Math.min(SIDE - 1, Math.floor(y + reach)); k++) {
      // The map goes on over the 180° meridian.
      list.push((((i % SIDE) + SIDE) % SIDE) * SIDE + k);
    }
  }
  return list;
}

/** Every request opens at most this many models: the closest to the centre. */
const MOST = 128;

/** Questions to the database that tools/landmarks/database.ts makes. Each answer has a limit, whatever the size of the catalogue. */
export function catalogue(db: Db) {
  const inCell = db.prepare("SELECT p.id, p.lat, p.lon, p.reach FROM cells c JOIN places p ON p.rowid = c.place WHERE c.cell = ?");
  const file = db.prepare("SELECT data FROM models WHERE id = ?");
  // Places are stored from the best known to the least, so the first ones are the ones to keep.
  const byCity = db.prepare("SELECT entry FROM places WHERE city = ? AND drawn = ? ORDER BY rowid LIMIT 24");
  const byTitle = db.prepare("SELECT entry FROM places WHERE rowid IN (SELECT place FROM titles WHERE title = ? ORDER BY place LIMIT 8)");
  const byWords = db.prepare("SELECT entry FROM places WHERE rowid IN (SELECT rowid FROM words WHERE words MATCH ? ORDER BY rowid LIMIT 96)");
  const read = (rows: unknown[]) => rows.map((row) => JSON.parse((row as { entry: string }).entry) as Row);

  /** Landmarks by name and, for a query that is a city, some of its landmarks. */
  function search(query: string): Row[] {
    const words = wordsOf(query);
    if (!words.length || words.length > 12) return [];
    // Words only have letters and numbers. One of them has to be in the name, and the rest may be the city.
    const terms = words.map((w) => `"${w}"*`);
    const named = read([...byTitle.all(words.join(" ")), ...byWords.all(`name : (${terms.join(" OR ")}) AND ${terms.join(" AND ")}`)]);
    const rows = new Map(named.map((row) => [row[0], row]));
    const best = matchLandmarks(fromRows([...rows.values()]), query).map(({ id }) => rows.get(id)!);
    const city = plain(query.trim());
    return [...new Map([...best, ...read([...byCity.all(city, 1), ...byCity.all(city, 0)])].map((row) => [row[0], row])).values()];
  }

  /** The models that a square may show. */
  function near(area: Pick<Area, "lat" | "lon" | "size">): Locations {
    const found = new Map<string, { row: Locations[number]; far: number }>();
    for (const cell of cells(area, area.size / 2)) {
      for (const { id, lat, lon, reach } of inCell.all(cell) as { id: string; lat: number; lon: number; reach: number }[]) {
        const [x, z] = project(area, { lat, lon });
        if (Math.max(Math.abs(x), Math.abs(z)) <= area.size / 2 + reach) found.set(id, { row: [id, lat, lon, reach], far: Math.hypot(x, z) });
      }
    }
    return [...found.values()].sort((a, b) => a.far - b.far).slice(0, MOST).map(({ row }) => row);
  }

  return { search, near, model: (id: string) => (file.get(id) as { data: Uint8Array } | undefined)?.data };
}

/** Writes the database that src/lib/city-maker/catalogue.ts reads. */
import { gunzipSync } from "node:zlib";
import { cells, type Db } from "../../src/lib/city-maker/catalogue";
import { plain, wordsOf } from "../../src/lib/city-maker/landmark-search";
import { project } from "../../src/lib/city-maker/area";
import { covered, UNIT, unpack, type Row } from "../../src/lib/city-maker/landmarks";

/** How far a model goes from its place, in metres. */
export function reachOf(data: Uint8Array) {
  let reach = 0;
  for (const { points } of unpack(new Uint8Array(gunzipSync(data)))) {
    for (let i = 0; i < points.length; i += 3) reach = Math.max(reach, Math.abs(points[i]), Math.abs(points[i + 2]));
  }
  return Math.ceil(reach * UNIT);
}

type Spot = { lat: number; lon: number };
/** Tells whether a spot is under one of these models. A model found there would be a second one of the same building. */
export function shelter(models: { row: Row; data: Uint8Array }[]) {
  const list = models.map(({ row: [, , , , lat, lon], data }) => {
    const pieces = unpack(new Uint8Array(gunzipSync(data)));
    return { at: { lat, lon }, reach: reachOf(data), under: covered(pieces.map((p) => ({ ...p, points: new Float32Array(), trees: [] }))) };
  });
  return (spot: Spot) => list.some(({ at, reach, under }) => {
    if (Math.abs(at.lat - spot.lat) > 0.05) return false;
    const [x, z] = project(at, spot);
    return Math.max(Math.abs(x), Math.abs(z)) <= reach && under(x, z);
  });
}

/** Add the places from the best known to the least: searches keep the first ones. */
export function writer(db: Db) {
  db.exec(`
    PRAGMA journal_mode = OFF;
    PRAGMA synchronous = OFF;
    BEGIN;
    CREATE TABLE places(id TEXT NOT NULL, lat REAL, lon REAL, reach INTEGER, city TEXT, drawn INTEGER, entry TEXT);
    CREATE TABLE models(id TEXT PRIMARY KEY, data BLOB NOT NULL);
    CREATE TABLE titles(title TEXT, place INTEGER, PRIMARY KEY(title, place)) WITHOUT ROWID;
    CREATE TABLE cells(cell INTEGER, place INTEGER, PRIMARY KEY(cell, place)) WITHOUT ROWID;
    CREATE VIRTUAL TABLE words USING fts5(name, city, content = '', detail = column, prefix = '1 2 3');
  `);
  const place = db.prepare("INSERT INTO places VALUES(?, ?, ?, ?, ?, ?, ?)");
  const model = db.prepare("INSERT INTO models VALUES(?, ?)");
  const cell = db.prepare("INSERT INTO cells VALUES(?, ?)");
  const title = db.prepare("INSERT INTO titles VALUES(?, ?)");
  const words = db.prepare("INSERT INTO words(rowid, name, city) VALUES(?, ?, ?)");
  return {
    add(row: Row, data?: Uint8Array, reach = 0) {
      const [id, en, es, city, lat, lon, , drawn] = row;
      if (!!drawn !== !!data) throw new Error(`${id} and its model disagree`);
      const key = Number(place.run(id, lat, lon, reach, plain(city), drawn, JSON.stringify(row)).lastInsertRowid);
      const names = [...new Set([en, es].map((n) => wordsOf(n).join(" ")))];
      for (const name of names) title.run(name, key);
      words.run(key, names.join(" "), wordsOf(city).join(" "));
      if (!data) return;
      model.run(id, data);
      // Metres are a little longer or shorter at the other side of a view.
      for (const c of cells({ lat, lon }, reach * 1.01 + 1)) cell.run(c, key);
    },
    finish: () => db.exec("CREATE INDEX cities ON places(city, drawn); COMMIT; PRAGMA optimize;"),
  };
}

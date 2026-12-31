/** Makes build/landmarks.sqlite, all that the server knows about landmarks: bun run landmarks. */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { Db } from "../../src/lib/city-maker/catalogue";
import type { Row } from "../../src/lib/city-maker/landmarks";
import { reachOf, shelter, writer } from "./database";
import { appRow, modelReader, packNames, packRows, type PackRow } from "./packs";

const root = "public/projects/landmarks", out = "build/landmarks.sqlite", draft = `${out}.${process.pid}`;
mkdirSync("build", { recursive: true });
const db = new DatabaseSync(draft);
try {
  const { add, finish } = writer(db as unknown as Db);
  const listed: Row[] = JSON.parse(readFileSync(`${root}/index.json`, "utf8"));
  const chosen: { row: Row; data: Uint8Array }[] = [];
  for (const row of listed) {
    const data = row[7] ? readFileSync(`${root}/${row[0]}.bin`) : undefined;
    add(row, data, data && reachOf(data));
    if (data) chosen.push({ row, data });
  }
  const found: { row: PackRow; name: string; at: number }[] = [];
  for (const name of packNames()) {
    let at = 0;
    for (const row of packRows(name)) {
      found.push({ row, name, at });
      at += row[7];
    }
  }
  found.sort((a, b) => b.row[9] - a.row[9]);
  const readers = new Map(packNames().map((name) => [name, modelReader(name)]));
  // A part of a place chosen by hand, such as a tower of a castle, can be searched but does not bring its own model.
  const under = shelter(chosen);
  for (const { row, name, at } of found) {
    if (row[7] && under({ lat: row[4], lon: row[5] })) add([...appRow(row).slice(0, 7), 0] as Row);
    else add(appRow(row), row[7] ? readers.get(name)!.read(at, row[7]) : undefined, row[8]);
  }
  for (const reader of readers.values()) reader.close();
  finish();
  db.close();
  // The one in use stays until this one is complete.
  renameSync(draft, out);
  // The same landmarks always give the same edition: see next.config.ts.
  writeFileSync("build/landmarks.edition", createHash("sha256").update(readFileSync(out)).digest("hex").slice(0, 12));
  console.log(`${listed.length + found.length} landmarks in ${out}`);
} finally {
  rmSync(draft, { force: true });
}

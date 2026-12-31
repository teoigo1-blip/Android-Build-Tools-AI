/** Finds the landmarks most in need of a model: famous places that are missing, too plain or of the wrong height. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { UNIT, unpack } from "../../src/lib/city-maker/landmarks";
import { modelled, OUT, readPlaces, readRows } from "./places";

/** Fewer triangles than this are a few plain blocks. */
const PLAIN = 400;
/** A shape this many times lower than its real height says more about the source than about the shape. */
const DOUBTFUL = 12;

export type Shape = { drawn: boolean; triangles: number; top: number };
export type Fact = { fame?: number; height?: number };
export type Problem = { score: number; reasons: string[] };

/** What is wrong with a shape, and how much it matters. Fame counts most: triangles are a rough sign of quality, so being near the limit takes away half of the score at worst. */
export function judge({ drawn, triangles, top }: Shape, { fame = 0, height }: Fact): Problem | undefined {
  if (!drawn) return { score: fame, reasons: ["no model"] };
  const reasons: string[] = [];
  let bad = 0;
  const ratio = height ? top / height : 1, fits = !!height && ratio > 0.75 && ratio < 1.35;
  if (height && !fits) {
    const doubtful = Math.max(ratio, 1 / ratio) > DOUBTFUL;
    reasons.push(`${top.toFixed(0)} m high, ${height.toFixed(0)} m in Wikidata${doubtful ? " (check the source)" : ""}`);
    bad = doubtful ? 0.5 : 1 - Math.min(ratio, 1 / ratio);
  }
  // A plain tower of the right height is often just a plain tower.
  if (triangles < PLAIN && !fits) {
    reasons.push(`only ${triangles} triangles`);
    bad = 1 - (1 - bad) * (0.3 + (0.7 * triangles) / PLAIN);
  }
  return reasons.length ? { score: fame * (0.5 + 0.5 * bad), reasons } : undefined;
}

/** Heights in metres, and in how many languages Wikipedia has the place. */
async function wikidata(ids: string[]) {
  const facts = new Map<string, Fact>();
  for (let i = 0; i < ids.length; i += 250) {
    const query = `SELECT ?item ?links (MAX(?h) AS ?height) WHERE {
      VALUES ?item { ${ids.slice(i, i + 250).map((q) => `wd:${q}`).join(" ")} }
      ?item wikibase:sitelinks ?links.
      OPTIONAL { ?item p:P2048 ?s. ?s a wikibase:BestRank; psn:P2048/wikibase:quantityAmount ?h. }
    } GROUP BY ?item ?links`;
    const response = await fetch("https://query.wikidata.org/sparql", {
      method: "POST", body: new URLSearchParams({ query }), signal: AbortSignal.timeout(60_000),
      headers: { Accept: "application/sparql-results+json", "User-Agent": "city-3d-landmark-audit/1.0" },
    });
    if (!response.ok) throw new Error(`Wikidata answered ${response.status}`);
    const { results } = await response.json() as { results: { bindings: Record<"item" | "links" | "height", { value: string } | undefined>[] } };
    for (const { item, links, height } of results.bindings) {
      facts.set(item!.value.split("/").at(-1)!, { fame: Number(links!.value), height: height && Number(height.value) });
    }
  }
  return facts;
}

function shape(id: string, drawn: boolean): Shape {
  let triangles = 0, top = 0;
  for (const piece of drawn ? unpack(new Uint8Array(gunzipSync(readFileSync(join(OUT, `${id}.bin`))))) : []) {
    triangles += piece.paint.length;
    for (let i = 1; i < piece.points.length; i += 3) top = Math.max(top, piece.points[i] * UNIT);
  }
  return { drawn, triangles, top };
}

type Found = Problem & { id: string; city: string; fame?: number };

const table = (list: Found[]) => ["| | ID | Place | Fame | Problem |", "| --- | --- | --- | --- | --- |",
  ...list.map((f, i) => `| ${i + 1} | \`${f.id}\` | ${f.city.replaceAll("|", "\\|")} | ${f.fame ?? "?"} | ${f.reasons.join(", ")} |`)].join("\n");

export async function audit(out: string, show: number) {
  const places = readPlaces(), ours = new Set(modelled());
  const facts = await wikidata([...new Set([...places.values()].flatMap(({ q }) => q ?? []))]);
  const wrong: Found[] = [], missing: Found[] = [], unknown: Found[] = [];
  for (const [id, , , city, , , , drawn] of readRows()) {
    if (ours.has(id)) continue;
    const fact = facts.get(places.get(id)?.q ?? ""), problem = judge(shape(id, !!drawn), fact ?? {});
    if (problem) (!fact ? unknown : drawn ? wrong : missing).push({ ...problem, id, city, fame: fact?.fame });
  }
  for (const list of [wrong, missing]) list.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `# Landmarks to improve

The most urgent first. Fame is the number of Wikipedias and sister projects that have the place.

## Poor shape (${wrong.length})

${table(wrong)}

## No model (${missing.length})

Some of these, such as a canal or a square, may not need one.

${table(missing)}

## Unknown fame (${unknown.length})

places.json has no working Wikidata ID for these.

${table(unknown)}
`);
  const print = (title: string, list: Found[]) => {
    console.log(`\n${title}, ${Math.min(show, list.length)} of ${list.length}`);
    for (const [i, f] of list.slice(0, show).entries()) console.log(`${String(i + 1).padStart(3)}  ${f.id} (${f.city}): ${f.reasons.join(", ")}`);
  };
  print("Poor shape", wrong);
  print("No model", missing);
  console.log(`\nThe whole list, with ${unknown.length} more of unknown fame, is in ${out}`);
}

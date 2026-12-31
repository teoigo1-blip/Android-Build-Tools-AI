/** LANDMARKS.md: every landmark of the index and where its shape comes from. */
import { writeFileSync } from "node:fs";
import { fromRows, type Landmark } from "../../src/lib/city-maker/landmarks";
import { packNames, packRows } from "./packs";
import { modelled, readRows } from "./places";

function table(landmarks: Landmark[]) {
  const cell = (text: string) => text.replaceAll("|", "\\|");
  const rows = [...landmarks].sort((a, b) => a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id, "en"))
    .map(({ id, name, spanish, city }) => `| ${cell(name)} | ${cell(spanish)} | ${cell(city)} | \`${id}\` |`);
  return ["| Landmark | Spanish name | Place (in Spanish) | ID |", "| --- | --- | --- | --- |", ...rows].join("\n");
}

/** The places of each extract, counted. Their names are in data/extracts. */
function extracts() {
  const counts = new Map<string, { name: string; models: number; open: number }>();
  for (const file of packNames()) {
    // The large ones go on in france-2, france-3...
    const name = file.replace(/-\d+$/, ""), all = packRows(file), models = all.filter((r) => r[7]).length;
    const row = counts.get(name) ?? { name, models: 0, open: 0 };
    counts.set(name, { name, models: row.models + models, open: row.open + all.length - models });
  }
  const rows = [...counts.values()].sort((a, b) => a.name.localeCompare(b.name, "en"));
  return {
    models: rows.reduce((n, r) => n + r.models, 0), open: rows.reduce((n, r) => n + r.open, 0),
    table: ["| Extract | With a model | With a view |", "| --- | --- | --- |", ...rows.map((r) => `| ${r.name} | ${r.models} | ${r.open} |`)].join("\n"),
    count: rows.length,
  };
}

export function landmarkList(index = fromRows(readRows())) {
  const ours = new Set(modelled());
  const byHand = index.filter(({ id, drawn }) => drawn && ours.has(id));
  const mapped = index.filter(({ id, drawn }) => drawn && !ours.has(id));
  const plain = index.filter(({ drawn }) => !drawn);
  const found = extracts();
  return `<!-- Written by bun run landmark list. Do not edit by hand. -->

# Landmarks

City 3D knows ${index.length + found.models + found.open} landmarks, including squares, parks, markets, bridges and stadiums. ${byHand.length + mapped.length + found.models} of them have a model of their own.

| Shape | Landmarks |
| --- | --- |
| [Modelled by us](#modelled-by-us) | ${byHand.length} |
| [Built from map data](#built-from-map-data) | ${mapped.length} |
| [Search only](#search-only) | ${plain.length} |
| [Found in ${found.count} map extracts](#found-in-map-extracts) | ${found.models} models and ${found.open} other places |

To add or improve one, follow the [landmark guide](tools/landmarks/README.md).

## Modelled by us

Some of the most famous landmarks. The code in [\`tools/landmarks/models\`](tools/landmarks/models) builds each shape, and we wrote it with the help of Claude. None of them is a downloaded 3D model.

${table(byHand)}

## Built from map data

Prebuilt from the building outlines and parts in OpenStreetMap, some of them obtained through Overture Maps. Heights, colours and roof shapes are estimated when the map omits them, so the detail depends on how well each place is mapped.

${table(mapped)}

## Search only

These can be found in the search but have no model of their own. The scene shows whatever the map has there.

${table(plain)}

## Found in map extracts

A program looked for named places with a Wikipedia article, a Wikidata entry or a heritage listing in extracts of OpenStreetMap: all of Europe, country by country, from [Geofabrik](https://download.geofabrik.de/), and cities of the other continents from [BBBike](https://download.bbbike.org/osm/bbbike/). Buildings mapped with enough detail have a model. The others, such as parks, squares and ruins, can be found in the search and only have a view. To see the names, open the lists in [\`data/extracts\`](data/extracts) or run \`bun run landmark find <name>\`.

${found.table}
`;
}

export const writeList = () => writeFileSync("LANDMARKS.md", landmarkList());

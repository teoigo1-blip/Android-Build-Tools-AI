import assert from "node:assert/strict";
import { test } from "node:test";
import { nameAt, searchPlaces } from "../src/lib/city-maker/geocode";
import { withFetch } from "./fake-fetch";

type Properties = Record<string, string | number | undefined>;
const feature = (lon: number, lat: number, properties: Properties) =>
  ({ geometry: { coordinates: [lon, lat] }, properties: { osm_type: "N", osm_id: 1, ...properties } });
const index = [["eiffel-tower", "Eiffel Tower", "Torre Eiffel", "Paris", 48.85826, 2.2945, 600, 1],
  ["notre-dame-de-paris", "Notre-Dame de Paris", "Catedral de Notre-Dame", "Paris", 48.853, 2.3499, 400, 1],
  ["sagrada-familia", "Sagrada Família", "Sagrada Familia", "Barcelona", 41.4036, 2.1744, 400, 1],
  ["st-patrick-s-cathedral", "St. Patrick's Cathedral", "Catedral de San Patricio", "Nueva York", 40.7585, -73.976, 400, 1],
  ["times-square", "Times Square", "Times Square", "Nueva York", 40.7575, -73.9858, 600, 0],
  ["brooklyn-bridge", "Brooklyn Bridge", "Puente de Brooklyn", "Nueva York", 40.7059, -73.9966, 1000, 1],
  ["tower-of-pisa", "Leaning Tower of Pisa", "Torre de Pisa", "Pisa", 43.723, 10.3966, 250, 1],
  ["anitkabir", "Anıtkabir", "Anıtkabir", "Ankara", 39.925, 32.8369, 600, 1],
  ["times-square-tower", "Times Square Tower", "Torre de Times Square", "Nueva York", 40.7575, -73.9858, 400, 1],
  ["roman-forum", "Roman Forum", "Foro Romano", "Roma", 41.8925, 12.4853, 600, 1],
];
/** The search service and the list of monuments of the site. */
const answers = (features: unknown[] | undefined, asked: string[] = []) => (url: string) => {
  asked.push(url);
  if (url.startsWith("/city/projects/places?q=")) return Response.json(index);
  return features ? Response.json({ features }) : new Response(null, { status: 503 });
};
const search = (query: string) => searchPlaces(query, new AbortController().signal);

test("the query travels encoded and cannot add parameters", async () => {
  const asked: string[] = [];
  const query = "Girona&limit=999#x/../é";
  await withFetch(answers([], asked), () => search(query));
  const url = new URL(asked.find((u) => u.includes("photon"))!);
  assert.equal(url.origin + url.pathname, "https://photon.komoot.io/api/");
  assert.equal(url.searchParams.get("q"), query);
  assert.deepEqual(url.searchParams.getAll("limit"), ["15"]);
});

test("results that repeat, have no name or lie off the map are left out", async () => {
  const hits = await withFetch(answers([
    feature(2.82, 41.98, { name: "Girona", state: "Catalonia", country: "Spain" }),
    feature(2.83, 41.97, { name: "Girona", state: "Catalonia", country: "Spain" }),
    feature(0, 89, { name: "North Pole" }),
    feature(0, 0, { country: "Nowhere" }),
  ]), () => search("Girona"));
  assert.deepEqual(hits.map(({ name, detail }) => [name, detail]), [["Girona", "Catalonia, Spain"]]);
});

test("landmarks are found in both languages even when the search service is down", async () => {
  for (const query of ["eiffel", "TORRE eiff"]) {
    const [hit] = await withFetch(answers(undefined), () => search(query));
    assert.equal(hit.id, "eiffel-tower");
  }
  await assert.rejects(withFetch(answers(undefined), () => search("zzzz")), /503/);
});

test("landmarks are found whatever the punctuation, the articles and the order of the words", async () => {
  for (const [query, id] of [
    ["Notre-Dame", "notre-dame-de-paris"], ["Eiffel, Paris", "eiffel-tower"], ["la sagrada familia", "sagrada-familia"],
    ["the eiffel tower", "eiffel-tower"], ["barcelona sagrada familia", "sagrada-familia"], ["saint patricks", "st-patrick-s-cathedral"],
    ["st patrick’s", "st-patrick-s-cathedral"], ["anitkabir", "anitkabir"],
  ]) {
    const [hit] = await withFetch(answers(undefined), () => search(query));
    assert.equal(hit.id, id, query);
  }
  // A city alone is not its monuments, and signs alone are nothing.
  assert.deepEqual(await withFetch(answers([]), () => search("Barcelona")), []);
  assert.deepEqual(await withFetch(answers([]), () => search("--")), []);
});

test("a city by its Spanish name goes before villages and monuments", async () => {
  const [hit, next] = await withFetch(answers([
    feature(-67, -28, { name: "Roma", type: "city", country: "Argentina" }),
    feature(12.48, 41.89, { name: "Rome", type: "city", country: "Italy" }),
  ]), () => search("roma"));
  assert.deepEqual([hit.name, next.id], ["Rome", "roman-forum"]);
});

test("a city that the search does not know in Spanish comes from the list of landmarks", async () => {
  const village = feature(-87.353, 14.806, { name: "Nueva York", type: "district", country: "Honduras" });
  for (const features of [undefined, [village]]) {
    const [hit] = await withFetch(answers(features), () => search("nueva york"));
    assert.deepEqual([hit.name, hit.detail, hit.lat], ["Nueva York", "City", 40.7575]);
  }
});

test("the city goes before the province of the same name", async () => {
  const [hit] = await withFetch(answers([
    feature(-5.68, 37.46, { name: "Sevilla", type: "county", country: "Spain" }),
    feature(-5.99, 37.39, { name: "Seville", type: "city", country: "Spain" }),
  ]), () => search("Sevilla"));
  assert.equal(hit.name, "Seville");
});

test("a landmark by its exact Spanish name goes first and is not repeated", async () => {
  const hits = await withFetch(answers([
    feature(-100, 25, { name: "Torre de Pisa", type: "house", country: "Mexico" }),
    feature(10.3966, 43.7231, { name: "Leaning Tower of Pisa", type: "house", country: "Italy" }),
  ]), () => search("torre de pisa"));
  assert.deepEqual(hits.map((h) => [h.name, h.detail]), [["Leaning Tower of Pisa", "Pisa"], ["Torre de Pisa", "Mexico"]]);
});

test("a repeated search is not asked again, but a failed one is", async () => {
  const asked: string[] = [];
  await assert.rejects(withFetch(answers(undefined, asked), () => search("Osona")));
  for (let i = 0; i < 2; i++) await withFetch(answers([feature(2.25, 41.93, { name: "Osona" })], asked), () => search("Osona"));
  assert.equal(asked.filter((u) => u.includes("photon")).length, 2);
});

test("a point without an answer has no name instead of an error", async () => {
  assert.equal(await withFetch(answers([feature(0, 0, { type: "city", name: "Vic", city: "Other" })]), () => nameAt(41.9, 2.2)), "Vic");
  assert.equal(await withFetch(answers([]), () => nameAt(0, 0)), undefined);
  assert.equal(await withFetch(() => new Response("<html>"), () => nameAt(0, 0)), undefined);
});

test("a confirmed city offers both dedicated models and map locations without repeating nearby results", async () => {
  const hits = await withFetch(answers([
    feature(-74, 40.71, { name: "New York", type: "city" }),
    feature(-73.9858, 40.7575, { name: "Times Square", type: "district" }),
    feature(-87, 14.8, { name: "Nueva York", type: "district" }),
  ]), () => search("Nueva York"));
  assert.deepEqual(hits.map((h) => h.name), [
    "New York", "St. Patrick's Cathedral", "Brooklyn Bridge", "Times Square", "Times Square Tower", "Nueva York",
  ]);
  assert.equal(hits[1].model, true);
  assert.deepEqual([hits[3].model, hits[3].detail, hits[3].size], [false, "Nueva York", 600]);
});

test("an exact place without a model beats a longer name even offline", async () => {
  const hits = await withFetch(answers(undefined), () => search("Times Square"));
  assert.deepEqual(hits.map((h) => h.id), ["times-square", "times-square-tower"]);
});

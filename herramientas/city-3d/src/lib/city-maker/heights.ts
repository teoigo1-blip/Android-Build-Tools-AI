import type { PMTiles } from "pmtiles";
import { classifyRings, VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { mercator, worldSide, type Area } from "./area";
import { inside } from "./geometry";
import { fetchWithin } from "./request";
import type { Pt } from "./tiles";

/**
 * EUBUCCO: the buildings of the land registries of the European Union and Switzerland, with their heights.
 * One file of 30 GB in the PMTiles format, of which only the few pieces of a place are read.
 */
export const REGISTRY = "https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/abry-tudelft/eubucco/pmtiles/all_countries.pmtiles";
/** The same grid as the tiles of the map. */
const ZOOM = 14;
/** A city can do without these heights: it does not wait longer than this for them. */
const PATIENCE = 4000;

export type HeightTile = { x: number; y: number; bytes: Uint8Array<ArrayBuffer> };

let archive: Promise<PMTiles> | undefined;
/** It keeps the index of the file, so that the next city needs fewer requests. */
function open() {
  archive ??= import("pmtiles").then(({ PMTiles }) => new PMTiles({
    getKey: () => REGISTRY,
    getBytes: async (offset, length, signal) => ({ data: (await fetchWithin(REGISTRY, PATIENCE, signal, [offset, length])).buffer }),
  }));
  return archive;
}

/** Europe, roughly: nothing is asked for elsewhere. */
export const hasRegistry = ({ lat, lon }: Pick<Area, "lat" | "lon">) => lat > 27 && lat < 71 && lon > -32 && lon < 35;

/** The registries around a place: none outside Europe, and undefined when they could not be read. */
export async function fetchHeights({ lat, lon, size }: Area, signal: AbortSignal): Promise<HeightTile[] | undefined> {
  if (!hasRegistry({ lat, lon })) return [];
  const n = 2 ** ZOOM, [cx, cy] = mercator({ lat, lon }).map((v) => v * n), reach = (size / 2 / worldSide(lat)) * n;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const file = await open(), jobs: Promise<HeightTile[]>[] = [];
    for (let x = Math.floor(cx - reach); x <= Math.floor(cx + reach); x++) {
      for (let y = Math.floor(cy - reach); y <= Math.floor(cy + reach); y++) {
        jobs.push(file.getZxy(ZOOM, x, y, signal).then((tile) => (tile ? [{ x, y, bytes: new Uint8Array(tile.data) }] : [])));
      }
    }
    // What arrives late still serves the next city.
    const late = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), PATIENCE);
    });
    return (await Promise.race([Promise.all(jobs), late]))?.flat();
  } catch {
    // A failure would stay in the index that the file keeps.
    archive = undefined;
    signal.throwIfAborted();
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

type Footprint = { rings: Pt[][]; height: number };
/** Side of the squares where the footprints wait, in metres, so that asking is cheap. */
const CELL = 30;
const within = (p: Pt, [outer, ...holes]: Pt[][]) => inside(p, outer) && !holes.some((hole) => inside(p, hole));

/**
 * Spain and others have the number of floors, written as 2.5 m each: too little for a real one.
 * The heights that somebody measured are never all so round.
 */
function storeys(prints: Footprint[]) {
  if (prints.length < 5 || prints.some(({ height }) => height % 2.5)) return;
  for (const print of prints) print.height *= 1.2;
}

/** Tells the height of the registered building at a point, in metres of the model centred on tile coordinates cx, cy. */
function registry(tiles: HeightTile[], { cx, cy, metres, size }: { cx: number; cy: number; metres: number; size: number }) {
  const cells = new Map<number, Footprint[]>(), at = (v: number) => Math.floor(v / CELL), key = (col: number, row: number) => col * 4096 + row;
  for (const { x, y, bytes } of tiles) {
    const layer = new VectorTile(new PbfReader(bytes)).layers.buildings, prints: Footprint[] = [];
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const f = layer.feature(i), height = Number(f.properties.height);
      if (!(height >= 2 && height < 400)) continue;
      const to = (p: { x: number; y: number }): Pt => [(x - cx + p.x / f.extent) * metres, (y - cy + p.y / f.extent) * metres];
      for (const rings of classifyRings(f.loadGeometry())) prints.push({ rings: rings.map((ring) => ring.map(to)), height });
    }
    storeys(prints);
    for (const print of prints) {
      const xs = print.rings[0].map((p) => p[0]), zs = print.rings[0].map((p) => p[1]), edge = size / 2;
      const x0 = Math.max(-edge, Math.min(...xs)), x1 = Math.min(edge, Math.max(...xs)), z0 = Math.max(-edge, Math.min(...zs)), z1 = Math.min(edge, Math.max(...zs));
      for (let col = at(x0); col <= at(x1); col++) for (let row = at(z0); row <= at(z1); row++) {
        const cell = cells.get(key(col, row));
        if (cell) cell.push(print);
        else cells.set(key(col, row), [print]);
      }
    }
  }
  return (p: Pt) => cells.get(key(at(p[0]), at(p[1])))?.find(({ rings }) => within(p, rings))?.height;
}

/**
 * The two maps draw the same building in slightly different places, or one of them as several. Some points of
 * the outline are looked up, and the middle height wins. Undefined when most of it is not in the registry.
 */
export function surveyor(tiles: HeightTile[], place: Parameters<typeof registry>[1]) {
  const heightAt = registry(tiles, place);
  return (parts: { rings: Pt[][]; area: number }[]) => {
    const found: number[] = [];
    let asked = 0;
    for (const { rings, area } of parts) {
      const xs = rings[0].map((p) => p[0]), zs = rings[0].map((p) => p[1]);
      const x0 = Math.min(...xs), z0 = Math.min(...zs), x1 = Math.max(...xs), z1 = Math.max(...zs);
      const step = Math.max(1, Math.sqrt(area / 16));
      for (let x = x0 + step / 2; x < x1; x += step) for (let z = z0 + step / 2; z < z1; z += step) {
        if (!within([x, z], rings)) continue;
        asked++;
        const height = heightAt([x, z]);
        if (height) found.push(height);
      }
    }
    if (!asked || found.length < asked * 0.4) return;
    return found.sort((a, b) => a - b)[found.length >> 1];
  };
}

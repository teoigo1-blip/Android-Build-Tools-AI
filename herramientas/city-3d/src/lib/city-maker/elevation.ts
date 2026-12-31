import { mercator, worldSide, type Area } from "./area";
import { fetchWithin } from "./request";

/** `edge`: pixels per side. `wait`: milliseconds without an answer before giving up. */
type Source = { credit: string; edge: number; wait: number; url: (zoom: number, x: number, y: number) => string };
/** National surveys, far sharper in towns. It answers 404 where it only has a coarse world model. */
const MAPTERHORN: Source = { credit: "Mapterhorn", edge: 512, wait: 2500, url: (zoom, x, y) => `https://tiles.mapterhorn.com/${zoom}/${x}/${y}.webp` };
/** The whole world, for the places that the other one lacks. */
const MAPZEN: Source = { credit: "Mapzen Terrain Tiles", edge: 256, wait: 4500, url: (zoom, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${zoom}/${x}/${y}.png` };
const cache = new Map<string, Float32Array>();

export type DecodeTile = (bytes: Uint8Array<ArrayBuffer>, edge: number) => Promise<Uint8Array | Uint8ClampedArray>;

const canvasPixels: DecodeTile = async (bytes, edge) => {
  const type = bytes[0] === 0x89 ? "image/png" : "image/webp";
  const image = await createImageBitmap(new Blob([bytes], { type }), { colorSpaceConversion: "none" });
  try {
    if (image.width !== edge || image.height !== edge) throw new Error("Invalid Terrarium tile");
    const canvas = typeof OffscreenCanvas === "undefined" ? document.createElement("canvas") : new OffscreenCanvas(edge, edge);
    canvas.width = canvas.height = edge;
    const ctx = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, edge, edge).data;
  } finally {
    image.close();
  }
};

/** One decoded tile is up to 1 MiB. Keep a few recent squares across worker lifetimes. */
async function tile(url: string, { edge, wait }: Source, signal: AbortSignal, decode: DecodeTile) {
  const cached = cache.get(url);
  if (cached) return cached;
  const bytes = await fetchWithin(url, wait, signal);
  const rgba = await decode(bytes, edge);
  signal.throwIfAborted();
  const metres = new Float32Array(edge * edge);
  for (let i = 0, p = 0; i < metres.length; i++, p += 4) {
    metres[i] = rgba[p] * 256 + rgba[p + 1] + rgba[p + 2] / 256 - 32768;
  }
  cache.set(url, metres);
  if (cache.size > 8) cache.delete(cache.keys().next().value!);
  return metres;
}

export type Terrain = { segments: number; heights: Float32Array<ArrayBuffer>; minElevation: number; relief: number; credit?: string };

/** A one-pixel Gaussian on the joined DEM, then bilinear sampling at the mesh vertices. */
export function heightfield(pixels: Float32Array, width: number, x0: number, z0: number, span: number, segments: number): Terrain {
  // Some source mosaics contain single-pixel voids hundreds of metres deep
  // (notably Manhattan). Reject isolated spikes before they affect the minimum.
  const clean = pixels.slice(), smooth = new Float32Array(pixels.length);
  const neighbours = [-width - 1, -width, -width + 1, -1, 1, width - 1, width, width + 1];
  for (let i = width + 1; i < pixels.length - width - 1; i++) {
    if (i % width === 0 || i % width === width - 1) continue;
    let above = 0, below = 0;
    for (const offset of neighbours) {
      const delta = pixels[i + offset] - pixels[i];
      if (delta > 20) above++;
      if (delta < -20) below++;
    }
    if (above >= 5 || below >= 5) clean[i] = neighbours.map((d) => pixels[i + d]).sort((a, b) => a - b)[4];
  }
  const row = (p: number) => clean[p - 1] + 2 * clean[p] + clean[p + 1];
  for (let i = width + 1; i < pixels.length - width - 1; i++) {
    smooth[i] = (row(i - width) + 2 * row(i) + row(i + width)) / 16;
  }
  const getElevation = (x: number, z: number) => {
    const col = Math.floor(x), row = Math.floor(z), i = row * width + col;
    const line = (p: number) => smooth[p] + (x - col) * (smooth[p + 1] - smooth[p]);
    return line(i) * (1 - z + row) + line(i + width) * (z - row);
  };
  const heights = new Float32Array((segments + 1) ** 2);
  let minElevation = Infinity, peak = -Infinity;
  for (let i = 0; i < heights.length; i++) {
    const x = i % (segments + 1), z = Math.floor(i / (segments + 1));
    heights[i] = getElevation(x0 + x * span / segments, z0 + z * span / segments);
    minElevation = Math.min(minElevation, heights[i]);
    peak = Math.max(peak, heights[i]);
  }
  const relief = peak - minElevation;
  const gain = relief < 0.5 ? 0 : 1 + 0.2 * Math.max(0, 1 - relief / 250);
  for (let i = 0; i < heights.length; i++) heights[i] = (heights[i] - minElevation) * gain;
  return { segments, heights, minElevation, relief: relief * gain };
}

/** The first page can start these downloads while the 3D code loads. */
export function terrainTiles(area: Area, { edge, url }: Source = MAPTERHORN) {
  const side = worldSide(area.lat);
  let zoom = area.size >= 1600 ? 13 : 14;
  // Keep even high-latitude squares within two tiles per axis, including the filter halo.
  while (area.size * 2 ** zoom / side > 0.97) zoom--;
  // The same metres per pixel from both: larger tiles come from further up.
  zoom -= Math.log2(edge / 256);
  const n = 2 ** zoom, span = area.size * n * edge / side;
  const [west, north] = mercator(area).map((v) => v * n * edge - 0.5 - span / 2);
  const left = Math.floor(west) - 2, top = Math.floor(north) - 2, width = Math.ceil(span) + 6;
  const tiles = [];
  for (let y = Math.floor(top / edge); y * edge < top + width; y++) {
    for (let x = Math.floor(left / edge); x * edge < left + width; x++) {
      tiles.push({ url: url(zoom, (x + n) % n, y), ox: x * edge - left, oz: y * edge - top });
    }
  }
  return { tiles, width, x0: west - left, z0: north - top, span };
}

async function terrainFrom(source: Source, area: Area, segments: number, signal: AbortSignal, decode: DecodeTile): Promise<Terrain> {
  const { edge, credit } = source, { tiles, width, x0, z0, span } = terrainTiles(area, source);
  const pixels = new Float32Array(width ** 2);
  await Promise.all(tiles.map(async ({ url, ox, oz }) => {
    const values = await tile(url, source, signal, decode);
    const start = Math.max(0, -ox), end = Math.min(edge, width - ox);
    for (let row = Math.max(0, -oz); row < Math.min(edge, width - oz); row++) {
      pixels.set(values.subarray(row * edge + start, row * edge + end), (row + oz) * width + ox + start);
    }
  }));
  return { ...heightfield(pixels, width, x0, z0, span, segments), credit };
}

/** The whole square comes from one source: two of them, or a missing tile, would leave a cliff at the joint. */
export async function fetchTerrain(area: Area, segments: number, signal: AbortSignal, decode = canvasPixels) {
  for (const source of [MAPTERHORN, MAPZEN]) {
    try {
      return await terrainFrom(source, area, segments, signal, decode);
    } catch {
      signal.throwIfAborted();
    }
  }
  return undefined;
}

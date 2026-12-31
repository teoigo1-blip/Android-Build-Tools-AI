import sharp from "sharp";
import { Color, Vector3 } from "three";
import { coordinates, type Area } from "./area";
import { banksOf, SLAB } from "./banks";
import { buildBoat, cruisePose } from "./boats";
import { buildingMesh, foundations, WATER } from "./buildings";
import { lettering, svgCanvas, word, type Word } from "./card-ink";
import { breather, rasterise, type Breathe } from "./card-raster";
import { FLOOD_HEIGHT, GRID, LAMP, MIRROR, POOL } from "./facade";
import { lampSpots, MASK, paintGround, paintMask, scatter } from "./ground";
import { landmarkMesh, PANE } from "./landmarks";
import { LOOK, type Look } from "./looks";
import { mesher, type MeshData } from "./mesh";
import { INK, outlines } from "./outline";
import { measureCity } from "./prepare";
import { exposedRock, surfaceOf } from "./surface";
import { creditOf } from "./credit";
import { BANK as BANK_HEIGHT, elevationOf } from "./terrain";
import { propsMesh } from "./props";
import { LAMP_HEIGHT, openness, placeIn, REACH, shadeOf, SOFTBOX, TABLE, TABLE_SIDE, tableShadow } from "./shade";
import { buildingTint, landmarkTint, propTint } from "./tint";
import type { CityData } from "./tiles";
import { treeMesh, treeTint } from "./trees";
import { mapTones, openingView, quarter, towardsSun } from "./view";

/**
 * The picture that X and others show for a link: the page's scene and light, drawn without a
 * graphics card. The numbers that look arbitrary here are those of scene.ts and facade.ts.
 */
export const CARD = { width: 1200, height: 630 };

/** Every pixel is the average of 2 x 2 samples. */
const SAMPLES = 2;
const WIDE = CARD.width * SAMPLES, HIGH = CARD.height * SAMPLES;
const SUN_MAP = 2048, GROUND_MAP = 2048, LABEL = 1024;

/** 43 MB, made once and used by every card: never draw two at a time. */
let buffers: { near: Float32Array; owner: Int32Array; sunNear: Float32Array; ink: Uint8Array } | undefined;

type Rgb = [number, number, number];
/** sRGB bytes to light, and back. */
const LIGHT = Float32Array.from({ length: 256 }, (_, i) => new Color().setRGB(i / 255, 0, 0, "srgb").r);
const BYTE = Uint8Array.from({ length: 4097 }, (_, i) => {
  const v = i / 4096;
  return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
});
/** A share of white ink over a colour. */
const shown = (v: number, ink: number) => BYTE[Math.max(0, v * 4096) | 0] * (1 - ink) + 255 * ink;
const NOTHING = [0, 0, 0, 0];
const bytes = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const light = (hex: string) => new Color(hex).toArray() as Rgb;

/** What a triangle is made of. LID takes no shadow, and a BANK gives way to a wall in the same place. */
const PLAIN = 0, FACADE = 1, BANK = 2, LID = 3, PLINTH = 4, MONUMENT = 5, DECK = 6, SEA = 7, GROUND = 8;

/** Numbers that pile up. The room they take is kept for the next card. */
function heap() {
  let room = new Float32Array(1 << 16), used = 0;
  return {
    clear: () => (used = 0),
    add(a: number, b: number, c: number) {
      if (used + 3 > room.length) {
        const wider = new Float32Array(room.length * 2);
        wider.set(room);
        room = wider;
      }
      room[used++] = a;
      room[used++] = b;
      room[used++] = c;
    },
    data: () => room.subarray(0, used),
  };
}

/** Triangles: corners (9 numbers), normal (3), colour (3), windows at the corners (6) and material (1, in threes). */
const stock = { corners: heap(), normals: heap(), colors: heap(), windows: heap(), materials: heap(), onScreen: heap(), fromSun: heap() };

function triangle(a: number[], b: number[], c: number[], normal: number[], color: number[], material: number) {
  for (const [x, y, z] of [a, b, c]) stock.corners.add(x, y, z);
  stock.normals.add(normal[0], normal[1], normal[2]);
  stock.colors.add(color[0], color[1], color[2]);
  stock.windows.add(a[3] ?? 0, a[4] ?? 0, b[3] ?? 0);
  stock.windows.add(b[4] ?? 0, c[3] ?? 0, c[4] ?? 0);
  stock.materials.add(material, 0, 0);
}

/** A horizontal square around the centre. */
function addSquare(half: number, y: number, color: Rgb, material: number) {
  triangle([-half, y, -half], [-half, y, half], [half, y, half], [0, 1, 0], color, material);
  triangle([-half, y, -half], [half, y, half], [half, y, -half], [0, 1, 0], color, material);
}

/** The four sides of a box around the centre, or of a bevel when the top is narrower. */
function addSides(low: number, high: number, y0: number, y1: number, color: Rgb, material: number) {
  const lean = Math.atan2(low - high, y1 - y0);
  for (const [x, z] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    const left = [x - z, z + x], right = [x + z, z - x];
    const a = [left[0] * low, y0, left[1] * low], b = [left[0] * high, y1, left[1] * high];
    const c = [right[0] * high, y1, right[1] * high], d = [right[0] * low, y0, right[1] * low];
    const normal = [x * Math.cos(lean), Math.sin(lean), z * Math.cos(lean)];
    triangle(a, b, c, normal, color, material);
    triangle(a, c, d, normal, color, material);
  }
}

function addMesh({ position, normal, index, tags, uvs }: MeshData, colorOf: (tag: number, up: number) => number[], materialOf: (y: number) => number) {
  const corner = (i: number) => stock.corners.add(position[i * 3], position[i * 3 + 1], position[i * 3 + 2]);
  for (let i = 0; i < (index?.length ?? tags.length); i += 3) {
    const a = index?.[i] ?? i, b = index?.[i + 1] ?? i + 1, c = index?.[i + 2] ?? i + 2;
    const up = normal[a * 3 + 1], color = colorOf(tags[a], up);
    corner(a);
    corner(b);
    corner(c);
    stock.normals.add(normal[a * 3], up, normal[a * 3 + 2]);
    stock.colors.add(color[0], color[1], color[2]);
    stock.windows.add(uvs[a * 2], uvs[a * 2 + 1], uvs[b * 2]);
    stock.windows.add(uvs[b * 2 + 1], uvs[c * 2], uvs[c * 2 + 1]);
    stock.materials.add(materialOf(up), 0, 0);
  }
}

/** Add the ground last so the two depth passes can cut out water before writing a sample. */
function addGround(city: CityData) {
  const mesh = surfaceOf(city), { position, normal } = mesh.attributes;
  const index = mesh.index!.array, first = stock.materials.data().length / 3;
  for (let i = 0; i < index.length; i += 3) {
    for (let k = i; k < i + 3; k++) {
      const v = index[k];
      stock.corners.add(position.getX(v), position.getY(v), position.getZ(v));
    }
    stock.normals.add(0, 1, 0);
    stock.colors.add(1, 1, 1);
    stock.windows.add(0, 0, 0);
    stock.windows.add(0, 0, 0);
    stock.materials.add(GROUND, 0, 0);
  }
  // Interpolate the three vertex normals at the world-space hit, without allocating per pixel.
  const out = new Vector3(), scale = (city.terrain?.segments ?? 1) / city.size;
  const normalAt = (t: number, x: number, z: number) => {
    const i = (t - first) * 3, a = index[i], b = index[i + 1], c = index[i + 2];
    const u = (x - position.getX(a)) * scale, v = (z - position.getZ(a)) * scale;
    // PlaneGeometry winds each cell NW/SW/NE then SW/SE/NE.
    const wc = i % 6 ? -v : u, wb = i % 6 ? u + v : v, wa = 1 - wb - wc;
    return out.set(
      normal.getX(a) * wa + normal.getX(b) * wb + normal.getX(c) * wc,
      normal.getY(a) * wa + normal.getY(b) * wb + normal.getY(c) * wc,
      normal.getZ(a) * wa + normal.getZ(b) * wb + normal.getZ(c) * wc,
    ).normalize();
  };
  return { first, normalAt };
}

/** The page's own buildings, some at a time so that a big city does not block the server. */
async function addBuildings(city: CityData, look: Look, breathe: Breathe) {
  const tint = buildingTint(look), meshes: MeshData[] = [];
  // A multiple of 8: buildingMesh tells neighbours apart by their order in eights.
  const some = 256, ranges = foundations(city);
  for (let from = 0; from < city.blocks.length; from += some) {
    const mesh = buildingMesh({ ...city, blocks: city.blocks.slice(from, from + some) }, ranges);
    addMesh(mesh, (tag) => tint(tag).toArray(), (up) => (Math.abs(up) < 0.5 ? FACADE : PLAIN));
    meshes.push(mesh);
    await breathe();
  }
  return meshes;
}

function addMonuments(city: CityData, look: Look) {
  const mesh = landmarkMesh(city.landmarks), tint = landmarkTint(look, mesh.colors);
  addMesh(mesh, (tag, up) => tint(tag, up).toArray(), () => MONUMENT);
  return mesh;
}

async function addTrees(trees: ReturnType<typeof scatter>, look: Look, breathe: Breathe) {
  const { position, normal, tone } = treeMesh(trees), tint = treeTint(look);
  for (let i = 0; i < tone.length; i += 3) {
    const up = normal[i * 3 + 1];
    const [a, b, c] = [0, 1, 2].map((k) => [...position.subarray((i + k) * 3, (i + k) * 3 + 3)]);
    triangle(a, b, c, [normal[i * 3], up, normal[i * 3 + 2]], tint(tone[i], up).toArray(), PLAIN);
    if (i % 3000 === 0) await breathe();
  }
}
function dice(x: number, y: number, z: number) {
  const wave = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return wave - Math.floor(wave);
}
function smoothstep(v: number, from: number, to: number) {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Pools of light under the street lamps, painted on the ground but not on `water`. */
async function lightStreets(map: Uint8Array, city: CityData, lamp: string, water: Rgb, breathe: Breathe) {
  const color = lamp.split(",").map(Number);
  const scale = GROUND_MAP / city.size, radius = 13 * scale;
  for (const [x, y] of lampSpots(city)) {
    const cx = (x + city.size / 2) * scale, cy = (y + city.size / 2) * scale;
    for (let row = Math.max(0, Math.ceil(cy - radius)); row < Math.min(GROUND_MAP, cy + radius); row++) {
      for (let col = Math.max(0, Math.ceil(cx - radius)); col < Math.min(GROUND_MAP, cx + radius); col++) {
        const far = Math.hypot(col - cx, row - cy) / radius, i = (row * GROUND_MAP + col) * 3;
        if (far >= 1 || (map[i] === water[0] && map[i + 1] === water[1] && map[i + 2] === water[2])) continue;
        const strength = far < 0.35 ? 0.75 - (far / 0.35) * 0.37 : 0.38 * (1 - (far - 0.35) / 0.65);
        for (let k = 0; k < 3; k++) map[i + k] += (color[k] - map[i + k]) * strength;
      }
    }
    await breathe();
  }
}

/** The opening view of the page, then moved and zoomed until the model fills the card. */
function pointCamera(corners: Float32Array, materials: Float32Array, city: CityData) {
  const { eye, target } = openingView(city);
  const ahead = target.clone().sub(eye).normalize();
  const right = ahead.clone().cross(new Vector3(0, 1, 0)).normalize();
  const up = right.clone().cross(ahead);

  // On screen: x, y and the inverse of the distance, which is linear there.
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < corners.length; i += 3) {
    const a = corners[i] - eye.x, b = corners[i + 1] - eye.y, c = corners[i + 2] - eye.z;
    const near = 1 / (a * ahead.x + b * ahead.y + c * ahead.z);
    const x = (a * right.x + b * right.y + c * right.z) * near;
    const y = -(a * up.x + b * up.y + c * up.z) * near;
    const material = materials[Math.floor(i / 9) * 3];
    stock.onScreen.add(x, y, material === BANK ? near * 0.9999 : near);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  const points = stock.onScreen.data();
  // Slightly above the middle: the credit runs below the near corner of the plinth.
  const zoom = Math.min((WIDE * 0.94) / (x1 - x0), (HIGH * 0.88) / (y1 - y0));
  const left = WIDE / 2 - ((x0 + x1) / 2) * zoom, top = HIGH * 0.485 - ((y0 + y1) / 2) * zoom;
  for (let i = 0; i < points.length; i += 3) {
    points[i] = points[i] * zoom + left;
    points[i + 1] = points[i + 1] * zoom + top;
  }
  /** Direction from the eye through a sample. It advances one metre per metre of depth. */
  const ray = (col: number, row: number, out: Vector3) => {
    const x = (col + 0.5 - left) / zoom, y = (top - row - 0.5) / zoom;
    return out.set(
      ahead.x + right.x * x + up.x * y,
      ahead.y + right.y * x + up.y * y,
      ahead.z + right.z * x + up.z * y,
    );
  };
  /** Where a point falls on the card, and how near it is. */
  const project = (x: number, y: number, z: number) => {
    const a = x - eye.x, b = y - eye.y, c = z - eye.z, near = 1 / (a * ahead.x + b * ahead.y + c * ahead.z);
    return [(a * right.x + b * right.y + c * right.z) * near * zoom + left, -(a * up.x + b * up.y + c * up.z) * near * zoom + top, near];
  };
  return { points, eye, ray, project, distance: eye.distanceTo(target) };
}

/** The same scene from the sun, keeping only what is nearest to it. */
async function castShadows(
  corners: Float32Array, city: CityData, look: Look, near: Float32Array, breathe: Breathe,
  groundStart: number, dry?: (x: number, z: number) => boolean,
) {
  const { size } = city, centre = (city.terrain?.relief ?? 0) / 2;
  const sun = towardsSun(look, quarter(city));
  const right = sun.clone().cross(new Vector3(0, 1, 0)).normalize();
  const up = right.clone().cross(sun);
  const scale = SUN_MAP / (2 * Math.hypot(size * 0.75, centre)), middle = SUN_MAP / 2;
  // An empty map holds zeros, so everything has to be nearer than that.
  const base = size * 10;
  for (let i = 0; i < corners.length; i += 3) {
    const x = corners[i], y = corners[i + 1], z = corners[i + 2];
    stock.fromSun.add(
      (x * right.x + y * right.y + z * right.z) * scale + middle,
      (x * up.x + (y - centre) * up.y + z * up.z) * scale + middle,
      x * sun.x + y * sun.y + z * sun.z + base,
    );
  }
  await rasterise(stock.fromSun.data(), SUN_MAP, SUN_MAP, near, undefined, breathe, dry && ((t, col, row, depth) => {
    if (t < groundStart) return true;
    const u = (col + 0.5 - middle) / scale, v = (row + 0.5 - middle) / scale + centre * up.y;
    return dry(u * right.x + v * up.x + (depth - base) * sun.x, u * right.z + v * up.z + (depth - base) * sun.z);
  }));

  /** Distance that keeps a surface out of its own shadow. */
  const bias = 1 / scale;
  /** Share of sun that reaches a point, softened over 2 x 2 cells. */
  const sunlight = (x: number, y: number, z: number) => {
    const u = (x * right.x + y * right.y + z * right.z) * scale + middle - 0.5;
    const v = (x * up.x + (y - centre) * up.y + z * up.z) * scale + middle - 0.5;
    const col = Math.floor(u), row = Math.floor(v);
    if (col < 0 || row < 0 || col >= SUN_MAP - 1 || row >= SUN_MAP - 1) return 1;
    const depth = x * sun.x + y * sun.y + z * sun.z + base + bias;
    const a = u - col, b = v - row, i = row * SUN_MAP + col;
    const top = (near[i] <= depth ? 1 - a : 0) + (near[i + 1] <= depth ? a : 0);
    const bottom = (near[i + SUN_MAP] <= depth ? 1 - a : 0) + (near[i + SUN_MAP + 1] <= depth ? a : 0);
    return top * (1 - b) + bottom * b;
  };
  return { sun, sunlight, bias };
}

/** The lines of a drawing, a pixel wide, where nothing is in front of them. */
async function drawLines(lines: Float32Array, camera: ReturnType<typeof pointCamera>, near: Float32Array, ink: Uint8Array, breathe: Breathe) {
  for (let i = 0; i < lines.length; i += 6) {
    if (i % 6144 === 0) await breathe();
    const [ax, ay, az] = camera.project(lines[i], lines[i + 1], lines[i + 2]);
    const [bx, by, bz] = camera.project(lines[i + 3], lines[i + 4], lines[i + 5]);
    const steps = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))), beside = Math.abs(bx - ax) > Math.abs(by - ay) ? WIDE : 1;
    for (let k = 0; k <= steps; k++) {
      const t = k / (steps || 1), col = Math.floor(ax + (bx - ax) * t), row = Math.floor(ay + (by - ay) * t);
      if (col < 0 || row < 0 || col >= WIDE - 1 || row >= HIGH - 1) continue;
      const at = row * WIDE + col, close = (az + (bz - az) * t) * 1.0008;
      if (close >= near[at]) ink[at] = 1;
      if (close >= near[at + beside]) ink[at + beside] = 1;
    }
  }
}

/** Falling snow: in the air between the eye and the end of the table, so near flakes are big and soft. */
function snowfall(picture: Buffer, camera: ReturnType<typeof pointCamera>, floor: number, near: Float32Array, credit: number) {
  const { width, height } = CARD;
  const ray = new Vector3();
  let state = 11;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const NEAREST = 0.3, FARTHEST = 1.7;
  for (let n = 0; n < 1000; n++) {
    const x = random() * width, y = random() * height;
    // Not over the credit.
    if (x > width - credit - 48 && y > height - 60) continue;
    // As many per cubic metre everywhere: most of them are far away.
    const far = Math.cbrt(NEAREST ** 3 + random() * (FARTHEST ** 3 - NEAREST ** 3));
    const depth = far * camera.distance;
    const radius = (1 + random() ** 2 * 1.6) / far;
    const blurred = far < 0.65, strength = blurred ? 0.5 : 0.9, soft = blurred ? 0.9 : 0.6;
    for (let row = Math.max(0, Math.floor(y - radius)); row < Math.min(height, y + radius); row++) {
      for (let col = Math.max(0, Math.floor(x - radius)); col < Math.min(width, x + radius); col++) {
        const sample = row * SAMPLES * WIDE + col * SAMPLES;
        camera.ray(col * SAMPLES, row * SAMPLES, ray);
        const table = ray.y < 0 ? (floor - camera.eye.y) / ray.y : Infinity;
        if (depth > table || near[sample] * depth > 1) continue;
        const edge = 1 - Math.hypot(col + 0.5 - x, row + 0.5 - y) / radius;
        const cover = strength * smoothstep(edge, 0, soft);
        for (let k = 0; k < 3; k++) {
          const i = (row * width + col) * 3 + k;
          picture[i] += (255 - picture[i]) * cover;
        }
      }
    }
  }
}

export async function renderCard(city: CityData, area: Area): Promise<Buffer> {
  const breathe = breather();
  const look = LOOK[area.look], { size } = city, half = size / 2;

  // The paint of the page, with two changes: the water is marked with a colour one step away from
  // any other in the palette, and the lamps are left for later because they need a real canvas.
  const water = bytes(look.water);
  water[2] ^= 1;
  const ground = svgCanvas(GROUND_MAP, `rgb(${water})`), mask = svgCanvas(MASK, "#000");
  paintGround(ground.canvas, city, { ...look, lamps: undefined });
  await breathe();
  paintMask(mask.canvas, city);
  await breathe();

  const thick = size * 0.012, side = size * 1.035, bevel = size * 0.007;
  // Taller than in the page: on a phone the card is small and the name has to be read.
  const tall = size * 0.095;
  const deck = SLAB - thick, floor = deck - tall;
  const labelHigh = Math.round((LABEL * tall) / side);
  // Other threads paint them, while this one builds.
  const paint = Promise.all([ground.pixels(), mask.pixels(), lettering(area, LABEL, labelHigh)]);
  // A failure waits for whoever asks for the paint.
  paint.catch(() => {});

  for (const part of Object.values(stock)) part.clear();
  const shells = await addBuildings(city, look, breathe), monuments = addMonuments(city, look);
  measureCity(city, [...shells, monuments]);
  const getElevation = elevationOf(city);
  const { props, deck: tops } = propsMesh(city), prop = propTint(look), none = [0, 0, 0];
  addMesh(props, (tag) => prop(tag).toArray(), () => PLAIN);
  addMesh(tops, () => none, () => DECK);
  // Under way in the page, still here: where the page shows them first.
  const sailing = mesher();
  for (const boat of city.boats.cruising) {
    const pose = cruisePose(boat, 0);
    if (city.terrain) sailing.setElevation(getElevation(pose.x, pose.z) - BANK_HEIGHT - WATER);
    buildBoat(sailing, { ...boat, ...pose });
  }
  addMesh(sailing.data(), (tag) => prop(tag).toArray(), () => PLAIN);
  await breathe();
  const [map, green, letters] = await paint;
  if (look.lamps) await lightStreets(map, city, look.lamps, water, breathe);
  const trees = scatter(green, 3, city, 2500);
  await addTrees(trees, look, breathe);
  const soil = light(look.soil), land = light(look.land), plinth = light(look.plinth), ink = light(look.lettering);
  const banks = banksOf(city);
  addMesh(banks.earth, () => soil, () => BANK);
  addMesh(banks.crust, () => land, () => BANK);
  const sea = light(look.water);
  addMesh(banks.water, () => sea, () => SEA);
  addSquare(half, SLAB, soil, PLAIN);
  addSides(half, half, deck, SLAB, soil, PLAIN);
  addSides(side / 2, side / 2, floor, deck - bevel, plinth, PLINTH);
  addSides(side / 2, side / 2 - bevel, deck - bevel, deck, plinth, LID);
  addSquare(side / 2 - bevel, deck, plinth, LID);
  const terrain = addGround(city);
  const corners = stock.corners.data(), normals = stock.normals.data(), colors = stock.colors.data();
  const windows = stock.windows.data(), materials = stock.materials.data();
  await breathe();

  buffers ??= {
    near: new Float32Array(WIDE * HIGH),
    owner: new Int32Array(WIDE * HIGH),
    sunNear: new Float32Array(SUN_MAP * SUN_MAP),
    ink: new Uint8Array(WIDE * HIGH),
  };
  const { near, owner, sunNear, ink: strokes } = buffers;
  near.fill(0);
  owner.fill(-1);
  sunNear.fill(0);
  const camera = pointCamera(corners, materials, city);
  const mapAt = (x: number, z: number) => {
    const col = Math.min(GROUND_MAP - 1, Math.max(0, Math.floor((x / size + 0.5) * GROUND_MAP)));
    const row = Math.min(GROUND_MAP - 1, Math.max(0, Math.floor((z / size + 0.5) * GROUND_MAP)));
    return (row * GROUND_MAP + col) * 3;
  };
  const isWater = (i: number) => map[i] === water[0] && map[i + 1] === water[1] && map[i + 2] === water[2];

  const dry = city.water.length ? (x: number, z: number) => !isWater(mapAt(x, z)) : undefined;
  const direction = new Vector3();
  await rasterise(camera.points, WIDE, HIGH, near, owner, breathe, dry && ((t, col, row, inverseDepth) => {
    if (t < terrain.first) return true;
    camera.ray(col, row, direction);
    return dry(camera.eye.x + direction.x / inverseDepth, camera.eye.z + direction.z / inverseDepth);
  }));
  const { sun, sunlight, bias } = await castShadows(corners, city, look, sunNear, breathe, terrain.first, dry);
  if (look.trace) {
    strokes.fill(0);
    for (const shell of shells) await drawLines(outlines(shell, banks.crust.position, { side, top: deck, bottom: floor }), camera, near, strokes, breathe);
  }
  /** Lets others in between the steps of a long job. */
  const patiently = async <R>(steps: Generator<void, R>) => {
    for (;;) {
      const step = steps.next();
      if (step.done) return step.value;
      await breathe();
    }
  };
  const shade = await patiently(shadeOf(city, [...shells, monuments], trees, banks.crust.position));
  const spread = await patiently(tableShadow(shade, sun, floor)), tableSide = TABLE_SIDE, shadeAt = placeIn(shade);

  const sunColor = light(look.sun.color).map((v) => (v * look.sun.power) / Math.PI);
  const skyLight = light(look.ambient.sky).map((v) => (v * look.ambient.power) / Math.PI);
  const groundLight = light(look.ambient.ground).map((v) => (v * look.ambient.power) / Math.PI);
  const glass = light(look.glass), sky = bytes(look.sky), pool = bytes(look.table.pool), shadowInk = bytes(look.table.shadow);
  const shallow = light(look.shallow), sheen = light(look.sheen);
  const lampLight = light(look.street?.color ?? "#000000").map((v) => v * (look.street?.power ?? 0));

  // One set of numbers for all the samples: three million small arrays would keep the collector busy.
  const color: Rgb = [0, 0, 0], shine: Rgb = [0, 0, 0], ray = new Vector3();
  const { eye } = camera;

  /** Walls with their windows, as the shader of the page paints them: see facade.ts. */
  const facade = (t: number, x: number, y: number, z: number, local: number) => {
    const c = t * 9, w = t * 6, p = camera.points;
    // Where the point is between the corners, and so which window and storey it falls on.
    const e1x = corners[c + 3] - corners[c], e1y = corners[c + 4] - corners[c + 1], e1z = corners[c + 5] - corners[c + 2];
    const e2x = corners[c + 6] - corners[c], e2y = corners[c + 7] - corners[c + 1], e2z = corners[c + 8] - corners[c + 2];
    const dx = x - corners[c], dy = y - corners[c + 1], dz = z - corners[c + 2];
    const d11 = e1x * e1x + e1y * e1y + e1z * e1z, d12 = e1x * e2x + e1y * e2y + e1z * e2z;
    const d22 = e2x * e2x + e2y * e2y + e2z * e2z;
    const d1 = dx * e1x + dy * e1y + dz * e1z, d2 = dx * e2x + dy * e2y + dz * e2z;
    const inverse = 1 / (d11 * d22 - d12 * d12 || 1);
    const b = (d22 * d1 - d12 * d2) * inverse, a = (d11 * d2 - d12 * d1) * inverse;
    const u1 = windows[w + 2] - windows[w], u2 = windows[w + 4] - windows[w];
    const v1 = windows[w + 3] - windows[w + 1], v2 = windows[w + 5] - windows[w + 1];
    const u = windows[w] + b * u1 + a * u2, storeys = windows[w + 1] + b * v1 + a * v2;
    // How many windows and storeys go by from one sample to the next.
    const s1x = p[c + 3] - p[c], s1y = p[c + 4] - p[c + 1], s2x = p[c + 6] - p[c], s2y = p[c + 7] - p[c + 1];
    const flat = 1 / (Math.abs(s1x * s2y - s2x * s1y) || 1e-6);
    const blurU = (Math.abs(u1 * s2y - u2 * s1y) + Math.abs(u2 * s1x - u1 * s2x)) * flat;
    const blurV = (Math.abs(v1 * s2y - v2 * s1y) + Math.abs(v2 * s1x - v1 * s2x)) * flat;

    const across = Math.abs(u), house = u <= 0;
    const col = Math.floor(across), row = Math.floor(storeys), block = Math.floor(across / 64);
    const wide = house ? 0.12 : 0.18 + 0.1 * dice(block, 1, 2), high = house ? 0.18 : 0.26;
    const pane =
      (1 - smoothstep(Math.abs(across - col - 0.5), wide - blurU, wide + blurU)) *
      (1 - smoothstep(Math.abs(storeys - row - 0.5), high - blurV, high + blurV));
    const average = smoothstep(Math.max(blurU, blurV), 0.55, 1.3);
    const share = 4 * wide * high;
    const cover = storeys < 0 ? 0 : pane + (share - pane) * average;
    // Each window keeps its own light, as on the page: see facade.ts.
    const busy = look.lit * (0.35 + 0.8 * dice(block, 5, 3));
    const room = dice(col, row, block);
    const on = room < busy ? 0.62 + 0.38 * ((room * 57) % 1) : 0;
    const far = smoothstep(Math.max(blurU, blurV), 0.7, 1.6);
    const lamp = (pane * on + (share * busy * 0.75 - pane * on) * far) * (storeys < 0 ? 0 : 1), white = dice(block, 7, 4);
    const low = (0.8 + 0.2 * smoothstep(local, 0, 9)) * (1 - 0.85 * lamp);
    for (let k = 0; k < 3; k++) color[k] = (color[k] + (glass[k] - color[k]) * cover * 0.6) * low;
    shine[0] = lamp * LAMP;
    shine[1] = lamp * LAMP * (0.54 + 0.21 * white);
    shine[2] = lamp * LAMP * (0.15 + 0.25 * white);
  };
  /** The table of the page: a pool of light, the soft shadow, and the grid under a drawing. */
  const table: Rgb = [0, 0, 0], beside = new Vector3();
  const { dark: strength } = look.table;
  const lightTable = (px: number, py: number) => {
    camera.ray(px, py, ray);
    for (let k = 0; k < 3; k++) table[k] = sky[k];
    if (ray.y >= 0) return;
    const down = (floor - eye.y) / ray.y, x = (eye.x + ray.x * down) / size, z = (eye.z + ray.z * down) / size, far = x * x + z * z;
    // Fade to the sky at the crop boundary and behind the credit.
    const h = Math.min(1, Math.abs((2 * px) / WIDE - 1) / 0.7), v = Math.min(1, Math.abs((2 * py) / HIGH - 1) / 0.87);
    const lit = Math.exp(-far * POOL) * (1 - h * h * h) * (1 - v * v * v);
    let dark = 0;
    const u = (x / TABLE + 0.5) * tableSide - 0.5, w = (z / TABLE + 0.5) * tableSide - 0.5, col = Math.floor(u), row = Math.floor(w);
    if (col >= 0 && row >= 0 && col < tableSide - 1 && row < tableSide - 1) {
      const i = (row * tableSide + col) * 2, j = i + tableSide * 2, a = u - col, b = w - row;
      const cast = (spread[i] * (1 - a) + spread[i + 2] * a) * (1 - b) + (spread[j] * (1 - a) + spread[j + 2] * a) * b;
      const close = (spread[i + 1] * (1 - a) + spread[i + 3] * a) * (1 - b) + (spread[j + 1] * (1 - a) + spread[j + 3] * a) * b;
      dark = 1 - (1 - (cast / 255) * strength) * (1 - (close / 255) * strength * 0.8);
    }
    const line = look.trace ? 255 * GRID * Math.exp(-far * 0.8) * grid(px, py, x, z) : 0;
    for (let k = 0; k < 3; k++) {
      const bright = sky[k] + (pool[k] - sky[k]) * lit;
      table[k] = Math.min(255, bright + (shadowInk[k] - bright) * dark + line);
    }
  };
  /** How much of a line of the paper is at a place of the table, in sizes of the city. */
  const grid = (px: number, py: number, x: number, z: number) => {
    let wideX = 0, wideZ = 0;
    for (const [col, row] of [[px + SAMPLES, py], [px, py + SAMPLES]]) {
      camera.ray(col, row, beside);
      const down = (floor - eye.y) / beside.y;
      wideX += Math.abs((eye.x + beside.x * down) / size - x) * 10;
      wideZ += Math.abs((eye.z + beside.z * down) / size - z) * 10;
    }
    const off = (v: number) => Math.abs(v - Math.round(v));
    const major = Math.max(1 - smoothstep(off(x * 10), 0, wideX * 1.2), 1 - smoothstep(off(z * 10), 0, wideZ * 1.2));
    return major + 0.4 * Math.max(1 - smoothstep(off(x * 50), 0, wideX * 6), 1 - smoothstep(off(z * 50), 0, wideZ * 6));
  };
  /** Name and coordinates on the sides of the plinth. */
  const letter = (nx: number, nz: number, x: number, y: number, z: number) => {
    const along = (nx * -z + nz * x) / side + 0.5;
    const u = Math.min(LABEL - 1.01, Math.max(0, along * LABEL - 0.5));
    const v = Math.min(labelHigh - 1.01, Math.max(0, ((deck - y) / tall) * labelHigh - 0.5));
    const col = Math.floor(u), row = Math.floor(v), a = u - col, b = v - row, i = row * LABEL + col;
    const top = letters[i] * (1 - a) + letters[i + 1] * a;
    const bottom = letters[i + LABEL] * (1 - a) + letters[i + LABEL + 1] * a;
    const cover = (top * (1 - b) + bottom * b) / 255;
    for (let k = 0; k < 3; k++) color[k] += (ink[k] - color[k]) * cover;
  };

  const { width, height } = CARD;
  const picture = Buffer.allocUnsafe(width * height * 3);
  for (let row = 0; row < height; row++) {
    if (row % 4 === 0) await breathe();
    for (let col = 0; col < width; col++) {
      let red = 0, green = 0, blue = 0, laid = false;
      for (let s = 0; s < SAMPLES * SAMPLES; s++) {
        const px = col * SAMPLES + (s % SAMPLES), py = row * SAMPLES + Math.floor(s / SAMPLES);
        const sample = py * WIDE + px, t = owner[sample];
        camera.ray(px, py, ray);

        if (t < 0) {
          // So soft that a pixel is one colour.
          if (!laid) lightTable(px, py);
          laid = true;
          const cover = look.trace && strokes[sample] ? INK : 0;
          red += table[0] + (255 - table[0]) * cover;
          green += table[1] + (255 - table[1]) * cover;
          blue += table[2] + (255 - table[2]) * cover;
          continue;
        }
        const depth = 1 / near[sample];
        const x = eye.x + ray.x * depth, y = eye.y + ray.y * depth, z = eye.z + ray.z * depth;
        const material = materials[t * 3], onGround = material === GROUND;
        const normal = onGround ? terrain.normalAt(t, x, z) : undefined;
        const nx = normal?.x ?? normals[t * 3], ny = normal?.y ?? normals[t * 3 + 1], nz = normal?.z ?? normals[t * 3 + 2];
        const local = onGround ? 0 : y - getElevation(x, z);
        const paint = onGround || material === DECK ? mapAt(x, z) : -1;
        for (let k = 0; k < 3; k++) {
          color[k] = paint >= 0 ? LIGHT[map[paint + k]] : colors[t * 3 + k];
          shine[k] = paint >= 0 ? color[k] * look.glow * 0.4 : 0;
        }
        if (onGround) {
          const rock = exposedRock(ny, look.snow);
          color[0] *= 1 - rock * 0.68;
          color[1] *= 1 - rock * 0.65;
          color[2] *= 1 - rock * 0.6;
        }
        // The plinth is outside the map of shades, as in the page.
        const mapped = material !== LID && material !== PLINTH;
        const place = mapped ? shadeAt(x + nx * size * REACH.step, z + nz * size * REACH.step) : NOTHING, lamps = place[2];
        const open = mapped ? openness(place[0], place[1], y, shade.top, size) : 1;
        if (material === SEA) for (let k = 0; k < 3; k++) color[k] += (shallow[k] - color[k]) * place[3];
        if (material === FACADE) facade(t, x, y, z, local);
        else if (material === MONUMENT) {
          const seed = windows[t * 6];
          if (windows[t * 6 + 1] === PANE) {
            const lamp = dice(Math.floor(seed), 3, 1) <= 0.7 ? look.lit * 1.6 * LAMP : 0;
            shine[0] = lamp;
            shine[1] = lamp * 0.7;
            shine[2] = lamp * 0.36;
          } else if (seed && Math.abs(ny) < 0.5) facade(t, x, y, z, local);
          else if (Math.abs(ny) < 0.5) for (let k = 0; k < 3; k++) color[k] *= 0.8 + 0.2 * smoothstep(local, 0, 9);
          const flood = look.monuments.flood * open * (1.3 - 0.5 * smoothstep(local, 0, FLOOD_HEIGHT)) * (1 - 0.6 * Math.max(0, ny));
          shine[0] += color[0] * flood;
          shine[1] += color[1] * flood * 0.84;
          shine[2] += color[2] * flood * 0.62;
        }
        else if (material === PLINTH) {
          letter(nx, nz, x, y, z);
          for (let k = 0; k < 3; k++) shine[k] = color[k] * look.glow;
        }

        if (look.street && lamps && local >= -0.5) {
          const glow = lamps * Math.exp(-Math.max(0, local) / LAMP_HEIGHT) * (local > 2 ? 1 - 0.85 * Math.max(0, ny) : 1);
          for (let k = 0; k < 3; k++) shine[k] += color[k] * lampLight[k] * glow;
        }
        if (material === SEA) {
          const away = (1 + ray.y / ray.length()) ** 3;
          for (let k = 0; k < 3; k++) shine[k] += sheen[k] * away + lampLight[k] * lamps * MIRROR;
        }

        const slope = nx * sun.x + ny * sun.y + nz * sun.z;
        const reached = material === LID ? 1 : sunlight(x + nx * bias, y + ny * bias, z + nz * bias);
        const direct = slope > 0 ? slope * reached * (1 - SOFTBOX + SOFTBOX * open) : 0;
        const upwards = 0.5 * ny + 0.5;
        for (let k = 0; k < 3; k++) {
          const around = groundLight[k] + (skyLight[k] - groundLight[k]) * upwards;
          color[k] = color[k] * (around * open + sunColor[k] * direct) + shine[k];
        }
        mapTones(color);
        const cover = look.trace && strokes[sample] ? INK : 0;
        red += shown(color[0], cover);
        green += shown(color[1], cover);
        blue += shown(color[2], cover);
      }
      const i = (row * width + col) * 3, n = SAMPLES * SAMPLES;
      picture[i] = red / n;
      picture[i + 1] = green / n;
      picture[i + 2] = blue / n;
    }
  }
  const credit = await word(creditOf(city), 15), pen = bytes(look.ink);
  if (look.snow) snowfall(picture, camera, floor, near, credit.width);
  write(picture, credit, width - 28 - credit.width, height - 24 - credit.height, pen, 0.7);
  return jpeg(picture);
}

/** What a link shows while its model is not ready: the name and the coordinates of that same place, never another one. */
export async function renderNameCard(area: Area): Promise<Buffer> {
  const { width, height } = CARD, look = LOOK[area.look], pen = bytes(look.ink), room = width - 160;
  const picture = Buffer.alloc(width * height * 3, Buffer.from(bytes(look.sky)));
  const middle = (text: Word, y: number, strength: number) =>
    write(picture, text, Math.round((width - text.width) / 2), Math.round(y - text.height / 2), pen, strength);
  // The coordinates go first, as in `lettering`: they load the Latin font.
  const where = await word(coordinates(area), area.name ? 40 : 72);
  if (area.name) {
    let name = await word(area.name, 104);
    if (name.width > room) name = await word(area.name, (104 * room) / name.width);
    middle(name, height * 0.45, 1);
    middle(where, height * 0.62, 0.7);
  } else middle(where, height / 2, 1);
  return jpeg(picture);
}

/** Puts a text on the picture, which has room for all of it. */
function write(picture: Buffer, text: Word, left: number, top: number, pen: Rgb, strength: number) {
  for (let y = 0; y < text.height; y++) {
    for (let x = 0; x < text.width; x++) {
      const i = ((top + y) * CARD.width + left + x) * 3, cover = (text.data[y * text.width + x] / 255) * strength;
      for (let k = 0; k < 3; k++) picture[i + k] += (pen[k] - picture[i + k]) * cover;
    }
  }
}

const jpeg = (picture: Buffer) =>
  sharp(picture, { raw: { ...CARD, channels: 3 } }).jpeg({ quality: 88, chromaSubsampling: "4:4:4" }).toBuffer();

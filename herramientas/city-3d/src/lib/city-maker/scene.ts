import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { areaQuery, coordinates, sameSquare, type Area } from "./area";
import { blankSheet, emptyModel, emptyShadow } from "./arrival";
import { exposedRock, surfaceOf } from "./surface";
import { BANK, elevationOf } from "./terrain";
import { SLAB } from "./banks";
import { WATER } from "./buildings";
import { deckAt } from "./decks";
import { drivesOnLeft } from "./driving-side";
import { grounded, rising, studioTable, uniforms, type Uniforms } from "./facade";
import { paintGround, plantTrees } from "./ground";
import { carFleet, sailing, snowfall } from "./life";
import { daylight } from "./daylight";
import { LOOK, type Look } from "./looks";
import { geometryOf } from "./buffer-geometry";
import { creditOf } from "./credit";
import type { PrintMesh, PrintInput } from "./print";
import type { Model } from "./prepare";
import { INK, outlines } from "./outline";
import { atOnce, shadeOf, tableShadow, TABLE_SIDE } from "./shade";
import { planTraffic, type Trip } from "./streets";
import { buildingTint, landmarkTint, propTint } from "./tint";
import type { CityData } from "./tiles";
import { treeMesh, treeTint } from "./trees";
import { boxOf, openingView, outline, quarter, sweptBox, towardsSun, uprightView, waitingOutline, waitingView, type Box } from "./view";

const GROW_SECONDS = 1.75;
/** A city goes away faster than it comes: the next one may be ready. */
const SINK_SECONDS = 0.45;
/** The camera takes this long to its new place, and longer from the other side. */
const GLIDE_SECONDS = 2.2;
/** How fast the model turns by itself, in the units of OrbitControls and in radians a second. */
const CALM = 0.45, DRIFT = (CALM * 2 * Math.PI) / 60;
const MOST_CARS = 300;
/** Milliseconds per frame to plan the traffic. */
const PLAN_SLICE = 8;
/** Milliseconds between frames of a calm touch screen, to spare the battery, and when to give up sharpness. */
const TOUCH_FRAME = 1000 / 30;
const SLOW_FRAME = 40;

function disposeAll(root: T.Object3D) {
  const materials = new Set<T.MeshStandardMaterial>();
  root.traverse((o) => {
    if (!(o instanceof T.Mesh || o instanceof T.LineSegments)) return;
    o.geometry.dispose();
    if (o instanceof T.Mesh) o.customDepthMaterial?.dispose();
    for (const m of [o.material].flat()) materials.add(m);
  });
  for (const material of materials) {
    material.map?.dispose();
    material.dispose();
  }
}

/** The city as an architect's model: buildings, ground and water on a lettered plinth. */
function buildModel({ city, shell, marks, props, deck, banks, trees: planted, shade: shaded }: Model, area: Area, shared: Uniforms, detail: number) {
  const group = new T.Group();
  // Kept in the exported file: the data licence (ODbL) asks for it.
  group.userData = { attribution: creditOf(city, ["OpenMapTiles", "OpenFreeMap"]), source: "https://projects.danimarin.dev/city" };
  const add = (name: string, geometry: T.BufferGeometry, material: T.Material, cast = true) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const solid = (roughness = 0.9) => grounded(new T.MeshStandardMaterial({ roughness }), shared);

  const grown = (name: string, geometry: T.BufferGeometry, windows: boolean, monument = false) => {
    const material = rising(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), shared, windows, monument);
    add(name, geometry, material).customDepthMaterial = rising(new T.MeshDepthMaterial(), shared);
  };
  const buildings = geometryOf(shell);
  if (city.blocks.length) grown("buildings", buildings, true);
  const monuments = geometryOf(marks);
  if (marks.tags.length) grown("monuments", monuments, true, true);

  const things = geometryOf(props);
  // Bridges and boats belong to the ground: they do not rise with the buildings.
  if (props.tags.length) add("props", things, grounded(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), shared));

  const trees = planted ?? plantTrees(city, detail > 2048 ? 3500 : 1500);
  const grove = trees.length ? treeMesh(trees) : undefined;
  const wood = grove && geometryOf(grove);
  if (wood) grown("trees", wood, false);

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = detail;
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  // Streets, paths and parks share the UVs of every triangle, with no second layer to flicker.
  const surface = grounded(new T.MeshStandardMaterial({ map, emissiveMap: map, vertexColors: true, roughness: 0.95, alphaTest: 0.5 }), shared);
  const ground = surfaceOf(city), positions = ground.attributes.position;
  const slopes = new T.BufferAttribute(new Float32Array(positions.count * 3), 3);
  ground.setAttribute("color", slopes);
  add("ground", ground, surface);
  if (deck.tags.length) {
    const bridges = geometryOf(deck);
    bridges.attributes.color.array.fill(1);
    bridges.computeVertexNormals();
    add("bridges", bridges, surface);
  }
  const sea = banks.water.tags.length ? grounded(new T.MeshStandardMaterial({ roughness: 0.22 }), shared, true) : undefined;
  if (sea) add("water", geometryOf(banks.water, false), sea, false);
  const soil = solid(), crust = solid();
  // Many buildings rise straight from a canal: their walls win over the bank behind.
  for (const m of [soil, crust]) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  add("banks", geometryOf(banks.earth, false), soil);
  const rim = geometryOf(banks.crust, false);
  add("crust", rim, crust);
  const relief = group.children.slice();
  const thick = city.size * 0.012, tall = city.size * 0.055, side = city.size * 1.035, depth = SLAB;
  add("soil", new T.BoxGeometry(city.size, thick, city.size).translate(0, depth - thick / 2, 0), soil);

  const label = document.createElement("canvas");
  label.width = 2048;
  label.height = Math.round((2048 * tall) / side);
  const letters = new T.CanvasTexture(label);
  letters.colorSpace = T.SRGBColorSpace;
  letters.anisotropy = 8;
  const front = new T.MeshStandardMaterial({ map: letters, emissiveMap: letters, roughness: 0.7 });
  const plain = new T.MeshStandardMaterial({ roughness: 0.7 });
  const bottom = depth - thick - tall, bevel = city.size * 0.007;
  const plinth = new T.Mesh(
    new T.BoxGeometry(side, tall - bevel, side).translate(0, bottom + (tall - bevel) / 2, 0),
    [front, front, plain, plain, front, front],
  );
  // A bevelled lid. It takes no shadows: towers would leave a dashed line on the narrow ledge.
  const lid = new T.CylinderGeometry((side / 2 - bevel) * Math.SQRT2, (side / 2) * Math.SQRT2, bevel, 4)
    .rotateY(Math.PI / 4).translate(0, bottom + tall - bevel / 2, 0).toNonIndexed();
  lid.computeVertexNormals();
  add("lid", lid, plain).receiveShadow = false;
  plinth.name = "plinth";
  plinth.castShadow = true;
  group.add(plinth);

  const paintSurfaces = (look: Look) => {
    paintGround(canvas, city, look);
    map.needsUpdate = true;
    surface.emissive.set("#fff");
    surface.emissiveIntensity = look.glow * 0.4;
    front.emissive.set("#fff");
    front.emissiveIntensity = look.glow;
    sea?.color.set(look.water);
    for (let i = 0; i < slopes.count; i++) {
      const up = ground.attributes.normal.getY(i);
      const rock = exposedRock(up, look.snow);
      slopes.setXYZ(i, 1 - rock * 0.68, 1 - rock * 0.65, 1 - rock * 0.6);
    }
    slopes.needsUpdate = true;
    soil.color.set(look.soil);
    crust.color.set(look.land);
    plain.color.set(look.plinth);

    const tint = buildingTint(look);
    const color = buildings.attributes.color as T.BufferAttribute;
    shell.tags.forEach((tag, i) => {
      const c = tint(tag);
      color.setXYZ(i, c.r, c.g, c.b);
    });
    color.needsUpdate = true;
    const prop = propTint(look), painted = things.attributes.color as T.BufferAttribute;
    props.tags.forEach((tag, i) => {
      const c = prop(tag);
      painted.setXYZ(i, c.r, c.g, c.b);
    });
    painted.needsUpdate = true;
    const own = landmarkTint(look, marks.colors), stone = monuments.attributes.color as T.BufferAttribute;
    for (let i = 0; i < marks.tags.length; i += 3) {
      const c = own(marks.tags[i], marks.normal[i * 3 + 1]);
      for (let k = i; k < i + 3; k++) stone.setXYZ(k, c.r, c.g, c.b);
    }
    stone.needsUpdate = true;
    const leaf = treeTint(look);
    const leaves = wood?.attributes.color as T.BufferAttribute | undefined;
    grove?.tone.forEach((tone, i) => {
      const c = leaf(tone, grove.normal[i * 3 + 1]);
      leaves!.setXYZ(i, c.r, c.g, c.b);
    });
    if (leaves) leaves.needsUpdate = true;
  };
  let painted: Look | undefined;
  const paint = (look: Look) => {
    group.name = `${area.name} in 3D`;
    // The reverse geocoder may have changed just the lettering.
    if (look !== painted) paintSurfaces(look);
    painted = look;
    const ctx = label.getContext("2d")!;
    const { width: w, height: h } = label;
    ctx.fillStyle = look.plinth;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = look.lettering;
    ctx.textBaseline = "middle";
    const family = getComputedStyle(document.body).fontFamily;
    ctx.font = `500 ${h * 0.3}px ${family}`;
    ctx.textAlign = "right";
    const where = coordinates(area);
    ctx.fillText(where, w - h * 0.45, h * 0.53);
    const room = w - h * 1.6 - ctx.measureText(where).width;
    ctx.font = `700 ${h * 0.58}px ${family}`;
    ctx.textAlign = "left";
    ctx.fillText(area.name, h * 0.45, h * 0.53, room);
    letters.needsUpdate = true;
  };

  // Lines for the drawing alone, made when it is asked for. They stay out of the exported file.
  const sketch = new T.Group();
  const draft = (on: boolean) => {
    if (on && !sketch.children.length) {
      const lines = outlines(shell, rim.attributes.position.array, { side, top: depth - thick, bottom });
      const pen = rising(new T.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: INK }), shared);
      sketch.add(new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(lines, 3)), pen));
    }
    sketch.visible = on;
  };
  const shade = shaded ?? atOnce(shadeOf(city, [shell, marks], trees, banks.crust.position));
  const shades = new T.DataTexture(shade.cells, shade.side, shade.side);
  shades.magFilter = shades.minFilter = T.LinearFilter;
  shades.needsUpdate = true;
  // Vertex shaders use local height above the street for growth and night lighting.
  const width = (city.terrain?.segments ?? 0) + 1;
  const levels = new Uint16Array(width * width);
  city.terrain?.heights.forEach((y, i) => levels[i] = T.DataUtils.toHalfFloat(y));
  const terrain = new T.DataTexture(levels, width, width, T.RedFormat, T.HalfFloatType);
  terrain.magFilter = terrain.minFilter = T.LinearFilter;
  terrain.needsUpdate = true;
  // Share the positions with Three.js, but leave colours, textures and normals out of the worker message.
  const shape = ({ position, index }: PrintMesh) => ({ position, index });
  const print: PrintInput = {
    size: city.size, terrain: city.terrain, lines: city.lines, credit: creditOf(city),
    water: shape(banks.water), buildings: [shell, marks, deck].map(shape),
  };
  return { group, paint, print, floor: bottom, shade, shades, terrain, sketch, draft, relief, positions: positions.array };
}

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

/** A model with all that the scene needs to know about it. `empty`: a base that waits for its city. */
type Staged = {
  kit: ReturnType<typeof buildModel>; area: Area; city: CityData; points: T.Vector3[]; empty: boolean;
  /** What it casts on the table in its look. */
  shadow?: T.DataTexture;
};

/** Gives a model the look of its area, with all that takes time: what follows has to run without a jerk. */
function dress(s: Staged) {
  const { kit } = s, look = LOOK[s.area.look];
  kit.paint(look);
  kit.draft(!!look.trace);
  s.shadow?.dispose();
  const shadow = s.empty ? emptyShadow() : atOnce(tableShadow(kit.shade, towardsSun(look, quarter(s.city)), kit.floor));
  s.shadow = new T.DataTexture(shadow, TABLE_SIDE, TABLE_SIDE, T.RGFormat);
  s.shadow.magFilter = s.shadow.minFilter = T.LinearFilter;
  s.shadow.needsUpdate = true;
}

function discard({ kit, shadow }: Staged) {
  disposeAll(kit.group);
  disposeAll(kit.sketch);
  kit.shades.dispose();
  kit.terrain.dispose();
  shadow?.dispose();
}
/** Pixels around the model, on each side of the screen. */
type Room = { top: number; bottom: number; side: number };

/** Points a lens so that `box` fills what `room` leaves of a screen, whatever its shape. */
function aimLens(camera: T.PerspectiveCamera, [x0, x1, y0, y1]: Box, w: number, h: number, { top, bottom, side }: Room) {
  const free = Math.max(h - top - bottom, h * 0.3);
  const scale = Math.min((w - side * 2) / (x1 - x0), free / (y1 - y0));
  camera.aspect = w / h;
  camera.fov = T.MathUtils.radToDeg(2 * Math.atan(h / 2 / scale));
  camera.setViewOffset(w, h, ((x0 + x1) / 2) * scale, h / 2 - ((y0 + y1) / 2) * scale - top - free / 2, w, h);
}

/**
 * `margins` tells how much of the canvas is under the controls, in CSS pixels.
 * `veil` is a canvas right over the other, to fade from one look to the next.
 * `onLost` is called with true when the graphics card drops the page, and with false when it is back.
 */
export function createCityScene(
  canvas: HTMLCanvasElement,
  veil: HTMLCanvasElement,
  margins: () => { top: number; bottom: number },
  onLost?: (lost: boolean) => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = T.NeutralToneMapping;
  const small = matchMedia("(pointer: coarse)").matches;
  // Keep the rise and camera move in sync, with a shorter transition on touch screens.
  const transition = small ? 0.55 : 1;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const detail = Math.min(small ? 2048 : 4096, renderer.capabilities.maxTextureSize);

  const scene = new T.Scene();
  scene.background = new T.Color();
  const camera = new T.PerspectiveCamera(26, 1, 10, 20000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.maxPolarAngle = 1.45;
  controls.autoRotateSpeed = CALM;
  controls.autoRotate = !still;
  /** A finger or a button is down on the model, and when it was last touched. */
  let held = false, touched = -Infinity;
  const takeOver = () => {
    controls.autoRotate = false;
    touched = performance.now();
    // The camera goes on to its distance, or a tower would not fit, but it turns no further.
    if (glide) glide.around = glide.over = 0;
    // Two images at different angles look like a fault.
    fading?.updatePlaybackRate(5);
  };
  controls.addEventListener("start", () => {
    held = true;
    takeOver();
  });
  controls.addEventListener("end", () => {
    held = false;
    touched = performance.now();
  });

  const sun = new T.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 2048 : 4096);
  const ambient = new T.HemisphereLight();
  const studio = studioTable();
  const table = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), studio.material);
  // Neither snow nor cars belong to the model: they stay out of the exported file.
  const snow = snowfall(small ? 900 : 2200);
  const cars = carFleet(MOST_CARS);
  const boats = sailing();
  const shared = uniforms();
  studio.uniforms.uGrow = shared.uGrow;
  const sheet = blankSheet(shared);
  scene.add(sun, sun.target, ambient, table, snow.points, cars.group, boats.group, sheet.mesh);

  /** What is on screen, and what takes its place once the city has gone down. */
  let stage: Staged | undefined, next: Staged | undefined;
  /** How much of the city stands, from 0 to 1, and where that is going. */
  let grown = 0, goal = 0;
  /** What the lens has to frame and the room for it, which the controls over the canvas may change. */
  let box: Box = [-1, 1, -1, 1], room: Room = { top: 0, bottom: 0, side: 0 };
  /** Where the camera looks at the whole model from. Zooming is measured against it. */
  let home = waitingView(1);
  /** A move of the camera still to finish: how far round, over, away and along, and between which frames. */
  let glide: { at: number; seconds: number; around: number; over: number; away: number; along: T.Vector3; from: Box; to: Box } | undefined;
  let fading: Animation | undefined;
  /** The look that was asked for, until it is painted. */
  let wish: { area: Area; done?: () => void } | undefined, wishing = 0;
  let frame = 0, last = 0, dirty = true, lost = false;
  /**
   * The first visit ever has to compile every shader, which takes seconds. Drawing would hold the page
   * all that time, and nobody could type: nothing is drawn until the graphics card is done on its own.
   */
  let warm = false, disposed = false;
  let ready: Promise<void> | undefined;
  const warmUp = async () => {
    // A boat for a moment: some cities have them, and an empty base does not.
    boats.follow([{ x: 0, z: 0, dx: 0, dz: 1, half: 1, turn: 1, from: 0, length: 17, width: 5, paint: 0 }]);
    const compiled = renderer.compileAsync(scene, camera);
    boats.follow([]);
    // Should a driver never say that it is done, or fail to, drawing makes it finish.
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([compiled, new Promise((resolve) => (timer = setTimeout(resolve, 8000)))]);
    } catch (error) {
      console.error(error);
    }
    clearTimeout(timer);
    if (disposed) return;
    warm = true;
    fit();
    onVisibility();
    draw();
  };
  /** Seconds that snow and cars have been moving, and since the cars came out. */
  let clock = 0, driving = 0;
  /** The traffic being planned, if any. A new city drops the plan of the old one. */
  let plan: Generator<void, Trip[]> | undefined;
  let ratio = Math.min(devicePixelRatio, small ? 1.75 : 2);
  /** Average milliseconds between frames, over so many of them. */
  let pace = 0, paced = 0;

  const roomNow = (): Room => {
    const { clientWidth: w, clientHeight: h } = canvas, { top, bottom } = margins();
    const air = Math.min(w, h) * 0.02;
    return { top: top + air, bottom: bottom + air, side: Math.max(8, w * 0.02) };
  };
  const frameModel = () => {
    aimLens(camera, box, canvas.clientWidth, canvas.clientHeight, room);
    dirty = true;
  };
  const fit = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h || lost) return;
    renderer.setDrawingBufferSize(w, h, ratio);
    room = roomNow();
    frameModel();
  };
  const draw = () => {
    dirty = false;
    if (!lost && stage && warm) renderer.render(scene, camera);
  };
  const watch = new ResizeObserver(() => {
    if (!stage || lost) return;
    fit();
    // Resizing clears the canvas: waiting for the next frame would show it blank.
    draw();
  });
  watch.observe(canvas);
  controls.addEventListener("change", () => (dirty = true));

  /** Cars grow as they come out, and leave before the buildings do. */
  const carsOut = () => (still ? 1 : Math.min(1, driving) * T.MathUtils.clamp((grown - 0.6) / 0.4, 0, 1));
  const light = (look: Look, size: number, turn: number, movingSun = false) => {
    (scene.background as T.Color).set(look.sky);
    sun.color.set(look.sun.color);
    sun.intensity = look.sun.power;
    const rise = stage!.city.terrain?.relief ?? 0;
    sun.target.position.y = rise / 2;
    sun.position.copy(towardsSun(look, turn)).multiplyScalar(size * 2 + rise).add(sun.target.position);
    const box = sun.shadow.camera;
    box.left = box.bottom = -Math.hypot(size * 0.75, rise / 2);
    box.right = box.top = -box.left;
    box.near = size * 0.5;
    box.far = size * 4 + rise * 2;
    box.updateProjectionMatrix();
    const texel = (2 * box.right) / sun.shadow.mapSize.x;
    sun.shadow.normalBias = texel;
    sun.shadow.bias = -texel / (box.far - box.near);
    sun.shadow.radius = 0.7;
    ambient.color.set(look.ambient.sky);
    ambient.groundColor.set(look.ambient.ground);
    ambient.intensity = look.ambient.power;
    studio.paint(look);
    studio.uniforms.uShadow.value = stage!.shadow!;
    shared.uLamp.value.set(look.street?.color ?? "#000").multiplyScalar(look.street?.power ?? 0);
    shared.uShallow.value.set(look.shallow);
    shared.uSheen.value.set(look.sheen);
    shared.uGlass.value.set(look.glass);
    shared.uLit.value = look.lit;
    shared.uFlood.value = look.monuments.flood;
    snow.points.visible = !!look.snow;
    cars.light(look.lit > 0, look.trace, look.glow);
    // The animation loop already moves the cars. Boat colours stay in the Day palette.
    if ((!movingSun || still) && cars.moving()) cars.draw(clock, carsOut());
    if (!movingSun) boats.paint(propTint(look));
    sheet.paint(look);
    renderer.shadowMap.needsUpdate = true;
    dirty = true;
  };

  const onContextLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    stopCycle();
    cancelAnimationFrame(frame);
    onLost?.(true);
  };
  const onContextRestored = () => {
    lost = false;
    // The view may have changed size while the context was gone.
    fit();
    last = pace = paced = 0;
    onVisibility();
    renderer.shadowMap.needsUpdate = true;
    dirty = true;
    onLost?.(false);
  };
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  /** Plans the traffic a little per frame: at once it would freeze a phone for half a second. */
  const advancePlan = () => {
    const until = performance.now() + PLAN_SLICE;
    while (plan && performance.now() < until) {
      const step = plan.next();
      if (!step.done) continue;
      plan = undefined;
      const city = stage!.city, deck = deckAt(city.decks), ground = elevationOf(city);
      cars.follow(step.value, (p) => deck(p) + ground(...p));
      driving = 0;
      cars.draw(clock, still ? 1 : 0);
      dirty = true;
    }
  };
  /** Raises the city to a share of its height, with what stands on the ground beside the buildings. */
  const raise = (share: number) => {
    shared.uGrow.value = share;
    sheet.mesh.visible = share < 0.64;
    const height = Math.max(0.001, ease(T.MathUtils.clamp((share - 0.3) / 0.6, 0, 1)));
    // Raise the relief as one solid from the slab. The plinth and lettering stay fixed.
    const lift = stage?.city.terrain ? Math.max(0.001, ease(Math.min(1, share / 0.55))) : 1;
    for (const mesh of stage?.kit.relief ?? []) {
      mesh.scale.y = lift;
      mesh.position.y = SLAB * (1 - lift);
    }
    boats.group.scale.y = lift * height;
    boats.group.position.y = SLAB * (1 - lift);
    // The ink of a drawing goes too: plans of two cities would change places at once.
    const ink = stage?.city.terrain ? T.MathUtils.smoothstep(share, 0.55, 0.75) : Math.min(1, share * 5);
    for (const { material } of (stage?.kit.sketch.children ?? []) as T.LineSegments[]) (material as T.Material).opacity = INK * ink;
    for (const name of ["props", "bridges"]) stage?.kit.group.getObjectByName(name)?.scale.setY(height * lift);
    renderer.shadowMap.needsUpdate = true;
    dirty = true;
  };

  const offset = new T.Vector3(), sphere = new T.Spherical();
  /** Moves the camera round its target by a share of a glide. */
  const move = (around: number, over: number, away: number, along: T.Vector3) => {
    sphere.setFromVector3(offset.copy(camera.position).sub(controls.target));
    sphere.theta += around;
    sphere.phi += over;
    sphere.radius += away;
    controls.target.add(along);
    camera.position.setFromSpherical(sphere).add(controls.target);
    camera.lookAt(controls.target);
  };
  /** Sends the camera to where `home` is, or only as far away as it when `turning` is false. */
  const glideHome = (turning: boolean, duration?: number) => {
    const now = new T.Spherical().setFromVector3(offset.copy(camera.position).sub(controls.target));
    const then = new T.Spherical().setFromVector3(offset.copy(home.eye).sub(home.target));
    let around = then.theta - now.theta;
    around -= Math.round(around / (2 * Math.PI)) * 2 * Math.PI;
    const seconds = duration ?? (turning ? GLIDE_SECONDS + Math.abs(around) * 0.35 : SINK_SECONDS * 2) * transition;
    // The model turns by itself all the while.
    if (controls.autoRotate) around += DRIFT * seconds;
    const to = sweptBox(stage!.points, home.eye, home.target);
    glide = {
      at: 0, seconds, around: turning ? around : 0, over: turning ? then.phi - now.phi : 0, away: then.radius - now.radius,
      along: home.target.clone().sub(controls.target), from: box, to,
    };
    if (still) advanceGlide(Infinity);
  };
  const step = new T.Vector3();
  const advanceGlide = (seconds: number) => {
    if (!glide) return;
    const before = ease(glide.at);
    glide.at = Math.min(1, glide.at + seconds / glide.seconds);
    const part = ease(glide.at) - before;
    move(glide.around * part, glide.over * part, glide.away * part, step.copy(glide.along).multiplyScalar(part));
    // The frame opens faster than the camera turns: towers are up before it stops.
    const { from, to } = glide, opened = ease(Math.min(1, glide.at * 1.6));
    box = from.map((v, i) => v + (to[i] - v) * opened) as Box;
    frameModel();
    if (glide.at === 1) glide = undefined;
  };

  /** Puts a model on the table in place of the last one, which has no city standing on it by now. */
  const enter = (arriving: Staged) => {
    const leaving = stage;
    try {
      place(arriving, leaving);
    } finally {
      // Only now: what the new model shares with the old one, such as shaders, stays in the card.
      // Should the new one fail halfway, the old one still has to go.
      if (leaving) discard(leaving);
    }
  };
  const place = (arriving: Staged, leaving: Staged | undefined) => {
    stage = arriving;
    next = undefined;
    const { city, area, kit, empty } = arriving, { size } = city;
    scene.add(kit.group, kit.sketch);
    if (leaving) {
      scene.remove(leaving.kit.group, leaving.kit.sketch);
      // The new base takes the place of the old one on screen, whatever its size. Being square, it can also
      // turn along with the sun, which goes where the front of the monument is.
      const turned = ((quarter(leaving.city) - quarter(city)) * Math.PI) / 2;
      for (const v of [camera.position, controls.target]) {
        v.multiplyScalar(size / leaving.city.size).applyAxisAngle(camera.up, turned);
      }
    } else {
      const { eye, target } = waitingView(size);
      camera.position.copy(eye);
      controls.target.copy(target);
      box = sweptBox(arriving.points, eye, target);
    }
    camera.lookAt(controls.target);
    home = empty ? waitingView(size) : openingView(city);
    plan = empty ? undefined : planTraffic(city, Math.min(MOST_CARS, size / 4), drivesOnLeft(area));
    cars.follow([]);
    const ground = elevationOf(city);
    boats.follow(city.boats.cruising, city.terrain ? (x, z) => ground(x, z) - BANK - WATER : undefined);
    snow.fit(size * 1.05, Math.max(size * 0.4, city.tallest * 1.15));
    table.scale.setScalar(size * 12);
    table.position.y = kit.floor;
    sheet.fit(size, 3.15);
    studio.uniforms.uSpan.value = size;
    shared.uShade.value = kit.shades;
    shared.uTerrain.value = kit.terrain;
    shared.uTop.value = kit.shade.top;
    shared.uHalf.value = size / 2;
    const far = home.eye.distanceTo(home.target);
    controls.minDistance = size * 0.15;
    // Never too tight for the glide, nor so loose that the model gets lost.
    controls.maxDistance = Math.max(far * 1.6, camera.position.distanceTo(controls.target));
    controls.cursor.copy(home.target);
    controls.maxTargetRadius = size * 0.6;
    camera.near = size / 100;
    camera.far = size * 14;
    goal = empty ? 0 : 1;
    grown = still ? goal : 0;
    if (!held) controls.autoRotate = !still;
    raise(grown);
    glideHome(!empty && !held);
    fit();
    light(LOOK[area.look], size, quarter(city));
    onVisibility();
    draw();
  };
  /** Prepares a model, to enter as soon as the one on screen has gone down. */
  const stageNext = (data: Model, area: Area, empty: boolean) => {
    // The model reads its area again whenever it is painted: see grantWish.
    const own = { ...area }, { city, shell, marks } = data, kit = buildModel(data, own, shared, empty ? 64 : detail);
    const arriving: Staged = { kit, area: own, city, points: [], empty };
    try {
      arriving.points = empty ? waitingOutline(city.size, kit.floor) : outline(city.size, kit.floor, [shell.position, marks.position, kit.positions]);
      dress(arriving);
    } catch (error) {
      discard(arriving);
      throw error;
    }
    if (next) discard(next);
    next = arriving;
    if (!stage || (warm && (still || grown === 0))) enter(next);
  };

  let cycle: { start: number; ratio: number; recording: boolean; finish: () => void } | undefined;
  const stopCycle = () => {
    if (!cycle || !stage) return;
    const saved = cycle;
    cycle = undefined;
    saved.finish();
    if (ratio !== saved.ratio) {
      ratio = saved.ratio;
      fit();
    }
    pace = paced = 0;
    studio.uniforms.uCast.value = 1;
    stage.kit.paint(LOOK[stage.area.look]);
    stage.kit.draft(!!LOOK[stage.area.look].trace);
    light(LOOK[stage.area.look], stage.city.size, quarter(stage.city));
  };

  /** Fade from the frame on screen, even halfway through playback. */
  const grantWish = () => {
    cancelAnimationFrame(wishing);
    if (!wish) return;
    const { area, done } = wish;
    wish = undefined;
    if (cycle && stage && sameSquare(stage.area, area) && stage.area.look === area.look && stage.area.name !== area.name) {
      // A late reverse geocode only changes the lettering.
      stage.area.name = area.name;
      stage.kit.paint(LOOK.day);
      dirty = true;
      done?.();
      return;
    }
    const change = stage && (cycle || stage.area.look !== area.look);
    const ink = change && !still && !lost && !document.hidden ? veil.getContext("2d") : null;
    if (ink) {
      draw();
      veil.width = canvas.width;
      veil.height = canvas.height;
      ink.drawImage(canvas, 0, 0);
      fading?.cancel();
      fading = veil.animate({ opacity: [1, 0] }, { duration: 450, easing: "ease-in-out", fill: "backwards" });
      fading.pause();
    }
    try {
      stopCycle();
      for (const s of [stage, next]) {
        if (!s) continue;
        // A city on its way out keeps its name.
        Object.assign(s.area, sameSquare(s.area, area) ? area : { look: area.look });
        dress(s);
      }
      if (stage) light(LOOK[area.look], stage.city.size, quarter(stage.city));
      raise(grown);
      draw();
      done?.();
    } finally {
      // Or the copy of the last frame would stay over the view.
      fading?.play();
    }
  };

  /** Fewer pixels when the frames come late. */
  const keepPace = (elapsed: number) => {
    // A longer gap is a hidden tab or a new city, not a slow card.
    if (elapsed > 250) return;
    paced++;
    pace += (elapsed - pace) / Math.min(paced, 30);
    if (paced < 45 || pace < SLOW_FRAME || ratio <= 1) return;
    ratio = Math.max(1, ratio * 0.8);
    pace = paced = 0;
    fit();
  };

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (!cycle?.recording) renderFrame(now);
  };
  const renderFrame = (now: number, sample?: { progress: number; seconds: number }) => {
    if (lost || !stage) return;
    const busy = grown !== goal || !!glide;
    if (plan && !busy) advancePlan();
    const elapsed = now - last;
    // Frames do not land exactly on time: a few milliseconds early is fine.
    if (!sample && small && !busy && !held && now - touched > 1200 && elapsed < TOUCH_FRAME - 4) return;
    last = now;
    const seconds = sample?.seconds ?? Math.min(elapsed / 1000, 0.1);
    if (grown !== goal) {
      const step = seconds / transition;
      grown = grown < goal ? Math.min(goal, grown + step / GROW_SECONDS) : Math.max(goal, grown - step / SINK_SECONDS);
      raise(grown);
    }
    if (next && grown === 0) enter(next);
    advanceGlide(seconds);
    if (cycle) {
      const progress = sample?.progress ?? (now - cycle.start) / 10000;
      if (!sample && progress >= 1) stopCycle();
      else {
        const look = daylight(Math.max(0, progress));
        light(look, stage.city.size, quarter(stage.city), true);
        const page = canvas.closest<HTMLElement>(".maker");
        page?.style.setProperty("--cycle-sky", look.sky);
        page?.style.setProperty("--cycle-ink", look.ink);
      }
    }
    const { top, bottom, side } = roomNow();
    if (Math.abs(top - room.top) + Math.abs(bottom - room.bottom) > 0.5) {
      const part = still ? 1 : 1 - 0.0001 ** seconds;
      room = { top: room.top + (top - room.top) * part, bottom: room.bottom + (bottom - room.bottom) * part, side };
      frameModel();
    }
    // The same glide at 30 frames per second as at 120.
    controls.dampingFactor = 1 - 0.95 ** (seconds * 60);
    controls.update(seconds);
    if (!still && (snow.points.visible || cars.moving() || boats.moving())) {
      clock += seconds;
      driving += seconds;
      snow.draw(clock);
      boats.draw(clock);
      // They leave before the buildings do.
      if (cars.moving()) cars.draw(clock, carsOut());
      dirty = true;
    }
    if (!dirty) {
      pace = paced = 0;
      return;
    }
    if (!sample && !plan && !busy) keepPace(elapsed);
    draw();
  };
  let paused = false;
  const onVisibility = () => {
    cancelAnimationFrame(frame);
    if (!paused && !document.hidden && !lost && stage && warm) frame = requestAnimationFrame(tick);
  };
  document.addEventListener("visibilitychange", onVisibility);

  return {
    /** A modal has the user's attention. Leave the last frame in the background. */
    pause(value: boolean) {
      stopCycle();
      if (paused === value) return;
      paused = value;
      onVisibility();
    },
    stopCycle,
    playCycle(finish: () => void, recording = false) {
      grantWish();
      if (!stage || stage.empty || next || cycle) return false;
      fading?.cancel();
      stage.kit.paint(LOOK.day);
      stage.kit.draft(false);
      // The baked shadow points at the original sun. Keep only the contact shadow.
      studio.uniforms.uCast.value = 0;
      light(LOOK.day, stage.city.size, quarter(stage.city));
      cycle = { start: performance.now(), ratio, finish, recording };
      return true;
    },
    videoFrame(progress: number, seconds: number) {
      if (!stage || !cycle?.recording || lost || disposed) throw new DOMException("Recording stopped", "AbortError");
      renderFrame(performance.now(), { progress, seconds });
      return creditOf(stage.city);
    },
    resetView() {
      if (!stage || stage.empty || next) return;
      controls.autoRotate = !still;
      glideHome(true, 0.45);
    },
    /** Compile once after clear() has staged the initial model. */
    get ready() {
      return (ready ??= warmUp());
    },
    /** Takes the city away and leaves an empty base with the name of the one that is on its way. */
    clear(area: Area) {
      stopCycle();
      // The page takes the colours of the next city at once: the one that leaves has to go along.
      if (stage && stage.area.look !== area.look) wish = { area };
      grantWish();
      goal = 0;
      plan = undefined;
      stageNext(emptyModel(area.size), area, true);
    },
    show(data: Model, area: Area) {
      stopCycle();
      grantWish();
      goal = 0;
      plan = undefined;
      stageNext(data, area, false);
    },
    /** Paints another look, or another name. `done` is called when it is on screen. */
    setLook(area: Area, done?: () => void) {
      wish = { area, done };
      cancelAnimationFrame(wishing);
      if (still || document.hidden) grantWish();
      // It holds the page for a moment: the button that was pressed has to show it first.
      else wishing = requestAnimationFrame(() => (wishing = requestAnimationFrame(grantWish)));
    },
    /** Turns the model as a drag would, in radians: `dx` around it, `dy` upwards. */
    turn(dx: number, dy: number) {
      takeOver();
      controls.rotateLeft(dx);
      controls.rotateUp(dy);
    },
    /** Comes closer with a factor above 1, and goes away with one below. */
    zoom(factor: number) {
      takeOver();
      controls.dollyOut(factor);
    },
    printInput() {
      // The next square may already be available while the old one is still sinking.
      const current = next ?? stage;
      if (current && !current.empty) return current.kit.print;
    },
    /** A picture ready to post: wide from a wide screen, 4:5 from a phone. */
    async picture(): Promise<Blob> {
      if (lost) throw new Error("The graphics card is not available");
      if (!stage) throw new Error("There is no city yet");
      grantWish();
      // Nobody has to wait for the end of the show to send it.
      if (next) enter(next);
      const wide = canvas.clientWidth >= canvas.clientHeight;
      const [width, height] = wide ? [2400, 1350] : [1600, 2000];
      const out = document.createElement("canvas");
      const { points, city } = stage;
      // Framed anew for the shape of the picture, from where the visitor looks. A zoom stays a zoom.
      const eye = glide ? home.eye.clone() : camera.position.clone(), target = glide ? home.target : controls.target.clone();
      const away = eye.clone().sub(target), opening = home.eye.clone().sub(home.target), distance = opening.length();
      let from = away.clone().setLength(distance).add(home.target);
      const untouched = Math.abs(away.angleTo(camera.up) - opening.angleTo(camera.up)) < 0.12
        && Math.abs(away.length() / distance - 1) < 0.02 && target.distanceTo(home.target) < city.size * 0.02;
      if (untouched && !wide) eye.copy((from = uprightView(points, from, home.target, height / width)));
      const lens = camera.clone();
      lens.position.copy(eye);
      lens.lookAt(target);
      const whole = boxOf(points, from, home.target);
      const capture = (scale: number) => {
        const w = width * scale, h = height * scale;
        out.width = w;
        out.height = h;
        const ctx = out.getContext("2d")!;
        raise(1);
        try {
          renderer.setDrawingBufferSize(w, h, 1);
          aimLens(lens, whole, w, h, { top: h * 0.05, bottom: h * (wide ? 0.05 : 0.06), side: w * 0.035 });
          renderer.render(scene, lens);
          if (renderer.getContext().isContextLost()) throw new Error("The graphics card is not available");
          // Before anything else runs: the browser clears the canvas after each frame.
          ctx.drawImage(canvas, 0, 0);
        } finally {
          raise(grown);
          fit();
          draw();
        }
        ctx.scale(scale, scale);
        // A city seen from close by reaches the edges, and the credits have to be read over it.
        const { ink, sky } = LOOK[stage!.area.look], band = ctx.createLinearGradient(0, height - 130, 0, height - 50);
        band.addColorStop(0, `${sky}00`);
        band.addColorStop(1, `${sky}d9`);
        ctx.fillStyle = band;
        if (!untouched) ctx.fillRect(0, height - 130, width, 130);
        ctx.fillStyle = ink;
        ctx.textBaseline = "bottom";
        const family = getComputedStyle(document.body).fontFamily;
        ctx.font = `600 28px ${family}`;
        const { origin, pathname: path } = location;
        ctx.fillText(origin.replace("https://", "") + path, 44, height - 38);
        ctx.textAlign = "right";
        ctx.globalAlpha = 0.75;
        ctx.font = `400 20px ${family}`;
        ctx.fillText(creditOf(city), width - 44, height - 40);
        return new Promise<Blob>((resolve, reject) =>
          out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The browser could not make the picture"))), "image/png"),
        );
      };
      const current = stage, about = areaQuery(stage.area);
      try {
        return await capture(1);
      } catch {
        // Release the large canvas before asking the phone for a smaller one.
        out.width = 0;
        if (lost || renderer.getContext().isContextLost()) {
          await new Promise<void>((resolve, reject) => {
            const restored = () => {
              clearTimeout(timer);
              resolve();
            };
            const timer = setTimeout(() => {
              canvas.removeEventListener("webglcontextrestored", restored);
              reject(new Error("The graphics card is not available"));
            }, 2000);
            canvas.addEventListener("webglcontextrestored", restored, { once: true });
          });
        }
        // The link that goes with the picture was made for the first try.
        if (stage !== current || areaQuery(current.area) !== about) throw new Error("The city has changed");
        return capture(wide ? 1600 / width : 1080 / width);
      }
    },
    async glb(): Promise<Blob> {
      grantWish();
      if (next) enter(next);
      const current = stage;
      if (!current || current.empty) throw new Error("There is no city yet");
      const about = areaQuery(current.area);
      const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js");
      grantWish();
      if (stage !== current || next || areaQuery(current.area) !== about) throw new DOMException("The city has changed", "AbortError");
      // Bridges and boats may still be on their way up.
      raise((grown = goal));
      const file = await new GLTFExporter().parseAsync(current.kit.group, { binary: true, maxTextureSize: 2048 });
      return new Blob([file as ArrayBuffer], { type: "model/gltf-binary" });
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(wishing);
      fading?.cancel();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      watch.disconnect();
      controls.dispose();
      for (const s of [stage, next]) if (s) discard(s);
      stage = next = undefined;
      sheet.dispose();
      snow.dispose();
      cars.dispose();
      boats.dispose();
      table.geometry.dispose();
      table.material.dispose();
      sun.dispose();
      renderer.dispose();
    },
  };
}
export type CityScene = ReturnType<typeof createCityScene>;

import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { buildBoat, cruisePose, type Cruise } from "./boats";
import { geometryOf } from "./buffer-geometry";
import { mesher } from "./mesh";
import { CAR, LOOP, pose, STEP, type Trip } from "./streets";

/** What moves in the city: falling snow, cars and boats. None of it goes into the exported model. */

/** Flakes over the whole model in one draw call, moved by the graphics card. */
export function snowfall(count: number) {
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const geometry = new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(seeds, 3));
  const uniforms = { uTime: { value: 0 }, uSize: { value: 1000 }, uTall: { value: 400 }, uPixels: { value: 900 } };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float uTime, uSize, uTall, uPixels;
      varying float vFade;
      void main() {
        float speed = 0.6 + fract(position.x * 91.7) * 0.6;
        float height = fract(position.y - uTime * speed * 14.0 / uTall);
        vec3 at = vec3((position.x - 0.5) * uSize, height * uTall, (position.z - 0.5) * uSize);
        at.x += sin(uTime * 0.5 * speed + position.z * 40.0) * 7.0;
        at.z += cos(uTime * 0.4 * speed + position.x * 40.0) * 7.0;
        vFade = smoothstep(0.0, 0.05, height) * (1.0 - smoothstep(0.7, 1.0, height));
        vec4 eye = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * eye;
        float metres = uSize / 1000.0 * (1.6 + 2.0 * fract(position.z * 57.3));
        float share = 0.5 * projectionMatrix[1][1] * metres / -eye.z;
        // A share of the height of the image: the same flake on a phone and in the saved picture.
        gl_PointSize = max(2.2, uPixels * clamp(share, 0.0018, 0.01));
      }`,
    fragmentShader: `
      varying float vFade;
      void main() {
        float edge = 1.0 - smoothstep(0.25, 0.5, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(1.0, 1.0, 1.0, edge * vFade * 0.9);
      }`,
  });
  const points = new T.Points(geometry, material);
  // The shader moves the flakes: three cannot know where they are.
  points.frustumCulled = false;
  const screen = new T.Vector2();
  points.onBeforeRender = (renderer) => {
    uniforms.uPixels.value = renderer.getDrawingBufferSize(screen).y;
  };
  return {
    points,
    fit(size: number, tall: number) {
      uniforms.uSize.value = size;
      uniforms.uTall.value = tall;
    },
    draw(seconds: number) {
      uniforms.uTime.value = seconds;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** One colour for a whole part, and optionally how solid each vertex is. */
function tinted(source: T.BufferGeometry, color: number, alpha?: (x: number, z: number) => number) {
  const geometry = source.index ? source.toNonIndexed() : source;
  const { position } = geometry.attributes;
  const size = alpha ? 4 : 3;
  const { r, g, b } = new T.Color(color);
  const colors = new Float32Array(position.count * size);
  for (let i = 0; i < position.count; i++) {
    colors.set([r, g, b], i * size);
    if (alpha) colors[i * size + 3] = alpha(position.getX(i), position.getZ(i));
  }
  geometry.setAttribute("color", new T.BufferAttribute(colors, size));
  geometry.deleteAttribute("uv");
  return geometry;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new T.BoxGeometry(w, h, d).translate(x, y, z);

/** A side view, as [ahead, up] points, pulled across the car. `lean` narrows it towards the top. */
function hull(side: [number, number][], width: number, lean: number) {
  const shape = new T.Shape(side.map(([ahead, up]) => new T.Vector2(ahead, up)));
  const geometry = new T.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2).rotateY(-Math.PI / 2);
  const { position } = geometry.attributes;
  const heights = side.map(([, up]) => up);
  const low = Math.min(...heights), tall = Math.max(...heights) - low;
  for (let i = 0; i < position.count; i++) {
    position.setX(i, position.getX(i) * (1 - (lean * (position.getY(i) - low)) / tall));
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A small car in metres, looking to +z. */
function carParts() {
  const { length, width } = CAR;
  const nose = length / 2;
  const both = (part: (side: 1 | -1) => T.BufferGeometry) => [part(1), part(-1)];
  const body = hull(
    [[-nose, 0.34], [nose, 0.34], [nose, 0.68], [nose - 0.2, 0.84], [0.95, 0.96], [-1.75, 1], [-nose + 0.08, 0.92]],
    width, 0.07,
  );
  const roof = hull([[0.24, 1.44], [0.1, 1.5], [-1.05, 1.5], [-1.24, 1.42]], 1.36, 0.05);
  const glass = hull([[1.02, 0.94], [0.26, 1.45], [-1.24, 1.45], [-1.85, 0.97]], 1.62, 0.16);
  const wheel = (x: number, z: number) => new T.CylinderGeometry(0.34, 0.34, 0.24, 9).rotateZ(Math.PI / 2).translate(x, 0.34, z);
  const paint = [tinted(body, 0xffffff), tinted(roof, 0xffffff)];
  const trim = [
    tinted(glass, 0x26323f),
    ...[1.36, -1.36].flatMap((z) => both((s) => tinted(wheel(s * 0.78, z), 0x17191d))),
    ...both((s) => tinted(box(0.36, 0.15, 0.05, s * 0.64, 0.66, nose), 0xe9edf0)),
    ...both((s) => tinted(box(0.34, 0.15, 0.05, s * 0.64, 0.74, -nose + 0.02), 0x8f1f1a)),
  ];

  // A soft shadow under the car: the real ones are only computed when the light changes.
  const shade = tinted(
    new T.PlaneGeometry(width + 1.3, length + 1.3, 3, 3).rotateX(-Math.PI / 2), 0x000000,
    (x, z) => (Math.abs(x) < width / 2 && Math.abs(z) < nose ? 0.5 : 0),
  );
  const beam = tinted(
    new T.PlaneGeometry(2.6, 9, 2, 3).rotateX(-Math.PI / 2).translate(0, 0.1, nose + 4.5), 0xffe2a8,
    (x, z) => (Math.abs(x) > 1 ? 0 : 0.55 * (1 - (z - nose) / 9)),
  );
  const lamps = [
    beam,
    ...both((s) => tinted(box(0.46, 0.24, 0.1, s * 0.62, 0.67, nose), 0xfff3d2, () => 1)),
    ...both((s) => tinted(box(0.46, 0.22, 0.1, s * 0.62, 0.74, -nose), 0xff2a18, () => 1)),
  ];
  const merged = { paint: mergeGeometries(paint), trim: mergeGeometries(trim), shade, lamps: mergeGeometries(lamps) };
  for (const part of [...paint, ...trim, ...lamps]) part.dispose();
  return merged;
}

const PAINTS = [0xf4f1ea, 0xf4f1ea, 0xc9ced6, 0x3a4150, 0xb93a2e, 0x2f5f8c, 0xe0a030].map((c) => new T.Color(c));

/** Two fading ribbons along the last two seconds of each car's route. */
function tailLights(most: number) {
  const segments = 8, rows = segments + 1;
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(most * rows * 4 * 3), 3);
  positions.setUsage(T.DynamicDrawUsage);
  const colors = [], indices = [];
  for (let car = 0; car < most; car++) {
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < 4; j++) colors.push(1, 0.045, 0.01, (1 - i / segments) ** 2);
      if (i === segments) continue;
      for (const k of [0, 2]) {
        const a = (car * rows + i) * 4 + k;
        indices.push(a, a + 1, a + 4, a + 4, a + 1, a + 5);
      }
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 4));
  geometry.setDrawRange(0, 0);
  const material = new T.MeshBasicMaterial({
    transparent: true, depthWrite: false, vertexColors: true, side: T.DoubleSide,
    blending: T.AdditiveBlending, toneMapped: false,
  });
  material.forceSinglePass = true;
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    write(index: number, trip: Trip, at: number, scale: number, lift: (p: [number, number]) => number) {
      let vertex = index * rows * 4;
      for (let i = 0; i < rows; i++) {
        const t = Math.max(0, at - i);
        const { x, z, dx, dz } = pose(trip, t);
        const s = Math.min(scale, CAR.scale * t / 4);
        const y = lift([x, z]) + 0.7 * s;
        for (const offset of [-0.95, -0.29, 0.29, 0.95]) {
          positions.setXYZ(vertex++, x + (offset * dz - 2.2 * dx) * s, y, z - (offset * dx + 2.2 * dz) * s);
        }
      }
    },
    finish(count: number) {
      geometry.setDrawRange(0, count * segments * 12);
      positions.needsUpdate = true;
    },
  };
}

/** Cars in four draw calls plus one for night trails, for up to `most` at once. They follow a timetable: see streets.ts. */
export function carFleet(most: number) {
  const parts = carParts();
  const flat = { vertexColors: true, transparent: true, depthWrite: false, toneMapped: false } as const;
  const mesh = (geometry: T.BufferGeometry, material: T.Material) => {
    const cars = new T.InstancedMesh(geometry, material, most);
    cars.instanceMatrix.setUsage(T.DynamicDrawUsage);
    cars.frustumCulled = false;
    cars.count = 0;
    return cars;
  };
  const paint = mesh(parts.paint, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }));
  const trim = mesh(parts.trim, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }));
  const shade = mesh(parts.shade, new T.MeshBasicMaterial({ ...flat, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));
  const lamps = mesh(parts.lamps, new T.MeshBasicMaterial(flat));
  shade.position.y = 0.08;
  paint.receiveShadow = trim.receiveShadow = true;
  // From the start, so that three compiles one program and not two.
  paint.setColorAt(0, PAINTS[0]);
  const meshes = [paint, trim, shade, lamps];
  const group = new T.Group();
  const trails = tailLights(most);
  group.add(...meshes, trails.mesh);

  let trips: Trip[] = [], plain = false;
  /** Height of the bridge under a car, if any. */
  let lift: (p: [number, number]) => number = () => 0;
  const steps = LOOP / STEP;
  const matrix = new T.Matrix4(), place = new T.Vector3(), turn = new T.Quaternion(), up = new T.Vector3(0, 1, 0), size = new T.Vector3();
  return {
    group,
    follow(next: Trip[], decks: typeof lift = () => 0) {
      lift = decks;
      trips = next.slice(0, most);
      trails.finish(0);
      if (!trips.length) for (const cars of meshes) cars.count = 0;
    },
    moving: () => trips.length > 0,
    /** Whether their lamps are on, and whether they are but ink on a drawing. */
    light(on: boolean, ink = false, glow = 0) {
      trails.mesh.visible = glow > 0;
      trails.mesh.material.opacity = glow * 2;
      lamps.visible = on;
      plain = ink;
    },
    /** Puts every car in its place. `grown` goes from 0 to 1 when they first appear. */
    draw(seconds: number, grown: number) {
      let count = 0;
      const now = (seconds / STEP) % steps;
      for (const trip of trips) {
        const at = (now - trip.start + steps) % steps, left = trip.x.length - 1 - at;
        if (left <= 0) continue;
        const { x, z, dx, dz } = pose(trip, at);
        // They grow out of the border of the model, and shrink into it.
        size.setScalar(CAR.scale * grown * Math.min(1, at / 4, left / 4));
        if (trails.mesh.visible) trails.write(count, trip, at, size.x, lift);
        matrix.compose(place.set(x, lift([x, z]), z), turn.setFromAxisAngle(up, Math.atan2(dx, dz)), size);
        for (const cars of meshes) cars.setMatrixAt(count, matrix);
        paint.setColorAt(count, PAINTS[plain ? 0 : trip.color % PAINTS.length]);
        count++;
      }
      for (const cars of meshes) {
        cars.count = count;
        cars.instanceMatrix.needsUpdate = true;
      }
      if (trails.mesh.visible) trails.finish(count);
      paint.instanceColor!.needsUpdate = true;
    },
    dispose() {
      trails.mesh.geometry.dispose();
      trails.mesh.material.dispose();
      for (const cars of meshes) {
        cars.geometry.dispose();
        (cars.material as T.Material).dispose();
        cars.dispose();
      }
    },
  };
}

/** The boats under way: one small mesh each, as there are only a few. */
export function sailing() {
  const group = new T.Group();
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  let boats: { mesh: T.Mesh; tags: ArrayLike<number>; cruise: Cruise }[] = [];
  const clear = () => {
    for (const { mesh } of boats) mesh.geometry.dispose();
    group.clear();
    boats = [];
  };
  let level: (x: number, z: number) => number = () => 0;
  const draw = (seconds: number) => {
    for (const { mesh, cruise } of boats) {
      const { x, z, dx, dz } = cruisePose(cruise, seconds);
      mesh.position.set(x, level(x, z), z);
      mesh.rotation.y = Math.atan2(dx, dz);
    }
  };
  return {
    group,
    follow(cruising: Cruise[], lift: typeof level = () => 0) {
      level = lift;
      clear();
      boats = cruising.map((cruise) => {
        const shell = mesher();
        // Built at the origin, looking to +z, and then moved.
        buildBoat(shell, { ...cruise, x: 0, z: 0, dx: 0, dz: 1 });
        const { position, normal, index, tags } = shell.data();
        const geometry = geometryOf({ position, normal, index });
        const mesh = new T.Mesh(geometry, material);
        mesh.receiveShadow = true;
        group.add(mesh);
        return { mesh, tags, cruise };
      });
      draw(0);
    },
    paint(colorOf: (tag: number) => T.Color) {
      for (const { mesh, tags } of boats) {
        const colors = mesh.geometry.attributes.color as T.BufferAttribute;
        for (let i = 0; i < tags.length; i++) {
          const c = colorOf(tags[i]);
          colors.setXYZ(i, c.r, c.g, c.b);
        }
        colors.needsUpdate = true;
      }
    },
    moving: () => boats.length > 0,
    draw,
    dispose() {
      clear();
      material.dispose();
    },
  };
}

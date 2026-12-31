import * as T from "three";
import { banksOf } from "./banks";
import type { Uniforms } from "./facade";
import type { Look } from "./looks";
import type { Model } from "./prepare";
import { PLINTH, TABLE, TABLE_SIDE } from "./shade";
import type { CityData } from "./tiles";

/** One triangle with no surface. */
const speck = () => ({
  position: new Float32Array(9), normal: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), uvs: new Float32Array(6),
  index: new Uint16Array([0, 1, 2]), tags: new Float64Array(3),
});

/**
 * A base with nothing on it, for a city that is on its way. Its specks make the graphics card
 * prepare the shaders of buildings, monuments, trees and props while the map downloads.
 */
export function emptyModel(size: number): Model {
  const city: CityData = {
    size, pitch: 0, water: [], ground: [], lines: [], tallest: 0, landmarks: [],
    blocks: [{ rings: [], base: 0, top: 0, seed: 0, whole: true, area: 0 }],
    marks: { crossings: [], junctions: [] }, decks: { spans: [], slabs: [] }, boats: { moored: [], cruising: [] },
  };
  const none = { ...speck(), tags: new Float64Array(0) };
  // Nothing hides the sky here. Working that out would hold a phone for as long as for a city.
  const shade = { cells: new Uint8Array(4), heights: new Float32Array(0), top: 1, size, side: 1 };
  return { city, banks: banksOf(city), shell: speck(), marks: { ...speck(), index: null, tags: new Uint16Array(3), colors: ["#ffffff"] }, props: speck(), deck: none, trees: [{ x: 0, z: 0, r: 0.01, turn: 0, kind: "round" }], shade };
}

/** What an empty base does to the table: it touches it. Its shadow comes with the city. See tableShadow in shade.ts. */
export function emptyShadow() {
  const shadow = new Uint8Array(TABLE_SIDE * TABLE_SIDE * 2);
  const gap = (i: number) => Math.max(0, Math.abs((i + 0.5) / TABLE_SIDE - 0.5) * TABLE - PLINTH / 2);
  for (let i = 0; i < TABLE_SIDE * TABLE_SIDE; i++) {
    shadow[i * 2 + 1] = 255 * Math.exp(-Math.hypot(gap(i % TABLE_SIDE), gap(Math.floor(i / TABLE_SIDE))) / 0.03);
  }
  return shadow;
}

/**
 * A blank sheet over the map. It opens from the middle a little ahead of the buildings, so that
 * they never stand on it, and closes over them as they go down.
 */
export function blankSheet(shared: Uniforms) {
  const material = new T.MeshStandardMaterial({ roughness: 0.95, transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vFrom;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFrom = position.xz * 2.0;");
    // The buildings wait 0.42 per unit away from the middle: see facade.ts.
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGrow; varying vec2 vFrom;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float edge = uGrow / 0.42 * 1.1 - 0.22;
        diffuseColor.a *= smoothstep(edge - 0.02, edge + 0.22, min(length(vFrom), 1.42) + 0.001);`);
  };
  const mesh = new T.Mesh(new T.BoxGeometry(1, 1, 1), material);
  mesh.receiveShadow = true;
  return {
    mesh,
    fit(size: number, depth: number) {
      const over = size * 0.0008;
      // A hair wider than the model, to be in front of the cut through the earth.
      mesh.scale.set(size * 1.001, depth + over, size * 1.001);
      mesh.position.y = (over - depth) / 2;
    },
    paint(look: Look) {
      material.color.set(look.land);
      material.emissive.set(look.land);
      material.emissiveIntensity = look.glow * 0.4;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

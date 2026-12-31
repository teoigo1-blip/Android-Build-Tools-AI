import * as T from "three";
import type { Look } from "./looks";
import { LAMP_HEIGHT, PLINTH, REACH, SOFTBOX, TABLE, TAKES } from "./shade";

export const uniforms = () => ({
  uGrow: { value: 1 },
  uHalf: { value: 500 },
  uGlass: { value: new T.Color() },
  uLit: { value: 0 },
  uFlood: { value: 0 },
  uTerrain: { value: null as T.Texture | null },
  /** The map of shade.ts, and the height of the tallest thing in it. */
  uShade: { value: null as T.Texture | null },
  uTop: { value: 1 },
  uLamp: { value: new T.Color() },
  uShallow: { value: new T.Color() },
  uSheen: { value: new T.Color() },
});
export type Uniforms = ReturnType<typeof uniforms>;

const float = (v: number) => v.toFixed(4);

/** DEM texels are centred on the grid vertices, including both endpoints. */
const HEIGHT = `
  uniform sampler2D uTerrain;
  uniform float uHalf;
  varying float vHeight;
  float groundLevel(vec2 xz) {
    vec2 grid = vec2(textureSize(uTerrain, 0));
    return texture2D(uTerrain, 0.5 + xz / (2.0 * uHalf) * (grid - 1.0) / grid).r;
  }`;
/** Reads the map of shade.ts: how much sky a place sees, and the lamps near it. */
const SHADE_PARS = `
  varying float vHeight;
  uniform sampler2D uShade; uniform float uTop; uniform float uHalf; uniform float uGrow; uniform vec3 uLamp;
  varying vec3 vAt; varying vec3 vFacing;
  vec4 around() {
    return texture2D(uShade, (vAt.xz / uHalf + vFacing.xz * ${float(REACH.step * 2)}) * ${float(0.5 / PLINTH)} + 0.5);
  }
  float openness(vec4 place) {
    vec2 over = max(vec2(0.0), place.rg * place.rg * uTop - max(vAt.y, 0.0)) / (uHalf * vec2(${float(REACH.near * 2)}, ${float(REACH.wide * 2)}));
    over = 1.0 - over / (1.0 + over) * vec2(${float(TAKES.near)}, ${float(TAKES.wide)}) * uGrow;
    return over.x * over.y;
  }
  /** Light of the street on what stands by it. It does not climb onto roofs. */
  vec3 lamplight(vec4 place) {
    float roof = step(2.0, vHeight) * max(vFacing.y, 0.0);
    return uLamp * place.b * step(-0.5, vHeight) * exp(-max(vHeight, 0.0) / ${float(LAMP_HEIGHT)}) * (1.0 - 0.85 * roof);
  }`;
const SHADE = "vec4 place = around();";
const AMBIENT = `float open = openness(place);
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.directDiffuse *= mix(1.0, open, ${float(SOFTBOX)});`;
const LAMPS = "totalEmissiveRadiance += diffuseColor.rgb * lamplight(place);";

/** What does not rise: the ground, the banks, bridges and boats. The sea is clearer by the shore, and shines far away. */
export function grounded<M extends T.MeshStandardMaterial>(material: M, shared: Uniforms, sea = false) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${HEIGHT} varying vec3 vAt; varying vec3 vFacing;`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position; vFacing = normal; vHeight = position.y - groundLevel(position.xz);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        ${SHADE_PARS}
        uniform vec3 uShallow; uniform vec3 uSheen;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        ${SHADE}
        ${sea ? "diffuseColor.rgb = mix(diffuseColor.rgb, uShallow, place.a);" : ""}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        ${LAMPS}
        ${sea ? `totalEmissiveRadiance += uSheen * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0)
          + uLamp * place.b * ${float(MIRROR)};` : ""}`)
      .replace("#include <aomap_fragment>", AMBIENT);
  };
  material.customProgramCacheKey = () => `grounded-${sea}`;
  return material;
}

/** Everything rises from the ground, the centre first. Monuments have `windows` too, and light of their own. */
export function rising(material: T.Material, shared: Uniforms, windows = false, monument = false) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        ${HEIGHT} uniform float uGrow; varying vec3 vAt; varying vec3 vFacing; varying vec2 vPane;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vAt = position;
        vHeight = position.y - groundLevel(position.xz);
        vPane = ${windows ? "uv" : "vec2(0.0)"};
        vFacing = normal;
        float wait = min(length(position.xz) / uHalf, 1.42) * 0.42;
        float grown = 1.0 - pow(1.0 - clamp((uGrow - wait) / 0.4, 0.0, 1.0), 3.0);
        transformed.y -= max(0.0, vHeight) * (1.0 - max(grown, 0.0005));`);
    if (material instanceof T.LineBasicMaterial) {
      // A hair in front of the walls that they belong to.
      shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\nmvPosition.xyz *= 0.9994; gl_Position = projectionMatrix * mvPosition;");
    }
    // The shadow map and the lines of a drawing need the shape alone.
    if (!(material instanceof T.MeshStandardMaterial)) return;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        ${SHADE_PARS}
        uniform vec3 uGlass; uniform float uLit; uniform float uFlood; varying vec2 vPane;
        float dice(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`)
      .replace("#include <aomap_fragment>", AMBIENT);
    if (!windows) {
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <color_fragment>", `#include <color_fragment>\n${SHADE}`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${LAMPS}`);
      return;
    }
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
        ${SHADE}
        vec3 lamp = vec3(0.0);
        if (abs(vFacing.y) < 0.5 && vPane.y >= -50.0) {
          // vPane counts windows and storeys: see buildings.ts. Houses count backwards.
          vec2 cell = vec2(abs(vPane.x), vPane.y);
          float house = step(vPane.x, 0.0);
          float block = floor(cell.x / 64.0);
          vec2 f = abs(fract(cell) - 0.5);
          vec2 blur = fwidth(cell);
          vec2 size = mix(vec2(mix(0.18, 0.28, dice(vec3(block, 1.0, 2.0))), 0.26), vec2(0.12, 0.18), house);
          vec2 pane = 1.0 - smoothstep(size - blur, size + blur, f);
          // Far away the windows are smaller than a pixel: use their average instead.
          float share = 4.0 * size.x * size.y;
          float glass = mix(pane.x * pane.y, share, smoothstep(0.55, 1.3, max(blur.x, blur.y))) * step(0.0, cell.y);
          // Each window keeps its own light. A whole floor lighting up made the lamps crawl as the view turned.
          float busy = uLit * mix(0.35, 1.15, dice(vec3(block, 5.0, 3.0)));
          float storey = floor(cell.y);
          float room = dice(vec3(floor(cell.x), storey, block));
          float on = room < busy ? 0.62 + 0.38 * fract(room * 57.0) : 0.0;
          float far = smoothstep(0.7, 1.6, max(blur.x, blur.y));
          // Homes are lit in amber, and some offices in white.
          lamp = mix(vec3(1.0, 0.54, 0.15), vec3(1.0, 0.75, 0.4), dice(vec3(block, 7.0, 4.0)))
            * mix(pane.x * pane.y * on, share * busy * 0.75, far) * step(0.0, cell.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, uGlass, glass * 0.6);
          // A lit room shows its lamp and not the sun on the glass, which would turn it white.
          diffuseColor.rgb *= 1.0 - 0.85 * lamp.r;
          // The foot of a wall is dirtier, and sees less of everything.
          diffuseColor.rgb *= mix(0.8, 1.0, smoothstep(0.0, 9.0, vHeight));
        }
        ${monument ? "if (vPane.y < -50.0) lamp = vec3(1.0, 0.7, 0.36) * uLit * 1.6 * step(dice(vec3(floor(vPane.x), 3.0, 1.0)), 0.7);" : ""}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        ${LAMPS}
        totalEmissiveRadiance += lamp * ${float(LAMP)};
        ${monument ? `totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.84, 0.62) * uFlood * openness(place)
          * mix(1.3, 0.8, smoothstep(0.0, ${float(FLOOD_HEIGHT)}, vHeight)) * (1.0 - 0.6 * max(vFacing.y, 0.0));` : ""}`);
  };
  material.customProgramCacheKey = () => `rising-${windows}-${monument}`;
  return material;
}
/** How much of the lamps shows in the water beside them. */
export const MIRROR = 0.12;
/** Metres that the lights at the foot of a monument climb. */
export const FLOOD_HEIGHT = 70;
/** How bright a lit window is. */
export const LAMP = 1.5;

/** The table of the studio: a pool of light that goes out into the background, and the soft shadow of the model on it. */
export function studioTable() {
  const own = {
    uShadow: { value: null as T.Texture | null },
    uSky: { value: new T.Vector3() },
    uPool: { value: new T.Vector3() },
    uShadowInk: { value: new T.Vector3() },
    uDark: { value: 0 },
    uCast: { value: 1 },
    uSpan: { value: 1000 },
    /** How strong the grid of the paper is, for a drawing. */
    uGrid: { value: 0 },
    uGrow: { value: 1 },
  };
  const material = new T.ShaderMaterial({
    uniforms: own,
    vertexShader: `
      varying vec2 vAt;
      void main() {
        vec4 place = modelMatrix * vec4(position, 1.0);
        vAt = place.xz;
        gl_Position = projectionMatrix * viewMatrix * place;
      }`,
    // In the colours of the screen, as the background, which it has to meet without a seam.
    fragmentShader: `
      uniform sampler2D uShadow; uniform vec3 uSky, uPool, uShadowInk; uniform float uDark, uCast, uSpan, uGrow, uGrid;
      varying vec2 vAt;
      void main() {
        float far = length(vAt) / uSpan;
        vec3 color = mix(uSky, uPool, exp(-far * far * ${float(POOL)}));
        vec2 at = vAt / (uSpan * ${float(TABLE)}) + 0.5;
        vec2 dark = texture2D(uShadow, at).rg * step(abs(at.x - 0.5), 0.5) * step(abs(at.y - 0.5), 0.5);
        color = mix(color, uShadowInk, 1.0 - (1.0 - dark.r * uCast * uDark * uGrow) * (1.0 - dark.g * uDark * 0.8));
        // Squares of a tenth of the model, and a finer grid of a fiftieth.
        vec2 tens = vAt / uSpan * 10.0, wide = fwidth(tens);
        vec2 major = 1.0 - smoothstep(vec2(0.0), wide * 1.2, abs(fract(tens + 0.5) - 0.5));
        vec2 minor = 1.0 - smoothstep(vec2(0.0), wide * 6.0, abs(fract(tens * 5.0 + 0.5) - 0.5));
        color += uGrid * exp(-far * far * 0.8) * (max(major.x, major.y) + 0.4 * max(minor.x, minor.y));
        // Grain of half a step, or a gradient this soft shows bands.
        color += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
  const plain = (to: T.Vector3, hex: string) => to.fromArray([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
  return {
    material,
    uniforms: own,
    paint(look: Look) {
      plain(own.uSky.value, look.sky);
      plain(own.uPool.value, look.table.pool);
      plain(own.uShadowInk.value, look.table.shadow);
      own.uDark.value = look.table.dark;
      own.uGrid.value = look.trace ? GRID : 0;
    },
  };
}
export const GRID = 0.13;
/** How soon the pool of light goes out. */
export const POOL = 0.55;

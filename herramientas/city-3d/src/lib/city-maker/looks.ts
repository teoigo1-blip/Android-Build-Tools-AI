import type { LookId } from "./area";

export type Look = {
  label: string;
  /** Page background, and the interface drawn over it. */
  sky: string;
  ink: string;
  walls: string[];
  roof: string;
  glass: string;
  /** Share of windows with the light on. */
  lit: number;
  land: string;
  /** Land in use, over the bare land: housing, schools and hospitals, shops and offices, industry. */
  zones: { homes: string; civic: string; trade: string; works: string };
  pavement: string;
  road: string;
  mark: string;
  green: string;
  pitch: string;
  sand: string;
  rail: string;
  water: string;
  tree: string;
  soil: string;
  plinth: string;
  lettering: string;
  /** Water by the shore, and the sky that it mirrors far away. */
  shallow: string;
  sheen: string;
  /** The table under the model: light around it, and the colour and strength of its shadow. */
  table: { pool: string; shadow: string; dark: number };
  /** Light of the streets on the walls beside them. */
  street?: { color: string; power: number };
  sun: { color: string; power: number; azimuth: number; height: number };
  ambient: { sky: string; ground: string; power: number };
  /** Monuments keep their own colours, darkened by `shade`, and shine by `flood` as if lit from below. */
  monuments: { shade: number; flood: number };
  /** Everything in the ink of a drawing, monuments too. */
  trace?: boolean;
  /** Streets shining at night. */
  glow: number;
  /** Share of snow on roofs and trees, and flakes in the air. */
  snow?: number;
  /** Light of the street lamps on the ground. */
  lamps?: string;
};

export const LOOK: Record<LookId, Look> = {
  // A cold blue afternoon with the lamps already on.
  snow: {
    label: "Snow",
    sky: "#43546f", ink: "#ffffff",
    walls: ["#b9a68c", "#8f6354", "#cdc5b8", "#7e8794", "#a58a70", "#6d6463"], roof: "#f7f8fb",
    glass: "#2f3a50", lit: 0.3,
    zones: { homes: "#e3e6ee", civic: "#d9dfea", trade: "#e8e4e2", works: "#d3d7e0" },
    land: "#eceff4", pavement: "#f7f8fb", road: "#a2a9b6", mark: "#d5d8dd",
    green: "#e3eaee", pitch: "#dbe4e8", sand: "#ece9e4", rail: "#6b6d75", water: "#1f4358", tree: "#2f5a4c",
    soil: "#6b5d57", plinth: "#33405a", lettering: "#ffe2b0",
    shallow: "#3a6a7c", sheen: "#5f7da6",
    table: { pool: "#62779b", shadow: "#1d2740", dark: 0.62 },
    street: { color: "#ffb45e", power: 0.55 },
    sun: { color: "#ffe6c8", power: 3.1, azimuth: 235, height: 32 },
    monuments: { shade: 0.88, flood: 0.22 },
    ambient: { sky: "#b9d0ff", ground: "#8f93ad", power: 2.35 }, glow: 0,
    snow: 1, lamps: "255,200,120",
  },
  day: {
    label: "Day",
    sky: "#cfe3ee", ink: "#10263a",
    walls: ["#fdf8ee", "#f1e0c9", "#e9ceae", "#f8efe0", "#dbe4e8", "#dfb296"], roof: "#d47c5c",
    glass: "#4f7690", lit: 0,
    zones: { homes: "#ebdfcd", civic: "#e8d2bd", trade: "#eaddb9", works: "#d6d2c8" },
    land: "#e4dec9", pavement: "#f6f1e7", road: "#87919b", mark: "#ffffff",
    green: "#97bf72", pitch: "#6bae85", sand: "#eed9a4", rail: "#6f6a66", water: "#2f7f97", tree: "#4f8f4a",
    soil: "#a07d5e", plinth: "#fbfaf7", lettering: "#10263a",
    shallow: "#5aa7b0", sheen: "#86b4cc",
    table: { pool: "#edf5f8", shadow: "#6f8ea6", dark: 0.6 },
    sun: { color: "#ffefd2", power: 3.9, azimuth: 235, height: 44 },
    monuments: { shade: 1.02, flood: 0 },
    ambient: { sky: "#cfe4ff", ground: "#dccdb8", power: 2.0 }, glow: 0,
  },
  // The last sun, from low down: gold on one side and violet on the other.
  sunset: {
    label: "Sunset",
    sky: "#e6c2a4", ink: "#33183a",
    walls: ["#fff3e0", "#f1e0c8", "#e2cbb2", "#f7ead6", "#cfc8d0", "#d3a284"], roof: "#b8735c",
    glass: "#4a4163", lit: 0.05,
    zones: { homes: "#e2d6c6", civic: "#e2ccb8", trade: "#e4d5b4", works: "#c8c0c2" },
    land: "#dcd3bf", pavement: "#f5ebde", road: "#8c8596", mark: "#f8ece0",
    green: "#a3a868", pitch: "#7f9c78", sand: "#e8cfa2", rail: "#6a6170", water: "#4a628c", tree: "#6d7f42",
    soil: "#8a6c5f", plinth: "#fff6e6", lettering: "#33183a",
    shallow: "#7585a0", sheen: "#c98f70",
    table: { pool: "#fae3c6", shadow: "#6f5372", dark: 0.68 },
    street: { color: "#ffa550", power: 0.15 },
    sun: { color: "#ffcc92", power: 4.5, azimuth: 222, height: 23 },
    monuments: { shade: 0.95, flood: 0.04 },
    ambient: { sky: "#a8b6ee", ground: "#a8949a", power: 1.9 }, glow: 0,
  },
  // Moonlight on the roofs. The rest comes from the streets and the windows.
  night: {
    label: "Night",
    sky: "#0f1626", ink: "#eef2fa",
    walls: ["#8a8b98", "#737785", "#948b8b", "#7d8492", "#646774", "#8a7a77"], roof: "#6b7386",
    glass: "#1b2233", lit: 0.5,
    zones: { homes: "#363e50", civic: "#41424f", trade: "#474249", works: "#303746" },
    land: "#343c4d", pavement: "#565a68", road: "#7d6650", mark: "#ffdca6",
    green: "#3b4a40", pitch: "#46604f", sand: "#57524c", rail: "#5a606d", water: "#0c2444", tree: "#4a5e4a",
    soil: "#3b3a42", plinth: "#2b3448", lettering: "#ffd9a0",
    shallow: "#1d4263", sheen: "#3f5f96",
    table: { pool: "#2c3b5c", shadow: "#05080f", dark: 0.6 },
    street: { color: "#ffb057", power: 1.15 },
    sun: { color: "#c3d2fb", power: 1.9, azimuth: 215, height: 48 },
    monuments: { shade: 0.5, flood: 1.5 },
    ambient: { sky: "#8c9cc9", ground: "#57506a", power: 1.6 }, glow: 0.35,
    lamps: "255,186,96",
  },
  blueprint: {
    label: "Blueprint",
    sky: "#1746a2", ink: "#ffffff",
    walls: ["#2a62ca", "#2459c0", "#2f69d2", "#275ec6", "#2053b6", "#336ed6"], roof: "#3d79e2",
    glass: "#7ea8f7", lit: 0,
    zones: { homes: "#1a4bac", civic: "#1e52b6", trade: "#1c4fb1", works: "#1746a2" },
    land: "#1746a2", pavement: "#4a80de", road: "#1a4cae", mark: "#9dbdfa",
    green: "#1a4fae", pitch: "#2560c8", sand: "#2158bd", rail: "#c9dbff", water: "#0e3280", tree: "#4a80de",
    soil: "#12398a", plinth: "#12398a", lettering: "#ffffff",
    shallow: "#133c92", sheen: "#04205e",
    table: { pool: "#1d52b4", shadow: "#0b2768", dark: 0.5 },
    sun: { color: "#ffffff", power: 2.2, azimuth: 235, height: 44 },
    monuments: { shade: 1, flood: 0 }, trace: true,
    ambient: { sky: "#dfe9ff", ground: "#8fb0f0", power: 2.0 }, glow: 0,
  },
};

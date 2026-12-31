import assert from "node:assert/strict";
import { test } from "node:test";
import { EXAMPLES } from "../src/lib/city-maker/area";
import { tileFile } from "../src/lib/city-maker/landmark-files";
import { prepare, type Model } from "../src/lib/city-maker/prepare";
import { downloadCity } from "../src/lib/city-maker/source";
import { diskLandmarks } from "./disk-landmarks";

test("the model worker transfers the same meshes as the main-thread fallback", async () => {
  const area = { ...EXAMPLES[0], look: "day" } as const;
  const map = await downloadCity(area, new AbortController().signal, diskLandmarks, tileFile);
  const expected = await prepare(map, 1500);
  assert.ok(expected.shell.position.length && expected.marks.position.length);
  const worker = new Worker(new URL("../src/lib/city-maker/model.worker.ts", import.meta.url));
  try {
    const actual = await new Promise<Model>((resolve, reject) => {
      worker.onmessage = ({ data }) => data.error ? reject(data.error) : resolve(data);
      worker.onerror = (error) => reject(error.message);
      worker.postMessage({ map, maxTrees: 1500 });
    });
    for (const key of ["shell", "marks", "props", "deck"] as const) {
      assert.deepEqual(actual[key], expected[key]);
    }
  } finally {
    worker.terminate();
  }
});

test("a damaged tile is reported by the worker instead of leaving the page waiting", async () => {
  const map = await downloadCity({ ...EXAMPLES[0], look: "day" }, new AbortController().signal, diskLandmarks, tileFile);
  map.tiles[0].bytes = map.tiles[0].bytes.slice(0, 1000).fill(255, 500);
  const worker = new Worker(new URL("../src/lib/city-maker/model.worker.ts", import.meta.url));
  try {
    const answer = await new Promise<{ error?: unknown }>((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data);
      worker.onerror = (error) => reject(error.message);
      worker.postMessage({ map, maxTrees: 1500 });
    });
    assert.ok(answer.error);
  } finally {
    worker.terminate();
  }
});

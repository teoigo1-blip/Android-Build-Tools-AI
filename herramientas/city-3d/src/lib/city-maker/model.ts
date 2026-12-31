import { ModelCache } from "./model-cache";
import type { Area } from "./area";
import { fetchTerrain } from "./elevation";
import { fetchHeights } from "./heights";
import type { Model } from "./prepare";
import { downloadCity } from "./source";

const cache = new ModelCache();

/** A cache hit needs no waiting base or worker. */
export function modelFor(area: Area, signal: AbortSignal): Model | Promise<Model> {
  signal.throwIfAborted();
  const mobile = matchMedia("(pointer: coarse)").matches;
  return cache.get(area, mobile) ?? buildModel(area, mobile, signal);
}

/** One worker per square: terminating it cancels even a long triangulation. */
async function buildModel(area: Area, mobile: boolean, signal: AbortSignal): Promise<Model> {
  const maxTrees = mobile ? 1500 : 3500;
  let worker: Worker | undefined;
  try {
    worker = new Worker(new URL("./model.worker.ts", import.meta.url));
    worker.onerror = () => {
      worker?.terminate();
      worker = undefined;
    };
  } catch {
    // Some in-app browsers disallow workers.
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: (() => void) | undefined;
  try {
    const [data, terrain, heights] = await Promise.all([
      downloadCity(area, signal), fetchTerrain(area, mobile ? 96 : 128, signal), fetchHeights(area, signal),
    ]);
    const map = { ...data, terrain, heights };
    signal.throwIfAborted();
    const remember = (model: Model) => {
      signal.throwIfAborted();
      if (!data.missingLandmarks && heights) cache.put(area, mobile, model);
      return model;
    };
    const fallback = async () => (await import("./prepare")).prepare(map, maxTrees, signal);
    const running = worker;
    if (!running) return remember(await fallback());
    const result = await new Promise<Model | undefined>((resolve, reject) => {
      cancel = () => reject(signal.reason);
      signal.addEventListener("abort", cancel);
      running.onmessage = ({ data }) => data.error ? reject(data.error) : resolve(data);
      running.onerror = running.onmessageerror = () => resolve(undefined);
      // A stalled worker script must not leave the page building forever.
      timer = setTimeout(() => resolve(undefined), 8000);
      running.postMessage({ map, maxTrees });
    });
    return remember(result ?? await fallback());
  } finally {
    clearTimeout(timer);
    if (cancel) signal.removeEventListener("abort", cancel);
    worker?.terminate();
  }
}

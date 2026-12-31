import { modelBuffers } from "./model-cache";
import { prepare } from "./prepare";
import type { Download } from "./source";

self.onmessage = async ({ data }: MessageEvent<{ map: Download; maxTrees: number }>) => {
  try {
    const model = await prepare(data.map, data.maxTrees);
    self.postMessage(model, { transfer: modelBuffers(model) });
  } catch (error) {
    self.postMessage({ error });
  }
};

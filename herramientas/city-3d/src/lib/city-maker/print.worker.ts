import { preparePrint } from "./print-preview";
import type { PrintInput } from "./print";

self.onmessage = ({ data }: MessageEvent<{ input: PrintInput; width: number }>) => {
  const result = preparePrint(data.input, data.width);
  self.postMessage(result, { transfer: [result.file, result.pixels.buffer] });
};

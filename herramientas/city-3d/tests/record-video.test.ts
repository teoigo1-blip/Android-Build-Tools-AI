import assert from "node:assert/strict";
import { test } from "node:test";
import { recordVideo, outputSize, FRAMES } from "../src/lib/city-maker/record-video";

test("a cancelled recording never opens the canvas stream", async () => {
  const controller = new AbortController();
  controller.abort();
  const canvas = { captureStream: () => assert.fail("unexpected capture") } as unknown as HTMLCanvasElement;
  await assert.rejects(recordVideo(canvas, controller.signal, () => "", () => {}), { name: "AbortError" });
});

test("recording reports a missing capture API", async () => {
  await assert.rejects(recordVideo({} as HTMLCanvasElement, new AbortController().signal, () => "", () => {}), /cannot record/);
});

test("video frames use even dimensions within the encoder budget", () => {
  assert.equal(FRAMES, 240);
  assert.deepEqual(outputSize(3840, 2160), { width: 1920, height: 1080 });
  assert.deepEqual(outputSize(1170, 2532), { width: 888, height: 1920 });
  assert.deepEqual(outputSize(391, 821), { width: 392, height: 822 });
});

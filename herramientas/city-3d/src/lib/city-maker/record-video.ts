const FPS = 24;
export const FRAMES = FPS * 10;

export function outputSize(width: number, height: number) {
  // Even dimensions work with H.264. Keep portrait and landscape in the same pixel budget.
  const scale = Math.min(1, 1920 / Math.max(width, height), 1080 / Math.min(width, height));
  const even = (n: number) => Math.max(2, Math.round(n * scale / 2) * 2);
  return { width: even(width), height: even(height) };
}

function credits(ctx: CanvasRenderingContext2D, credit: string) {
  const { width, height } = ctx.canvas;
  const size = Math.max(10, Math.round(Math.min(width, height) / 42));
  ctx.font = size + "px sans-serif";
  ctx.textAlign = "center";
  const lines = [""];
  for (const word of credit.split(" ")) {
    const line = (lines.at(-1) + " " + word).trim();
    if (ctx.measureText(line).width > width * 0.94) lines.push(word);
    else lines[lines.length - 1] = line;
  }
  const band = size * (lines.length * 1.3 + 0.7);
  ctx.fillStyle = "#0f1626cc";
  ctx.fillRect(0, height - band, width, band);
  ctx.fillStyle = "#fff";
  lines.forEach((line, i) => ctx.fillText(line, width / 2, height - band + size * (1.3 * i + 1.25)));
}

/** Encode every frame on a fixed timeline, however long the graphics card takes to draw it. */
export async function recordVideo(
  canvas: HTMLCanvasElement, signal: AbortSignal,
  render: (progress: number, seconds: number) => string, report: (percent: number) => void,
): Promise<Blob> {
  signal.throwIfAborted();
  if (typeof VideoEncoder === "undefined") throw new Error("This browser cannot record video");
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, WebMOutputFormat, canEncodeVideo } = await import("mediabunny");
  signal.throwIfAborted();
  const { width, height } = canvas;
  const size = outputSize(width, height);
  const codec = await canEncodeVideo("avc", size) ? "avc" : await canEncodeVideo("vp9", size) ? "vp9" : null;
  if (!codec) throw new Error("This browser cannot record video");
  const copy = document.createElement("canvas");
  Object.assign(copy, size);
  const ctx = copy.getContext("2d", { alpha: false })!;
  const target = new BufferTarget();
  const format = codec === "avc" ? new Mp4OutputFormat() : new WebMOutputFormat();
  const output = new Output({ target, format });
  const source = new CanvasSource(copy, { codec, bitrate: 8_000_000 });
  output.addVideoTrack(source, { frameRate: FPS });
  try {
    await output.start();
    for (let frame = 0; frame < FRAMES; frame++) {
      signal.throwIfAborted();
      await new Promise(requestAnimationFrame);
      signal.throwIfAborted();
      if (canvas.width !== width || canvas.height !== height) throw new Error("The canvas changed size during the recording");
      const credit = render(frame / (FRAMES - 1), frame ? 1 / FPS : 0);
      // The WebGL drawing buffer is valid only until we yield.
      ctx.drawImage(canvas, 0, 0, copy.width, copy.height);
      credits(ctx, credit);
      await source.add(frame / FPS, 1 / FPS);
      report(Math.floor((frame + 1) * 100 / FRAMES));
    }
    await output.finalize();
    signal.throwIfAborted();
    return new Blob([target.buffer!], { type: codec === "avc" ? "video/mp4" : "video/webm" });
  } finally {
    if (output.state === "started") await output.cancel();
  }
}

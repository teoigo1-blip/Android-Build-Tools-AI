export class ResponseError extends Error {
  constructor(url: string, readonly status: number) {
    super(`${url} answered ${status}`);
  }
}

/** Several times the largest file of the map. More than this is a fault, or somebody filling the memory. */
export const MAX_BYTES = 16 * 1024 * 1024;

/**
 * Downloads a file, giving up when nothing arrives for `wait` milliseconds. In-app browsers can
 * leave a request hanging for ever, but a big file on a slow phone must be let to finish.
 * `piece`: only these bytes of the file.
 */
export async function fetchWithin(url: string, wait: number, signal?: AbortSignal, piece?: [offset: number, length: number]): Promise<Uint8Array<ArrayBuffer>> {
  signal?.throwIfAborted();
  const control = new AbortController();
  const stop = () => control.abort(signal?.reason);
  signal?.addEventListener("abort", stop);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const rearm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => control.abort(new Error(`No answer from ${new URL(url, "http://here").host}`)), wait);
  };
  try {
    rearm();
    const res = await fetch(url, { signal: control.signal, ...(piece && { headers: { Range: `bytes=${piece[0]}-${piece[0] + piece[1] - 1}` } }) });
    if (!res.ok) throw new ResponseError(res.url, res.status);
    if (piece && res.status !== 206) {
      const error = new Error(`${url} does not answer in pieces`);
      control.abort(error);
      throw error;
    }
    if (!res.body) return new Uint8Array(await res.arrayBuffer());
    const parts: Uint8Array[] = [];
    let size = 0;
    const reader = res.body.getReader();
    for (let step = await reader.read(); !step.done; step = await reader.read()) {
      rearm();
      size += step.value.length;
      if (size > MAX_BYTES) {
        const error = new Error(`${url} is too big`);
        control.abort(error);
        throw error;
      }
      parts.push(step.value);
    }
    const all = new Uint8Array(size);
    let at = 0;
    for (const part of parts) {
      all.set(part, at);
      at += part.length;
    }
    return all;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}

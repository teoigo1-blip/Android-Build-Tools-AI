import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchWithin, MAX_BYTES, ResponseError } from "../src/lib/city-maker/request";
import { withFetch } from "./fake-fetch";

const url = "https://maps.example/file";

test("a file that arrives in parts is put together in order", async () => {
  const body = new ReadableStream({
    start(c) {
      for (const part of [[1, 2], [], [3]]) c.enqueue(Uint8Array.from(part));
      c.close();
    },
  });
  assert.deepEqual([...await withFetch(() => new Response(body), () => fetchWithin(url, 1000))], [1, 2, 3]);
});

test("an endless answer is cut instead of filling the memory", async () => {
  const part = new Uint8Array(1024 * 1024);
  let sent = 0;
  const body = new ReadableStream({
    pull(c) {
      sent += part.length;
      // A limit for the test itself, in case the one under test is gone.
      if (sent > 4 * MAX_BYTES) c.close();
      else c.enqueue(part);
    },
  });
  await assert.rejects(withFetch(() => new Response(body), () => fetchWithin(url, 1000)), /too big/);
  assert.ok(sent <= MAX_BYTES + 4 * part.length);
});

test("an error keeps its status, and a silent server does not hang the page", async () => {
  await assert.rejects(
    withFetch(() => new Response(null, { status: 429 }), () => fetchWithin(url, 1000)),
    (error) => error instanceof ResponseError && error.status === 429,
  );
  const silent = (_: string, signal?: AbortSignal | null) =>
    new Promise<Response>((_, reject) => signal!.addEventListener("abort", () => reject(signal!.reason)));
  await assert.rejects(withFetch(silent, () => fetchWithin(url, 20)), /No answer from maps\.example/);
});

test("a request already cancelled never leaves", async () => {
  let asked = 0;
  const answer = () => (asked++, new Response("x"));
  await assert.rejects(withFetch(answer, () => fetchWithin(url, 1000, AbortSignal.abort(new Error("left")))), /left/);
  assert.equal(asked, 0);
});

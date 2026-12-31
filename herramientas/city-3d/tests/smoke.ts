/** Checks the headers of the built app, which only a real server sends. Run it after `bun run build`. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const port = 3987, home = `http://127.0.0.1:${port}/city`;
const server = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", `${port}`, "-H", "127.0.0.1"], { stdio: ["ignore", "ignore", "inherit"] });

async function started() {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw new Error("The server stopped. Is the app built, and the port free?");
    try {
      return await fetch(home);
    } catch {
      await sleep(250);
    }
  }
  throw new Error("The server did not start");
}

try {
  await started();
  const nonces = new Set<string>();
  for (const [path, status] of [["", 200], ["?q=%3Cscript%3Ealert(1)%3C/script%3E&at=41.6,2.3", 200], ["/missing", 404]] as const) {
    const response = await fetch(home + path), html = await response.text();
    assert.equal(response.status, status, path);
    const nonce = response.headers.get("content-security-policy")?.match(/'nonce-([^']+)'/)?.[1];
    assert.ok(nonce, `${path} has no nonce`);
    nonces.add(nonce);
    // A script without it would not run: the page would be dead.
    const scripts = html.match(/<script\b[^>]*>/gi) ?? [];
    assert.ok(scripts.length > 0 && scripts.every((tag) => tag.includes(`nonce="${nonce}"`)), `${path} has scripts without the nonce`);
    assert.ok(!html.includes("<script>alert"), "The name of a link is escaped");
  }
  assert.equal(nonces.size, 3);

  for (const path of ["", "/projects/city.jpg", "/projects/card/nothing.jpg"]) {
    const { headers } = await fetch(home + path);
    assert.equal(headers.get("x-content-type-options"), "nosniff", path);
    assert.equal(headers.get("x-frame-options"), "SAMEORIGIN", path);
    assert.equal(headers.get("x-powered-by"), null, path);
  }
  for (const path of ["/projects/near?at=48.85826,2.29450&size=600", "/projects/places?q=eiffel", "/projects/landmarks/eiffel-tower.bin", "/projects/tiles/8296-5636.pbf"]) {
    const { headers, status } = await fetch(home + path);
    assert.equal(status, 200, path);
    assert.match(headers.get("cache-control") ?? "", /max-age=86400/, path);
    assert.equal(headers.get("x-content-type-options"), "nosniff", path);
  }
  // A release with other landmarks has to ask for them at another address, or caches would answer with the old ones.
  const edition = readFileSync("build/landmarks.edition", "utf8");
  assert.match(edition, /^[0-9a-f]{12}$/);
  assert.match(await (await fetch(home)).text(), new RegExp(`/projects/near\\?at=[^"]*v=${edition}"`));
  const near = await (await fetch(`${home}/projects/near?at=48.85826,2.29450&size=600`)).json();
  assert.equal(near[0][0], "eiffel-tower");
  const [tower] = await (await fetch(`${home}/projects/places?q=torre%20eiffel`)).json();
  assert.equal(tower[0], "eiffel-tower");
  const model = `${home}/projects/landmarks/eiffel-tower.bin`, etag = (await fetch(model)).headers.get("etag");
  assert.equal((await fetch(model, { headers: { "If-None-Match": etag! } })).status, 304);
  for (const [path, status] of [["near?at=91,0&size=600", 400], ["near?at=0,0&size=5000", 400], [`places?q=${"a".repeat(201)}`, 400], ["landmarks/nothing.bin", 404], ["landmarks/..%2Findex.json", 404]] as const) {
    assert.equal((await fetch(`${home}/projects/${path}`)).status, status, path);
  }
  const optimizer = await fetch(`${home}/_next/image?url=%2Fcity%2Fprojects%2Fcity.jpg&w=640&q=75`);
  assert.equal(optimizer.status, 404, "The image optimizer is closed");
  console.log("The built app sends the expected headers.");
} finally {
  server.kill();
}

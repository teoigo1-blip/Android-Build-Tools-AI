import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import config from "../next.config";
import { contentSecurityPolicy } from "../src/lib/security";
import { proxy } from "../src/proxy";

const read = (policy: string) =>
  new Map(policy.split("; ").map((line) => [line.slice(0, line.indexOf(" ")), line.split(" ").slice(1)]));

test("only scripts with the nonce run, and nothing can be embedded or rebased", () => {
  const policy = read(contentSecurityPolicy("abc"));
  assert.deepEqual(policy.get("script-src"), ["'self'", "'nonce-abc'", "'strict-dynamic'"]);
  assert.deepEqual(policy.get("default-src"), ["'self'"]);
  for (const name of ["object-src", "base-uri", "frame-src"]) assert.deepEqual(policy.get(name), ["'none'"]);
  assert.deepEqual(policy.get("frame-ancestors"), ["'self'"]);
});

test("the policy never allows a whole scheme, and Google only with analytics", () => {
  for (const [name, values] of read(contentSecurityPolicy("abc", { analytics: true }))) {
    for (const value of values) assert.ok(!["*", "https:", "http:"].includes(value), `${name} ${value}`);
  }
  assert.ok(!contentSecurityPolicy("abc").includes("google"));
  assert.deepEqual(read(contentSecurityPolicy("abc", { analytics: true })).get("img-src")?.slice(-3), [
    "https://www.googletagmanager.com", "https://*.google-analytics.com", "https://*.analytics.google.com",
  ]);
  assert.ok(!contentSecurityPolicy("abc").includes("unsafe-eval"));
});

test("every page gets its own nonce, and a visitor cannot choose it", () => {
  const ask = () => proxy(new NextRequest("https://example.com/city", {
    headers: { "x-nonce": "forged", "content-security-policy": "script-src 'nonce-forged'" },
  }));
  const seen = new Set<string>();
  for (let i = 0; i < 20; i++) {
    const { headers } = ask();
    const policy = headers.get("content-security-policy")!;
    const nonce = policy.match(/'nonce-([^']+)'/)![1];
    assert.ok(atob(nonce).length >= 32);
    // How Next.js hands the changed request headers to the page.
    assert.equal(headers.get("x-middleware-request-x-nonce"), nonce);
    assert.equal(headers.get("x-middleware-request-content-security-policy"), policy);
    assert.ok(!policy.includes("forged"));
    seen.add(nonce);
  }
  assert.equal(seen.size, 20);
});

test("every response has the security headers, and the image optimizer is closed", async () => {
  const [{ source, headers }] = await config.headers!();
  assert.equal(source, "/:path*");
  const names = headers.map(({ key }) => key);
  for (const name of ["X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy"]) assert.ok(names.includes(name), name);
  assert.equal(config.images?.unoptimized, true);
  assert.equal(config.poweredByHeader, false);
});

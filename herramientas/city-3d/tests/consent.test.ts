import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { CONSENT_KEY, getConsentSnapshot, setConsent, subscribeConsent } from "../src/lib/consent";

const globals = globalThis as unknown as Record<string, unknown>;
let stored: Map<string, string>, written: string[], reloads: number, full: boolean;

beforeEach(() => {
  stored = new Map();
  written = [];
  reloads = 0;
  full = false;
  globals.window = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem(key: string, value: string) {
        if (full) throw new Error("QuotaExceededError");
        stored.set(key, value);
      },
      removeItem: (key: string) => stored.delete(key),
    },
  });
  globals.document = {
    get cookie() { return "_ga=1; _ga_ABC=2; session=3"; },
    set cookie(value: string) { written.push(value); },
  };
  globals.location = { hostname: "projects.example.com", reload: () => reloads++ };
});
afterEach(() => {
  // Leaves no choice kept in memory for the next test.
  full = false;
  setConsent("denied");
  for (const name of ["window", "document", "location"]) delete globals[name];
});

test("without a valid choice there is no consent", () => {
  assert.equal(getConsentSnapshot(), null);
  for (const value of ["", "true", "GRANTED", "pending"]) {
    stored.set(CONSENT_KEY, value);
    assert.equal(getConsentSnapshot(), null);
  }
});

test("withdrawing consent removes only the analytics cookies and reloads the page", () => {
  let told = 0;
  const stop = subscribeConsent(() => told++);
  setConsent("granted");
  assert.equal(getConsentSnapshot(), "granted");
  assert.equal(reloads, 0);
  setConsent("denied");
  assert.equal(getConsentSnapshot(), "denied");
  assert.equal(reloads, 1);
  assert.equal(told, 2);
  assert.ok(written.some((c) => c.startsWith("_ga_ABC=;") && c.endsWith("domain=.example.com")));
  assert.ok(written.every((c) => c.startsWith("_ga") && c.includes("1970")));
  stop();
});

test("a refusal counts even when the browser cannot save it", () => {
  setConsent("granted");
  full = true;
  setConsent("denied");
  assert.equal(getConsentSnapshot(), "denied");
  assert.equal(stored.get(CONSENT_KEY), undefined);
});

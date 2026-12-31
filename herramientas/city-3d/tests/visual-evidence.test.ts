import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { hasVisualEvidence } from "../tools/visual-evidence";

test("the PR needs two distinct uploaded images in the same comparison row", () => {
  const before = "![Before](https://github.com/user-attachments/assets/one)";
  const after = '<img width="390" src="https://github.com/user-attachments/assets/two" />';
  const template = readFileSync(".github/pull_request_template.md", "utf8");
  assert.equal(hasVisualEvidence(template), false);
  assert.equal(hasVisualEvidence(`| Phone | ${before} | |`), false);
  assert.equal(hasVisualEvidence(`| Phone | ${before} | ${before} |`), false);
  assert.equal(hasVisualEvidence(`| Phone | ${before} | ${after} |`), true);
});

test("nonvisual changes need a visible explanation", () => {
  assert.equal(hasVisualEvidence("<!-- No visual change — internal only -->"), false);
  assert.equal(hasVisualEvidence("<!--\nNo visual change — internal only"), false);
  assert.equal(hasVisualEvidence("No visual change"), false);
  assert.equal(hasVisualEvidence("Sin cambios visuales — solo cambia la caché."), true);
  assert.equal(hasVisualEvidence("No visual change — only changes the cache expiry."), true);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
const css = await readFile(new URL("../public/styles.css", import.meta.url), "utf8");

test("map UI exposes a working 2D and 2.5D toggle", () => {
  assert.match(html, /id="view-mode-button"/);
  assert.match(app, /querySelector\("#view-mode-button"\)\.addEventListener\("click"/);
  assert.match(app, /map\.easeTo\(\{ pitch:/);
  assert.match(app, /viewModeButton\.setAttribute\("aria-pressed"/);
});

test("map layout gives the map the primary responsive canvas", () => {
  assert.match(css, /width:min\(100% - 32px, 1440px\)/);
  assert.match(css, /height:min\(76vh,860px\)/);
  assert.match(css, /height:70vh; min-height:440px/);
});

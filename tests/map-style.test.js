import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
const config = JSON.parse(
  await readFile(new URL("../public/map-config.json", import.meta.url), "utf8")
);

test("2.5D map keeps north-up orientation", () => {
  assert.match(app, /bearing:\s*0/);
  assert.match(app, /pitch:\s*isCityMap\s*\?\s*52\s*:\s*32/);
});

test("building extrusion is restricted to footprints with height metadata", () => {
  assert.match(app, /type:\s*"fill-extrusion"/);
  assert.match(app, /source-layer:\s*"buildings"/);
  assert.match(app, /\["any",\s*\["has",\s*"height"\],\s*\["has",\s*"building:levels"\]\]/);
});

test("building heights have conservative lower and upper bounds", () => {
  assert.match(app, /"min",\s*60,\s*\[\s*"max",\s*3/);
  assert.match(app, /"fill-extrusion-vertical-gradient":\s*true/);
});

test("citywide QA tiles are not silently promoted to production", () => {
  assert.equal(config.cityPmtilesUrl, "");
  assert.equal(config.citywideBuild.status, "qa-artifact-only");
  assert.equal(config.coverage, "market-pilot-only");
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
const config = JSON.parse(
  await readFile(new URL("../public/map-config.json", import.meta.url), "utf8")
);

test("2.5D map keeps north-up orientation", () => {
  assert.match(app, /bearing:\s*0/);
  assert.match(app, /pitch:\s*is2_5DView\s*\?\s*\(isCityMap\s*\?\s*52\s*:\s*32\)\s*:\s*0/);
});

test("building extrusion is restricted to footprints with height metadata", () => {
  assert.match(app, /type:\s*"fill-extrusion"/);
  assert.match(app, /"source-layer":\s*"buildings"/);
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

test("city buildings use category-aware footprints and shared explicit height expression", () => {
  assert.match(app, /"industrial", "#b8b2a7"/);
  assert.match(app, /"apartments", "#c7b9a5"/);
  assert.match(app, /const buildingHeight =/);
  assert.match(app, /"fill-extrusion-height": buildingHeight/);
  assert.match(app, /id: "city-buildings-2-5d"/);
});

test("building shadows are subtle, offset, and limited to explicit height data", () => {
  const shadowStart = app.indexOf('id: "city-building-shadows"');
  const shadowEnd = app.indexOf('id: "city-buildings-2-5d"', shadowStart);
  const shadow = app.slice(shadowStart, shadowEnd);
  assert.ok(shadowStart >= 0 && shadowEnd > shadowStart);
  assert.match(shadow, /\["has", "height"\]/);
  assert.match(shadow, /\["has", "building:levels"\]/);
  assert.match(shadow, /"fill-extrusion-opacity": 0\.2/);
  assert.match(shadow, /"fill-extrusion-translate": \[2, 3\]/);
});

test("live pilot buildings use the same height metadata filter and subtle shadow cue", () => {
  const pilot = app.slice(app.indexOf("function addPilotLayers"), app.indexOf("function addPilotStreetLayers"));
  assert.match(pilot, /id: "pilot-building-shadows"/);
  assert.match(pilot, /id: "pilot-buildings-2-5d"/);
  assert.match(pilot, /const pilotBuildingHeight =/);
  assert.match(pilot, /const pilotBuildingFilter =/);
  assert.match(pilot, /"fill-extrusion-translate": \[2, 3\]/);
  assert.match(pilot, /"apartments", "#c7b9a5"/);
});

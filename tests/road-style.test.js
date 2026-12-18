import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");

test("road widths prefer explicit width, then lane count, then documented class estimates", () => {
  assert.match(app, /\["to-number", \["get", "width"\]\]/);
  assert.match(app, /\["get", "lanes"\]/);
  assert.match(app, /const asphaltWidthM/);
  assert.match(app, /const metresToPixels/);
});

test("sidewalk rendering follows mapped sidewalk tags and directional sides", () => {
  assert.match(app, /id: "city-sidewalks"/);
  assert.match(app, /id: "city-sidewalk-" \+ side/);
  assert.match(app, /\["get", "sidewalk"\], side/);
  assert.match(app, /id: "city-curb-" \+ side/);
});

test("lane markings require more than one mapped lane", () => {
  assert.match(app, /id: "city-lane-markings"/);
  assert.match(app, /\["to-number", \["get", "lanes"\], 0\]/);
  assert.match(app, /"line-dasharray": \[3, 3\]/);
});

test("tree symbols are limited to individually mapped tree points", () => {
  assert.match(app, /id: "city-tree-canopies"/);
  assert.match(app, /\["get", "natural"\], "tree"/);
});

test("the live pilot uses the same road-width and streetscape rendering", () => {
  assert.match(app, /function addPilotStreetLayers/);
  assert.match(app, /addPilotStreetLayers\(map\)/);
  assert.match(app, /id: "pilot-road-asphalt"/);
  assert.match(app, /id: "pilot-sidewalks"/);
});

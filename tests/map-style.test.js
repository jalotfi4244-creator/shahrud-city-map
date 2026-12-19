import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
const config = JSON.parse(
  await readFile(new URL("../public/map-config.json", import.meta.url), "utf8")
);

test("map remains north-up in both viewing modes", () => {
  assert.match(app, /bearing:\s*0/);
  assert.match(app, /pitch:\s*is2_5DView\s*\?/);
});

test("current city renderer contains road-network layers and mapped street furniture only", () => {
  for (const id of ["city-road-surfaces", "city-roads-casing", "city-roads", "city-sidewalks", "city-curb-edges",
    "city-bridge-deck-edges", "city-pedestrian-crossings"]) {
    assert.ok(app.includes('id: "' + id + '"') || app.includes('layer("' + id + '"'), "missing " + id);
  }
  assert.doesNotMatch(app, /id: "city-lane-markings"/);
  assert.match(app, /id: "city-tree-canopies"/);
  assert.match(app, /id: "city-tunnel-edge-casing"/);
  assert.match(app, /id: "city-tunnel-centerline"/);
  assert.match(app, /id: "city-bridge-deck-edges"/);
});

test("buildings and public-place overlays are not rendered in the current map phase", () => {
  assert.doesNotMatch(app, /id: "city-buildings-2-5d"/);
  assert.doesNotMatch(app, /id: "city-building-shadows"/);
  assert.doesNotMatch(app, /layer\("city-amenities"/);
  assert.doesNotMatch(app, /layer\("city-green-polygons"/);
  assert.doesNotMatch(app, /id: "pilot-buildings-2-5d"/);
  assert.doesNotMatch(app, /id: "pilot-building-shadows"/);
});

test("pilot rendering is limited to highway-tagged lines", () => {
  const pilot = app.slice(app.indexOf("function addPilotStreetLayers"), app.indexOf("function addCityLayers"));
  assert.match(pilot, /\["has", "highway"\]/);
  assert.match(app, /addPilotStreetLayers\(map\)/);
  assert.doesNotMatch(app, /addPilotLayers\(map\)/);
});

test("parcel polygons are not fabricated from building footprints or landuse", () => {
  assert.doesNotMatch(app, /source-layer":\s*"land_parcels"/);
  assert.doesNotMatch(app, /id: "city-buildings"/);
});

test("citywide QA tiles are not silently promoted to production", () => {
  assert.equal(config.cityPmtilesUrl, "/data/shahrud-city-roads.pmtiles");
  assert.equal(config.citywideBuild.status, "qa-artifact-only");
  assert.equal(config.coverage, "citywide-roads-only");
  assert.equal(config.publishedRoadOnly.status, "published-worker-asset");
});

test("mapped roundabout polygons are outlined without fabricated island fills", () => {
  for (const id of ["city-roundabout-boundaries", "pilot-roundabout-boundaries"]) {
    assert.ok(app.includes('id: "' + id + '"'), "missing " + id);
  }
  assert.equal((app.match(/id: "(?:city|pilot)-roundabout-boundaries"/g) || []).length, 2);
  assert.match(app, /\["==", \["geometry-type"\], "Polygon"\], \["==", \["get", "junction"\], "roundabout"\]\]/);
  assert.match(app, /id: "city-roundabout-relief"/);
});

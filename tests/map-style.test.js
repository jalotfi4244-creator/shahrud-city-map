import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
const config = JSON.parse(
  await readFile(new URL("../public/map-config.json", import.meta.url), "utf8")
);

test("map remains north-up and supports close inspection zoom", () => {
  assert.match(app, /maxZoom:\s*22/);
  assert.match(app, /19, 8\.326, 20, 16\.652, 22, 66\.608/);
  assert.match(app, /bearing:\s*0/);
  assert.match(app, /pitch:\s*is2_5DView\s*\?/);
});

test("current city renderer contains road-network layers and mapped street furniture only", () => {
  for (const id of ["city-roads-casing", "city-roads", "city-sidewalks", "city-curb-edges",
    "city-bridge-deck-edges", "city-pedestrian-crossings"]) {
    assert.ok(app.includes('id: "' + id + '"') || app.includes('layer("' + id + '"'), "missing " + id);
  }
  assert.doesNotMatch(app, /id: "city-lane-markings"/);
  assert.doesNotMatch(app, /id: "city-tree-canopies"/);
  assert.match(app, /id: "city-tunnel-edge-casing"/);
  assert.match(app, /id: "city-tunnel-centerline"/);
  assert.match(app, /id: "city-bridge-deck-edges"/);
});

test("all building renderers stay disabled during the streetscape-only phase", () => {
  const blockStart = app.indexOf('id: "city-building-blocks"');
  const blockEnd = app.indexOf("});", blockStart);
  const spriteStart = app.indexOf('id: "city-custom-building-sprites"');
  const spriteEnd = app.indexOf("});", spriteStart);
  const previewStart = app.indexOf('id: "city-building-sprite-preview"');
  const previewEnd = app.indexOf("});", previewStart);
  assert.ok(blockStart >= 0 && app.slice(blockStart, blockEnd).includes('layout: { visibility: "none" }'));
  assert.ok(spriteStart >= 0 && app.slice(spriteStart, spriteEnd).includes('visibility: "none"'));
  assert.ok(previewStart >= 0 && app.slice(previewStart, previewEnd).includes('visibility: "none"'));
  assert.ok(app.includes('"source-layer": "buildings"'));
  assert.ok(app.includes("loadCustomBuildingSprites(map)"));
  assert.ok(!app.includes('setLayoutProperty("city-custom-building-sprites"'));
  assert.ok(!app.includes('setLayoutProperty("city-building-sprite-preview"'));
  assert.ok(!app.includes('id: "city-building-shadows"'));
  assert.ok(!app.includes('id: "pilot-buildings-2-5d"'));
  assert.ok(!app.includes('id: "pilot-building-shadows"'));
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
  assert.equal(config.cityPmtilesUrl, "/data/shahrud-city-map.pmtiles");
  assert.equal(config.citywideBuild.status, "qa-artifact-only");
  assert.equal(config.coverage, "citywide-streetscape");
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


test("20 metre editable tile grid is deterministic and independent of zoom", () => {
  assert.match(app, /const EDIT_TILE_SIZE_M = 20/);
  assert.match(app, /function editTileId\(eastIndex, northIndex\)/);
  assert.match(app, /"T20-E" \+ eastIndex \+ "-N" \+ northIndex/);
  assert.match(app, /function buildVisibleEditTiles\(bounds\)/);
  assert.match(app, /id: "editable-20m-tile-borders"/);
  assert.match(app, /addEditableTileGrid\(map\)/);
  assert.match(app, /mapInstance\.getZoom\(\) < 17/);
  assert.match(app, /selectedTileId = feature\.properties\.tile_id/);
});

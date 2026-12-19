import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";

const config = JSON.parse(await readFile(new URL("../public/map-config.json", import.meta.url), "utf8"));
const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
const workflow = await readFile(new URL("../.github/workflows/city-vector-tiles.yml", import.meta.url), "utf8");
const publishWorkflow = await readFile(new URL("../.github/workflows/publish-city-roads.yml", import.meta.url), "utf8");
const extractWorkflow = await readFile(new URL("../.github/workflows/city-data-extract.yml", import.meta.url), "utf8");
const prepare = await readFile(new URL("../scripts/prepare-city-layers.py", import.meta.url), "utf8");
const pilotQuery = await readFile(new URL("../data/queries/shahrud-market-pilot.ql", import.meta.url), "utf8");
const pilotExtract = await readFile(new URL("../.github/workflows/pilot-extract.yml", import.meta.url), "utf8");
const pilotBuild = await readFile(new URL("../.github/workflows/pilot-vector-tiles.yml", import.meta.url), "utf8");
const pilotPrepare = await readFile(new URL("../scripts/prepare-pilot-tiles.mjs", import.meta.url), "utf8");
const pilotExtractScript = await readFile(new URL("../scripts/extract-pilot-from-city.py", import.meta.url), "utf8");
const pilotQa = await readFile(new URL("../scripts/report-pilot-qa.mjs", import.meta.url), "utf8");
const storeSchema = await readFile(new URL("../database/migrations/0001_store_admin.sql", import.meta.url), "utf8");
const storeHardening = await readFile(new URL("../database/migrations/0002_store_audit_immutability.sql", import.meta.url), "utf8");

test("city vector workflow produces a separate road-only visual-review artifact", () => {
  assert.match(workflow, /output\/shahrud-city-roads\.pmtiles/);
  assert.match(workflow, /-L road_surfaces:ndjson\/road_surfaces\.geojsonl/);
  assert.match(workflow, /-L roads:ndjson\/roads\.geojsonl/);
  const roadOnlyBuild = workflow.slice(workflow.indexOf("Build road-only city PMTiles"), workflow.indexOf("Upload citywide vector tiles"));
  assert.doesNotMatch(roadOnlyBuild, /-L buildings:|-L amenities:|-L waterways:|-L green_open:/);
  assert.match(roadOnlyBuild, /productionEnabled:false/);
  const upload = workflow.slice(workflow.indexOf("Upload citywide vector tiles"));
  assert.ok(upload.includes("output/shahrud-city-roads.pmtiles"));
  assert.ok(upload.includes("output/road-only-review.json"));
});

test("production publishing contains the citywide streetscape layers and keeps buildings deferred", () => {
  assert.ok(publishWorkflow.includes("layers: ['road_surfaces', 'roads', 'amenities', 'green_open']"));
  assert.match(publishWorkflow, /surfaceGeometry: 'merged-asphalt-polygons-estimated-from-osm-centerlines'/);
  assert.match(publishWorkflow, /estimated from OSM road centerlines/);
  assert.deepEqual(config.publishedRoadOnly.layers, ["road_surfaces", "roads", "amenities", "green_open"]);
  assert.equal(config.publishedRoadOnly.buildings, false);
  assert.match(config.publishedRoadOnly.amenities, /street-lamps/);
  assert.equal(config.publishedRoadOnly.waterways, false);
  assert.match(config.publishedRoadOnly.greenOpen, /parks-green-areas-and-tree-points/);
});

test("latest road-only review artifact is traceable and remains unpublished", () => {
  assert.equal(config.roadOnlyReview.status, "committed-awaiting-worker-deploy");
  assert.equal(config.roadOnlyReview.runId, 50461900680);
  assert.equal(config.roadOnlyReview.pmtilesBytes, 3579414);
  assert.equal(config.roadOnlyReview.productionUrl, "");
});

test("citywide road and building archive is configured for production hosting", () => {
  assert.equal(config.cityPmtilesUrl, "/data/shahrud-city-map.pmtiles");
  assert.equal(config.coverage, "citywide-streetscape");
  assert.equal(config.pilotPmtilesUrl, "/data/shahrud-market-pilot.pmtiles");
  assert.equal(config.citywideBuild.status, "qa-artifact-only");
  assert.equal(config.publishedRoadOnly.status, "published-worker-asset");
  assert.equal(config.citywideBuild.layers.length, 6);
  assert.equal(config.pilotBuild.status, "published-worker-asset");
  assert.equal(config.pilotBuild.shopFeatures, 0);
  assert.equal(config.pilotBuild.invalidGeometryExcluded, 0);
});

test("city map contains only five public base layers and no OSM shops", () => {
  for (const layer of ["road_surfaces", "roads", "buildings", "amenities", "waterways", "green_open"]) {
    assert.ok(config.citywideBuild.layers.includes(layer));
  }
  assert.equal(config.citywideBuild.layers.includes("osm_shops"), false);
  assert.equal(app.includes('"osm_shops"'), false);
  assert.equal(app.includes('id: "city-shops"'), false);
  assert.equal(app.includes("tile.openstreetmap.org"), false);
  assert.equal(pilotQuery.includes('["shop"]'), false);
  assert.equal(pilotExtract.includes("shop,public_transport"), false);
  assert.ok(pilotExtractScript.includes('properties.pop("shop", None)'));
  assert.ok(pilotExtract.includes("shahrud-city-osm-data"));
  assert.equal(pilotExtract.includes("download.geofabrik.de"), false);
  assert.ok(pilotExtract.includes("extract-pilot-from-city.py"));
  assert.equal(pilotExtract.includes("shahrud-city.osm.pbf"), false);
  assert.equal(pilotExtract.includes("osmium extract"), false);
  assert.ok(pilotPrepare.includes("feature?.properties?.shop != null"));
  assert.ok(pilotPrepare.includes("invalidGeometryExcluded"));
  assert.ok(pilotExtractScript.includes("geometry.intersects(envelope)"));
  assert.ok(pilotExtractScript.includes("shopTagsStripped"));
  assert.ok(pilotPrepare.includes("delete normalized.id"));
  assert.ok(pilotQa.includes("function containsEmptyArray(value)"));
  assert.ok(pilotBuild.includes("input/shahrud-market-pilot.ndjson"));
  assert.ok(pilotBuild.includes("prepare-pilot-tiles.mjs"));
  assert.equal(prepare.includes('"osm_shops"'), false);
  assert.equal(workflow.includes("-L osm_shops:"), false);
  assert.equal(extractWorkflow.includes("output/shahrud-shops.geojson"), false);
  assert.ok(extractWorkflow.includes("properties |= del(.shop)"));
  assert.ok(extractWorkflow.includes(".properties.building != null"));
  assert.equal(extractWorkflow.includes("output/shahrud-city.osm.pbf\n            output/shahrud-city.geojson"), false);
  assert.ok(extractWorkflow.includes("del(.shop)"));
  assert.ok(extractWorkflow.includes(".properties.shop != null"));
  assert.ok(workflow.includes('workflows: ["Extract Shahrud city OSM data"]'));
  assert.equal(extractWorkflow.includes("tags=building,landuse,leisure,natural,amenity,shop"), false);
});

test("store locations are explicitly admin-managed, not inferred from OSM", () => {
  assert.match(config.citywideBuild.businessPolicy, /administrators create, locate and approve/i);
  assert.match(app, /فروشگاه‌ها فقط با ثبت و تأیید ادمین نمایش داده می‌شوند/);
});

test("city archive takes precedence only when a URL is explicitly configured", () => {
  assert.ok(app.includes("const selectedUrl = cityUrl || pilotUrl"));
  assert.ok(app.includes("const isCityMap = Boolean(cityUrl)"));
  assert.ok(app.includes("addCityLayers(map)"));
  assert.deepEqual(config.publishedRoadOnly.layers, ["road_surfaces", "roads", "amenities", "green_open"]);
  assert.ok(app.includes('"source-layer": "road_surfaces"'));
  assert.ok(app.includes('layer("city-roads", "roads", "line"'));
  assert.ok(app.includes('layer("city-roads-casing", "roads", "line"'));
  assert.ok(app.includes('}, "city-roads-casing");'));
  assert.ok(!app.includes('"circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 2.2, 18, 6]'));
});

test("published pilot asset is the shop-free admin-governed map layer", async () => {
  const assetPath = new URL("../public/data/shahrud-market-pilot.pmtiles", import.meta.url);
  if (config.pilotPmtilesUrl) {
    assert.equal(config.pilotPmtilesUrl, "/data/shahrud-market-pilot.pmtiles");
    assert.equal(config.pilotBuild.status, "published-worker-asset");
    await access(assetPath);
  } else {
    assert.equal(config.pilotBuild.status, "qa-artifact-only");
    await assert.rejects(access(assetPath));
  }
});

test("store database schema exposes only admin-approved records to public map reads", () => {
  assert.match(storeSchema, /created_by_admin_id TEXT NOT NULL/);
  assert.match(storeSchema, /approved_by_admin_id TEXT/);
  assert.match(storeSchema, /CREATE TABLE IF NOT EXISTS store_audit_log/);
  assert.match(storeSchema, /CREATE VIEW IF NOT EXISTS public_approved_stores/);
  assert.match(storeSchema, /WHERE status = 'approved'/);
  assert.match(storeSchema, /AND retired_at IS NULL/);
  assert.doesNotMatch(storeSchema, /CREATE TRIGGER.*public/i);
  assert.match(storeHardening, /store_audit_log_no_update/);
  assert.match(storeHardening, /store_audit_log_no_delete/);
  assert.match(storeHardening, /stores_creation_identity_immutable/);
  assert.match(storeHardening, /stores_no_hard_delete/);
  assert.match(storeHardening, /must be retired, not deleted/);
});



test("city renderer keeps building footprints hidden while showing mapped trees and street lamps", () => {
  const start = app.indexOf("function addCityLayers(mapInstance)");
  const end = app.indexOf("async function initMap()", start);
  assert.ok(start >= 0 && end > start, "city renderer function must be present");
  const cityRenderer = app.slice(start, end);
  assert.ok(cityRenderer.includes('"source-layer": "buildings"'), "building source may remain available for later");
  assert.ok(cityRenderer.includes('id: "city-building-blocks"'), "building layer remains prepared but disabled");
  const buildingLayerStart = cityRenderer.indexOf('id: "city-building-blocks"');
  const buildingLayerText = cityRenderer.slice(buildingLayerStart, buildingLayerStart + 650);
  assert.ok(buildingLayerText.includes('layout: { visibility: "none" }'), "buildings must remain hidden during streetscape work");
  for (const forbidden of ['"source-layer": "waterways"', 'id: "city-amenities"', 'id: "city-waterways"']) {
    assert.equal(cityRenderer.includes(forbidden), false, `unexpected public layer: ${forbidden}`);
  }
  assert.ok(cityRenderer.includes('"source-layer": "green_open"'), "mapped green areas and tree points must be available");
  assert.ok(cityRenderer.includes('id: "city-mapped-tree-canopies"'), "individually mapped tree points must render");
  assert.ok(cityRenderer.includes('id: "city-mapped-street-lamps"'), "mapped street lamps must render");
  assert.ok(cityRenderer.includes('id: "city-boulevard-medians"'), "mapped boulevard medians must render");
  assert.ok(cityRenderer.includes('id: "city-boulevard-tree-rows"'), "mapped boulevard tree rows must render");
  assert.ok(cityRenderer.includes('id: "city-traffic-island-points"'), "mapped traffic islands must render");
  assert.ok(cityRenderer.includes('id: "city-boulevard-hedges"'), "mapped boulevard hedges must render");
  assert.ok(extractWorkflow.includes("area:highway,traffic_calming,barrier"), "extract mapped boulevard and traffic-island tags");
  assert.ok(extractWorkflow.includes(".properties["area:highway"] != null"), "export mapped traffic-island polygons into the green streetscape layer");
});

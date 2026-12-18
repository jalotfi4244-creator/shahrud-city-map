import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";

const config = JSON.parse(await readFile(new URL("../public/map-config.json", import.meta.url), "utf8"));
const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
const workflow = await readFile(new URL("../.github/workflows/city-vector-tiles.yml", import.meta.url), "utf8");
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
const adminAuthSchema = await readFile(new URL("../database/migrations/0003_admin_auth.sql", import.meta.url), "utf8");

test("citywide archive stays disabled until production hosting is configured", () => {
  assert.equal(config.cityPmtilesUrl, "");
  assert.ok(["citywide-qa-artifact-only", "market-pilot-only"].includes(config.coverage));
  assert.equal(config.pilotPmtilesUrl, "/data/shahrud-market-pilot.pmtiles");
  assert.equal(config.citywideBuild.status, "qa-artifact-only");
  assert.equal(config.citywideBuild.layers.length, 5);
  assert.equal(config.pilotBuild.status, "published-worker-asset");
  assert.equal(config.pilotBuild.shopFeatures, 0);
  assert.equal(config.pilotBuild.invalidGeometryExcluded, 0);
});

test("city map contains only five public base layers and no OSM shops", () => {
  for (const layer of ["roads", "buildings", "amenities", "waterways", "green_open"]) {
    assert.ok(app.includes('"'+layer+'"'), "Missing source-layer name " + layer);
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

test("administrator auth stores only token digests and keeps security events immutable", () => {
  assert.match(adminAuthSchema, /CREATE TABLE IF NOT EXISTS admin_users/);
  assert.match(adminAuthSchema, /CREATE TABLE IF NOT EXISTS admin_sessions/);
  assert.match(adminAuthSchema, /token_hash TEXT NOT NULL UNIQUE/);
  assert.match(adminAuthSchema, /csrf_hash TEXT NOT NULL/);
  assert.match(adminAuthSchema, /CREATE TABLE IF NOT EXISTS admin_login_limits/);
  assert.match(adminAuthSchema, /limit_key_hash TEXT PRIMARY KEY/);
  assert.match(adminAuthSchema, /CREATE TABLE IF NOT EXISTS admin_security_events/);
  assert.match(adminAuthSchema, /admin_security_events_no_update/);
  assert.match(adminAuthSchema, /admin_security_events_no_delete/);
  assert.match(adminAuthSchema, /admin_users_no_hard_delete/);
  assert.match(adminAuthSchema, /admin_sessions_no_hard_delete/);
  assert.doesNotMatch(adminAuthSchema, /INSERT INTO admin_users/i);
});

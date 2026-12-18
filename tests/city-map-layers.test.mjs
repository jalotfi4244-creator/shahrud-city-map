import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const config = JSON.parse(await readFile(new URL("../public/map-config.json", import.meta.url), "utf8"));
const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");

test("citywide archive stays disabled until production hosting is configured", () => {
  assert.equal(config.cityPmtilesUrl, "");
  assert.equal(config.coverage, "market-pilot-only");
  assert.ok(config.pilotPmtilesUrl.endsWith("/shahrud-market-pilot.pmtiles"));
});

test("renderer supports all six named city vector source layers", () => {
  for (const layer of ["roads", "buildings", "osm_shops", "amenities", "waterways", "green_open"]) {
    assert.ok(app.includes('"'+layer+'"'), "Missing source-layer name " + layer);
  }
});

test("city archive takes precedence only when a URL is explicitly configured", () => {
  assert.ok(app.includes("const selectedUrl = cityUrl || pilotUrl"));
  assert.ok(app.includes("const isCityMap = Boolean(cityUrl)"));
  assert.ok(app.includes("addCityLayers(map)"));
});

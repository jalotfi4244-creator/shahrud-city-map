import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const script = fileURLToPath(new URL("../scripts/extract-pilot-from-city.mjs", import.meta.url));

test("pilot extraction excludes shop POIs but preserves base-map geometry", async () => {
  const dir = await mkdtemp(join(tmpdir(), "shahrud-pilot-"));
  try {
    const input = join(dir, "city.geojson");
    const output = join(dir, "pilot.geojson");
    const report = join(dir, "qa.json");
    const features = [
      { type: "Feature", id: "shop-only", properties: { shop: "bakery", name: "unapproved shop" }, geometry: { type: "Point", coordinates: [54.96, 36.42] } },
      { type: "Feature", id: "building-shop", properties: { building: "retail", shop: "supermarket" }, geometry: { type: "Polygon", coordinates: [[[54.96,36.42],[54.961,36.42],[54.961,36.421],[54.96,36.421],[54.96,36.42]]] } },
      { type: "Feature", id: "road", properties: { highway: "residential" }, geometry: { type: "LineString", coordinates: [[54.954,36.422],[54.976,36.422]] } },
      { type: "Feature", id: "outside", properties: { shop: "clothes" }, geometry: { type: "Point", coordinates: [55.01,36.42] } }
    ];
    await writeFile(input, JSON.stringify({ type: "FeatureCollection", features }));
    const result = spawnSync(process.execPath, [script, input, output, report], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const collection = JSON.parse(await readFile(output, "utf8"));
    const qa = JSON.parse(await readFile(report, "utf8"));
    assert.equal(collection.features.length, 2);
    assert.ok(collection.features.some(f => f.properties.building === "retail"));
    assert.ok(collection.features.some(f => f.properties.highway === "residential"));
    assert.ok(collection.features.every(f => f.properties.shop == null));
    assert.equal(qa.shopsExcluded, 1);
    assert.equal(qa.shopTagsStripped, 1);
    assert.equal(qa.outsideEnvelopeExcluded, 1);
    assert.equal(qa.output, 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

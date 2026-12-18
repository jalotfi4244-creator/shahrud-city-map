import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

test("accepts Osmium export @type and @id relation metadata", async () => {
  const dir = await mkdtemp(join(tmpdir(), "shahrud-osmium-relation-test-"));
  const input = join(dir, "input.geojson");
  const output = join(dir, "boundary.geojson");
  const qa = join(dir, "qa.json");
  const feature = {
    type: "Feature",
    id: "r11506311",
    properties: {
      "@type": "relation",
      "@id": 11506311,
      boundary: "administrative",
      admin_level: "7",
      place: "city",
      name: "Shahrud"
    },
    geometry: {
      type: "MultiPolygon",
      coordinates: [[[
        [54.9, 36.3],
        [55.0, 36.3],
        [55.0, 36.4],
        [54.9, 36.4],
        [54.9, 36.3]
      ]]]
    }
  };
  await writeFile(input, JSON.stringify({ type: "FeatureCollection", features: [feature] }));
  const result = spawnSync(process.execPath, [
    new URL("../scripts/validate-boundary-export.mjs", import.meta.url).pathname,
    input, output, qa
  ], { encoding: "utf8" });
  try {
    assert.equal(result.status, 0, result.stderr);
    const collection = JSON.parse(await readFile(output, "utf8"));
    const report = JSON.parse(await readFile(qa, "utf8"));
    assert.equal(collection.features.length, 1);
    assert.equal(collection.features[0].properties.osm_id, 11506311);
    assert.equal(report.relationId, 11506311);
    assert.equal(report.geometryTopologyValid, true);
    assert.equal(report.selfIntersectionCount, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

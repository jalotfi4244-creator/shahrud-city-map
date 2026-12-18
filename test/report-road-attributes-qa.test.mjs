import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

test("road attribute QA separates lane semantics from explicit painted-marking tags", async () => {
  const dir = await mkdtemp(join(tmpdir(), "shahrud-road-attributes-"));
  const input = join(dir, "roads.geojson");
  const output = join(dir, "qa.json");
  const collection = {
    type: "FeatureCollection",
    features: [
      { type: "Feature", properties: { highway: "primary", width: "12", surface: "asphalt", lane_markings: "yes", centreline: "solid", "turn:lanes": "left|through", sidewalk: "both", "parking:lane:right": "parallel" }, geometry: { type: "LineString", coordinates: [[54.9, 36.4], [54.91, 36.4]] } },
      { type: "Feature", properties: { highway: "residential", lanes: "2", "turn:lanes": "through|through", "sidewalk:left": "yes", "crossing": "unmarked" }, geometry: { type: "LineString", coordinates: [[54.9, 36.41], [54.91, 36.41]] } },
      { type: "Feature", properties: { highway: "service", "change:lanes": "yes", bridge: "yes", tunnel: "no" }, geometry: { type: "LineString", coordinates: [[54.9, 36.42], [54.91, 36.42]] } }
    ]
  };
  await writeFile(input, JSON.stringify(collection));
  const run = spawnSync(process.execPath, [
    new URL("../scripts/report-road-attributes-qa.mjs", import.meta.url).pathname,
    input, output
  ], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  const qa = JSON.parse(await readFile(output, "utf8"));
  assert.equal(qa.schemaVersion, 2);
  assert.equal(qa.totals.lineFeatures, 3);
  assert.equal(qa.lineTagCoverage.width.taggedLineFeatures, 1);
  assert.equal(qa.lineTagCoverage.lane_markings.taggedLineFeatures, 1);
  assert.equal(qa.lineTagCoverage.centreline.taggedLineFeatures, 1);
  assert.equal(qa.lineTagCoverage["turn:lanes"].taggedLineFeatures, 2);
  assert.equal(qa.lineTagCoverage["change:lanes"].taggedLineFeatures, 1);
  assert.equal(qa.lineTagCoverage.sidewalk.taggedLineFeatures, 1);
  assert.equal(qa.lineTagCoverage["sidewalk:left"].taggedLineFeatures, 1);
  assert.equal(qa.lineTagCoverage["parking:lane:right"].taggedLineFeatures, 1);
  assert.match(qa.interpretation.laneMarkings, /do not prove painted markings/);
  assert.match(qa.warnings.join(" "), /not lane-marking geometry/);
  await rm(dir, { recursive: true, force: true });
});

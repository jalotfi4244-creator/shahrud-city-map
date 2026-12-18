import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

test("spatial QA distinguishes crossing ways from untagged dependencies and outside POIs", async () => {
  const dir = await mkdtemp(join(tmpdir(), "shahrud-extent-qa-"));
  const input = join(dir, "features.geojson");
  const output = join(dir, "qa.json");
  const envelope = join(dir, "envelope.json");
  const collection = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        id: "way/10",
        properties: { type: "way", id: 10, highway: "residential" },
        geometry: { type: "LineString", coordinates: [[54.95, 36.42], [55.10, 36.42]] }
      },
      {
        type: "Feature",
        id: "node/20",
        properties: { type: "node", id: 20 },
        geometry: { type: "Point", coordinates: [55.2, 36.42] }
      },
      {
        type: "Feature",
        id: "node/30",
        properties: { type: "node", id: 30, shop: "supermarket", name: "Outside shop" },
        geometry: { type: "Point", coordinates: [55.2, 36.42] }
      },
      {
        type: "Feature",
        id: "way/40",
        properties: { type: "way", id: 40, highway: "service", name: "Outside service road" },
        geometry: { type: "LineString", coordinates: [[55.2, 36.4], [55.21, 36.41]] }
      },
      {
        type: "Feature",
        id: "way/50",
        properties: { type: "way", id: 50, landuse: "forest" },
        geometry: { type: "Polygon", coordinates: [[[55.2, 36.4], [55.21, 36.4], [55.21, 36.41], [55.2, 36.41], [55.2, 36.4]]] }
      }
    ]
  };
  await writeFile(input, JSON.stringify(collection));
  await writeFile(envelope, JSON.stringify({
    bufferedBounds: { west: 54.9, south: 36.3, east: 55.0, north: 36.5 }
  }));
  const result = spawnSync(process.execPath, [
    new URL("../scripts/report-pilot-qa.mjs", import.meta.url).pathname,
    input, output, envelope
  ], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const qa = JSON.parse(await readFile(output, "utf8"));
  assert.equal(qa.extentQA.outsideCoordinateCount, 10);
  assert.equal(qa.extentQA.featuresWithOutsideCoordinates, 5);
  assert.equal(qa.extentQA.featuresWithBoundingBoxOverlappingEnvelopeAndOutsideCoordinates, 1);
  assert.equal(qa.extentQA.featuresWithBoundingBoxDisjointFromEnvelope, 4);
  assert.equal(qa.extentQA.untaggedDependencyPointsOutside, 1);
  assert.equal(qa.extentQA.taggedMapPointsOutside, 1);
  assert.deepEqual(qa.extentQA.boundingBoxDisjointFeaturesByGeometryType, {
    Point: 2,
    LineString: 1,
    Polygon: 1
  });
  assert.equal(qa.extentQA.disjointNonPointFeatureSamples.length, 2);
  assert.equal(qa.extentQA.disjointNonPointFeatureSamples[0].id, "way/40");
  assert.equal(qa.extentQA.disjointNonPointFeatureSamples[0].tags.highway, "service");
  assert.equal(qa.extentQA.disjointNonPointFeatureSamples[1].id, "way/50");
  assert.equal(qa.extentQA.disjointNonPointFeatureSamples[1].tags.landuse, "forest");
  assert.equal(qa.extentQA.outsideFeatureSamples[0].relationToEnvelope, "bounding_box_overlaps_envelope");
  await rm(dir, { recursive: true, force: true });
});

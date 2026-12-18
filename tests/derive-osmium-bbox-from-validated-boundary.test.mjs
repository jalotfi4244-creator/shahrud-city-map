import test from "node:test";
import assert from "node:assert/strict";
import { deriveBufferedBbox } from "../scripts/derive-osmium-bbox-from-validated-boundary.mjs";

const square = {
  type: "FeatureCollection",
  features: [{
    type: "Feature",
    properties: {},
    geometry: { type: "Polygon", coordinates: [[[54.9,36.4],[55.0,36.4],[55.0,36.5],[54.9,36.5],[54.9,36.4]]] }
  }]
};

test("derives buffered bbox from validated polygon coordinates", () => {
  const result = deriveBufferedBbox(square, 1.5);
  assert.equal(result.coordinateCount, 5);
  assert.ok(result.bufferedBounds.west < 54.9);
  assert.ok(result.bufferedBounds.east > 55.0);
  assert.ok(result.bufferedBounds.south < 36.4);
  assert.ok(result.bufferedBounds.north > 36.5);
  assert.equal(result.osmiumBbox.split(",").length, 4);
});

test("rejects unclosed boundary rings", () => {
  const invalid = structuredClone(square);
  invalid.features[0].geometry.coordinates[0].pop();
  assert.throws(() => deriveBufferedBbox(invalid), /not explicitly closed/);
});

test("rejects invalid coordinates and invalid buffers", () => {
  const invalid = structuredClone(square);
  invalid.features[0].geometry.coordinates[0][1][0] = 999;
  assert.throws(() => deriveBufferedBbox(invalid), /invalid WGS84 coordinate/);
  assert.throws(() => deriveBufferedBbox(square, 21), /between 0 and 20/);
});

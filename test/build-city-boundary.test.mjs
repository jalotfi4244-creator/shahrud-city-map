import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const script = new URL("../scripts/build-city-boundary.mjs", import.meta.url);

function relation(members) {
  return {
    elements: [{
      type: "relation",
      id: 11506311,
      tags: { boundary: "administrative", place: "city", name: "Shahrud test" },
      members
    }]
  };
}

function way(ref, coordinates, role = "outer") {
  return {
    type: "way",
    ref,
    role,
    geometry: coordinates.map(([lon, lat]) => ({ lon, lat }))
  };
}

async function runBuild(data) {
  const dir = await mkdtemp(join(tmpdir(), "shahrud-boundary-test-"));
  const input = join(dir, "input.json");
  const output = join(dir, "boundary.geojson");
  const qa = join(dir, "qa.json");
  await writeFile(input, JSON.stringify(data));
  const result = spawnSync(process.execPath, [script.pathname, input, output, qa], {
    encoding: "utf8"
  });
  const files = result.status === 0
    ? { geojson: JSON.parse(await readFile(output, "utf8")), qa: JSON.parse(await readFile(qa, "utf8")) }
    : null;
  await rm(dir, { recursive: true, force: true });
  return { result, files };
}




async function runBbox(feature, bufferKm = "1.5") {
  const dir = await mkdtemp(join(tmpdir(), "shahrud-bbox-test-"));
  const input = join(dir, "boundary.geojson");
  const output = join(dir, "bbox.json");
  await writeFile(input, JSON.stringify({ type: "FeatureCollection", features: [feature] }));
  const result = spawnSync(process.execPath, [
    new URL("../scripts/derive-osmium-bbox.mjs", import.meta.url).pathname,
    input, output, bufferKm
  ], { encoding: "utf8" });
  const bbox = result.status === 0 ? JSON.parse(await readFile(output, "utf8")) : null;
  await rm(dir, { recursive: true, force: true });
  return { result, bbox };
}

async function runPoly(feature) {
  const dir = await mkdtemp(join(tmpdir(), "shahrud-poly-test-"));
  const input = join(dir, "boundary.geojson");
  const output = join(dir, "boundary.poly");
  await writeFile(input, JSON.stringify({ type: "FeatureCollection", features: [feature] }));
  const result = spawnSync(process.execPath, [
    new URL("../scripts/geojson-to-osmium-poly.mjs", import.meta.url).pathname,
    input, output
  ], { encoding: "utf8" });
  const poly = result.status === 0 ? await readFile(output, "utf8") : null;
  await rm(dir, { recursive: true, force: true });
  return { result, poly };
}

async function runFallback(feature) {
  const dir = await mkdtemp(join(tmpdir(), "shahrud-boundary-fallback-test-"));
  const input = join(dir, "input.geojson");
  const output = join(dir, "boundary.geojson");
  const qa = join(dir, "qa.json");
  await writeFile(input, JSON.stringify({ type: "FeatureCollection", features: [feature] }));
  const result = spawnSync(process.execPath, [
    new URL("../scripts/validate-boundary-export.mjs", import.meta.url).pathname,
    input, output, qa
  ], { encoding: "utf8" });
  const files = result.status === 0
    ? { geojson: JSON.parse(await readFile(output, "utf8")), qa: JSON.parse(await readFile(qa, "utf8")) }
    : null;
  await rm(dir, { recursive: true, force: true });
  return { result, files };
}

function exportedRelation(coordinates) {
  return {
    type: "Feature",
    id: "relation/11506311",
    properties: { type: "relation", id: 11506311, name: "Shahrud", boundary: "administrative", place: "city" },
    geometry: { type: "Polygon", coordinates: [coordinates] }
  };
}

const square = [
  way(1, [[0, 0], [1, 0]]),
  way(2, [[1, 1], [1, 0]]), // intentionally reversed
  way(3, [[1, 1], [0, 1]]),
  way(4, [[0, 0], [0, 1]])
];

test("assembles reversed outer segments into a valid closed polygon", async () => {
  const { result, files } = await runBuild(relation(square));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(files.geojson.features[0].geometry.type, "Polygon");
  assert.equal(files.qa.allRingsClosed, true);
  assert.equal(files.qa.turfBooleanValid, true);
  assert.equal(files.qa.outerMemberCount, 4);
});

test("rejects disconnected/open outer geometry", async () => {
  const open = square.slice(0, 3);
  const { result } = await runBuild(relation(open));
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /degree other than 2|Open outer ring/);
});

test("rejects inner members rather than silently ignoring holes", async () => {
  const members = [...square, way(5, [[0.2, 0.2], [0.3, 0.2]], "inner")];
  const { result } = await runBuild(relation(members));
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Inner rings are present/);
});

test("rejects missing member geometry", async () => {
  const members = [...square.slice(0, 3), { type: "way", ref: 4, role: "outer" }];
  const { result } = await runBuild(relation(members));
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no complete geometry/);
});

test("flags a self-intersecting ring as invalid GeoJSON", async () => {
  const bowTie = [
    way(11, [[0, 0], [1, 1]]),
    way(12, [[1, 1], [0, 1]]),
    way(13, [[0, 1], [1, 0]]),
    way(14, [[1, 0], [0, 0]])
  ];
  const { result, files } = await runBuild(relation(bowTie));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(files.qa.allRingsClosed, true);
  assert.equal(files.qa.turfBooleanValid, true);
  assert.ok(files.qa.selfIntersectionCount > 0);
  assert.equal(files.qa.geometryTopologyValid, false);
});

test("validates a Geofabrik-exported relation polygon", async () => {
  const { result, files } = await runFallback(exportedRelation([
    [0, 0], [1, 0], [1, 1], [0, 1], [0, 0]
  ]));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(files.qa.geometryTopologyValid, true);
  assert.equal(files.qa.selfIntersectionCount, 0);
  assert.equal(files.geojson.features[0].properties.boundary_status, "candidate_not_legally_verified");
});

test("rejects a self-intersecting Geofabrik-exported relation polygon", async () => {
  const { result } = await runFallback(exportedRelation([
    [0, 0], [1, 1], [0, 1], [1, 0], [0, 0]
  ]));
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Turf rejected the exported boundary or found self-intersections/);
});

test("converts a valid city polygon to Osmium .poly format", async () => {
  const feature = exportedRelation([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]);
  const { result, poly } = await runPoly(feature);
  assert.equal(result.status, 0, result.stderr);
  assert.match(poly, /^shahrud-city-boundary\n1\n/);
  assert.match(poly, /\nEND\nEND\n$/);
});

test("rejects holes rather than dropping them during Osmium conversion", async () => {
  const feature = exportedRelation([[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]);
  feature.geometry.coordinates.push([[0.5, 0.5], [1, 0.5], [1, 1], [0.5, 1], [0.5, 0.5]]);
  const { result } = await runPoly(feature);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Boundary holes are not supported/);
});

test("derives a buffered Osmium bbox without changing the source boundary", async () => {
  const feature = exportedRelation([[54.9, 36.3], [55.0, 36.3], [55.0, 36.4], [54.9, 36.4], [54.9, 36.3]]);
  const { result, bbox } = await runBbox(feature, "1.5");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(bbox.bufferKm, 1.5);
  assert.ok(bbox.bufferedBounds.west < bbox.boundaryBounds.west);
  assert.ok(bbox.bufferedBounds.south < bbox.boundaryBounds.south);
  assert.ok(bbox.bufferedBounds.east > bbox.boundaryBounds.east);
  assert.ok(bbox.bufferedBounds.north > bbox.boundaryBounds.north);
  assert.match(bbox.osmiumBbox, /^\\d+\\.\\d+,-?\\d+\\.\\d+,\\d+\\.\\d+,-?\\d+\\.\\d+$/);
});

test("rejects an excessive extraction buffer", async () => {
  const feature = exportedRelation([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]);
  const { result } = await runBbox(feature, "21");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Buffer must be between 0 and 20 kilometres/);
});

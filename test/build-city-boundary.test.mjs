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

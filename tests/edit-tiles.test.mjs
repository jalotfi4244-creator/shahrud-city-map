import test from "node:test";
import assert from "node:assert/strict";
import {
  EDIT_GRID_ORIGIN,
  deriveBuildingTileMembership,
  editGridProject,
  editTileId
} from "../src/lib/edit-tiles.js";

function coordinateAt(x, y) {
  const lonScale = 111320 * Math.cos(EDIT_GRID_ORIGIN.latitude * Math.PI / 180);
  return [
    EDIT_GRID_ORIGIN.longitude + x / lonScale,
    EDIT_GRID_ORIGIN.latitude + y / 111320
  ];
}

function polygon(points, holes = []) {
  const close = ring => {
    const coords = ring.map(([x, y]) => coordinateAt(x, y));
    coords.push(coords[0]);
    return coords;
  };
  return { type: "Polygon", coordinates: [close(points), ...holes.map(close)] };
}

test("a building spanning two 20 m cells remains one logical footprint with two memberships", () => {
  const geometry = polygon([[19, 5], [21, 5], [21, 15], [19, 15]]);
  const rows = deriveBuildingTileMembership(geometry);
  assert.deepEqual(rows.map(row => row.tile_id), ["T20-E0-N0", "T20-E1-N0"]);
  assert.ok(Math.abs(rows[0].intersection_area_m2 - 10) < 1e-5);
  assert.ok(Math.abs(rows[1].intersection_area_m2 - 10) < 1e-5);
  assert.ok(Math.abs(rows.reduce((sum, row) => sum + row.intersection_area_m2, 0) - 20) < 1e-5);
});

test("edge-only contact does not create an adjacent tile membership", () => {
  const geometry = polygon([[10, 5], [20, 5], [20, 15], [10, 15]]);
  const rows = deriveBuildingTileMembership(geometry);
  assert.deepEqual(rows.map(row => row.tile_id), ["T20-E0-N0"]);
});

test("polygon holes are subtracted from positive intersection area", () => {
  const geometry = polygon(
    [[0, 0], [20, 0], [20, 20], [0, 20]],
    [[[5, 5], [15, 5], [15, 15], [5, 15]]]
  );
  const rows = deriveBuildingTileMembership(geometry);
  assert.equal(rows.length, 1);
  assert.ok(Math.abs(rows[0].intersection_area_m2 - 300) < 1e-5);
});

test("MultiPolygon components are accumulated without duplicating tile rows", () => {
  const first = polygon([[1, 1], [4, 1], [4, 4], [1, 4]]).coordinates;
  const second = polygon([[10, 10], [14, 10], [14, 14], [10, 14]]).coordinates;
  const rows = deriveBuildingTileMembership({
    type: "MultiPolygon",
    coordinates: [first, second]
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].tile_id, "T20-E0-N0");
  assert.ok(Math.abs(rows[0].intersection_area_m2 - 25) < 1e-5);
});

test("invalid geometry and excessive footprints fail closed", () => {
  assert.throws(() => deriveBuildingTileMembership({ type: "Point", coordinates: [55, 36.4] }), /Polygon/);
  const huge = polygon([[0, 0], [1000, 0], [1000, 1000], [0, 1000]]);
  assert.throws(() => deriveBuildingTileMembership(huge, { maxTiles: 10 }), /too many/);
});

test("grid projection and stable tile IDs use the map's current local origin", () => {
  assert.deepEqual(editGridProject(55, 36.4), { x: 0, y: 0 });
  assert.equal(editTileId(-2, 7), "T20-E-2-N7");
});

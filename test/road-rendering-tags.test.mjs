import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
const occurrences = (value) => source.split(value).length - 1;

test("road width renderer prefers explicit carriageway width", () => {
  assert.equal(occurrences('["get", "width:carriageway"]'), 2);
});

test("road width renderer can estimate from directional lane counts", () => {
  // Each source (city and pilot) reads each directional tag twice:
  // once to test whether a directional total exists and once to calculate it.
  assert.equal(occurrences('["get", "lanes:forward"]'), 4);
  assert.equal(occurrences('["get", "lanes:backward"]'), 4);
});

test("directional sidewalk tags are considered independently for both map sources", () => {
  assert.equal(occurrences('["get", "sidewalk:" + side]'), 2);
  assert.equal(occurrences("sidewalkOnSide(side)"), 4);
  assert.ok(source.includes('"yes", "separate", "raised", "flush", "lane"'));
});

test("both-sidewalk tag is rendered for both city and pilot layers", () => {
  assert.equal(occurrences('["get", "sidewalk:both"]'), 2);
  for (const value of ["yes", "raised", "flush", "lane", "both"]) {
    assert.ok(source.includes(`"${value}"`), `missing supported sidewalk:both value: ${value}`);
  }
});

test("schematic lane markings render on both city and pilot motor-road layers", () => {
  assert.equal(occurrences("synthetic-centerline"), 2);
  assert.equal(occurrences("synthetic-lane-divider-"), 2);
  assert.equal(occurrences('"line-dasharray": [3.2, 3.2]'), 4);
  assert.ok(source.includes("Synthetic lane markings are a deliberate cartographic aid"));
  assert.ok(source.includes('"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street"'));
});

test("schematic lane markings render on both city and pilot motor-road layers", () => {
  assert.equal(occurrences("synthetic-centerline"), 2);
  assert.equal(occurrences("synthetic-lane-divider-"), 2);
  assert.equal(occurrences('"line-dasharray": [3.2, 3.2]'), 4);
  assert.ok(source.includes("Synthetic lane markings are a deliberate cartographic aid"));
});

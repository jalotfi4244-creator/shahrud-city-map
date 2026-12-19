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
  assert.equal(occurrences('"line-dasharray": [3.2, 3.2]'), 6);
  assert.ok(source.includes("Synthetic lane markings are a deliberate cartographic aid"));
  assert.ok(source.includes('"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street"'));
});




test("estimated sidewalks, curb edges and boulevard medians are present in both map renderers", () => {
  for (const id of [
    'id: "city-estimated-sidewalk-" + side',
    'id: "city-estimated-curb-" + side',
    'id: "city-estimated-boulevard-median"',
    'id: "pilot-estimated-sidewalk-" + side',
    'id: "pilot-estimated-curb-" + side',
    'id: "pilot-estimated-boulevard-median"'
  ]) assert.ok(source.includes(id), `missing estimated street layer declaration: ${id}`);
  assert.ok(source.includes("not aerially surveyed measurements"));
  assert.ok(source.includes("visual planning estimate"));
});

test("city map notice discloses schematic estimated street furniture", () => {
  assert.ok(source.includes("به‌صورت شماتیک و تخمینی نمایش داده می‌شوند"));
});


test("mapped roundabout pavement is rendered in citywide and pilot views", () => {
  for (const id of ["city-roundabout-pavement", "pilot-roundabout-pavement"]) {
    assert.ok(source.includes(id), `missing mapped roundabout pavement layer: ${id}`);
  }
  assert.ok(source.includes('"fill-color": "#626763"'));
  assert.ok(source.includes("not a surveyed landscaped central island"));
});


test("mapped bridge decks are repainted above crossing roads in both map renderers", () => {
  for (const prefix of ["city", "pilot"]) {
    const deck = source.indexOf(`${prefix}-bridge-deck-asphalt`);
    const center = source.indexOf(`${prefix}-bridge-deck-centerline`);
    const edge = source.indexOf(`${prefix}-bridge-deck-edges`);
    assert.ok(deck >= 0, `missing ${prefix} bridge deck asphalt layer`);
    assert.ok(center > deck, `missing or misordered ${prefix} bridge deck centerline`);
    assert.ok(edge > center, `missing or misordered ${prefix} bridge deck edge layer`);
  }
});

test("estimated sidewalks respect explicit no tags independently on each side", () => {
  const start = source.indexOf("const estimatedSidewalkRoad = (side)");
  const end = source.indexOf("const estimatedSidewalkM", start);
  assert.ok(start >= 0 && end > start, "side-aware estimated sidewalk filter must exist");
  const filter = source.slice(start, end);
  assert.match(filter, /\["!", \["has", "sidewalk:" \+ side\]\]/);
  assert.match(filter, /\["!", \["has", "sidewalk:both"\]\]/);
  assert.match(filter, /\["get", "sidewalk"\], \["literal", \["both", "yes", "no", "separate"\]\]/);
  assert.match(filter, /\["!=", \["get", "sidewalk"\], side\]/);
  assert.equal(occurrences("filter: estimatedSidewalkRoad(side)"), 2);
});

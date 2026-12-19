import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");

test("road widths prefer explicit width, then lane count, then documented class estimates", () => {
  assert.match(app, /\["to-number", \["get", "width"\]\]/);
  assert.match(app, /\["get", "lanes"\]/);
  assert.match(app, /const asphaltWidthM/);
  assert.match(app, /const metresToPixels/);
});

test("sidewalk rendering follows mapped sidewalk tags and directional sides", () => {
  assert.match(app, /id: "city-sidewalks"/);
  assert.match(app, /id: "city-sidewalk-" \+ side/);
  assert.match(app, /\["get", "sidewalk"\], side/);
  assert.match(app, /id: "city-curb-" \+ side/);
});

test("synthetic centerlines exclude roads explicitly tagged as one-way", () => {
  const pilot = app.slice(app.indexOf("function addPilotStreetLayers"), app.indexOf("function addCityLayers"));
  const city = app.slice(app.indexOf("function addCityLayers"), app.indexOf("function addAerialReference"));
  for (const section of [pilot, city]) {
    assert.match(section, /\["get", "oneway"\]/);
    assert.match(section, /\["yes", "1", "true", "-1"\]/);
    assert.match(section, /id: "(?:pilot|city)-synthetic-centerline"/);
  }
  assert.doesNotMatch(city, /city-estimated-boulevard-median/);
  assert.doesNotMatch(city, /const estimatedMedianRoad/);
});

test("synthetic lane markings are restricted to major roads, not tertiary streets or alleys", () => {
  const pilot = app.slice(app.indexOf("function addPilotStreetLayers"), app.indexOf("function addCityLayers"));
  const city = app.slice(app.indexOf("function addCityLayers"), app.indexOf("function addAerialTracedSurfaces"));
  for (const section of [pilot, city]) {
    const start = section.indexOf("const markedRoad");
    const end = section.indexOf("];", start) + 2;
    const filter = section.slice(start, end);
    assert.match(filter, /"motorway", "trunk", "primary", "secondary"/);
    assert.doesNotMatch(filter, /"tertiary"|residential|service/);
  }
  assert.ok(city.includes('const mappedOneWayMultiLane = ["all", line,'));
  assert.ok(city.includes('["motorway", "trunk", "primary", "secondary"]'));
  assert.doesNotMatch(city.slice(city.indexOf("const mappedOneWayMultiLane"), city.indexOf("mapInstance.addLayer({", city.indexOf("const mappedOneWayMultiLane"))), /"tertiary"/);
});

test("tree symbols are limited to individually mapped tree points in pilot and city views", () => {
  assert.match(app, /id: "pilot-tree-canopies"/);
  const city = app.slice(app.indexOf("function addCityLayers"), app.indexOf("function addAerialReference"));
  assert.match(city, /id: "city-mapped-tree-canopies"/);
  assert.match(city, /"source-layer": "green_open"/);
  assert.match(city, /\["get", "natural"\], "tree"/);
});

test("the live pilot uses the same road-width and streetscape rendering", () => {
  assert.match(app, /function addPilotStreetLayers/);
  assert.match(app, /addPilotStreetLayers\(map\)/);
  assert.match(app, /id: "pilot-road-asphalt"/);
  assert.match(app, /id: "pilot-sidewalks"/);
});

test("ground-width scale is calibrated to Shahrud latitude", () => {
  assert.match(app, /12, 0\.06505, 14, 0\.2602, 16, 1\.0408, 18, 4\.163, 19, 8\.326/);
});

test("broad city sidewalk and curb bands require both-side sidewalk metadata", () => {
  assert.match(app, /const hasBothSidewalks = \["any",/);
  assert.match(app, /\["get", "sidewalk:both"\]/);
  assert.equal((app.match(/filter: \["all", line, hasBothSidewalks\]/g) || []).length, 2);
  assert.match(app, /\["==", \["get", "sidewalk"\], side\]/);
  assert.doesNotMatch(app, /hasMappedSidewalk/);
});

test("directional sidewalks and curbs are rendered after asphalt", () => {
  const pilotAsphalt = app.indexOf('id: "pilot-road-asphalt"');
  const pilotSidewalk = app.indexOf('id: "pilot-sidewalk-" + side');
  const cityAsphalt = app.indexOf('layer("city-roads", "roads"');
  const citySidewalk = app.indexOf('id: "city-sidewalk-" + side');
  assert.ok(pilotSidewalk > pilotAsphalt);
  assert.ok(citySidewalk > cityAsphalt);
});

test("mapped surface materials control the road surface appearance", () => {
  assert.match(app, /"asphalt", "#505654"/);
  assert.match(app, /"paving_stones", "#858981"/);
  assert.match(app, /"gravel", "#b0a58e"/);
});

test("pilot and city map include mapped pedestrian crossing markings", () => {
  assert.match(app, /id: "pilot-pedestrian-crossings"/);
  assert.match(app, /id: "city-pedestrian-crossings"/);
});

test("pilot surface material tags affect the asphalt and paving appearance", () => {
  assert.match(app, /"asphalt", "#505654"/);
  assert.match(app, /"paving_stones", "#858981"/);
});

test("crossing markings are limited to explicitly mapped crossing paths", () => {
  assert.match(app, /\["==", \["get", "footway"\], "crossing"\]/);
  assert.doesNotMatch(app, /\["has", "crossing"\]/);
});

test("citywide streets render as visible asphalt-width road strokes", () => {
  assert.match(app, /id: "city-road-surfaces"/);
  assert.match(app, /"source-layer": "road_surfaces"/);
  assert.match(app, /layer\("city-roads-casing", "roads", "line"/);
  assert.match(app, /layer\("city-roads", "roads", "line"/);
  assert.match(app, /"line-color": "#555b58", "line-width": roadPx, "line-opacity": 1/);

  const city = app.slice(app.indexOf("function addCityLayers"), app.indexOf("function addAerialReference"));
  assert.doesNotMatch(city, /"line-opacity": 0(?:[,}\\s]|$)/);
});

test("broad pilot sidewalks and curb bands are painted above asphalt", () => {
  const asphalt = app.indexOf('id: "pilot-road-asphalt"');
  const sidewalks = app.indexOf('id: "pilot-sidewalks"');
  const curbs = app.indexOf('id: "pilot-curb-edges"');
  assert.ok(sidewalks > asphalt);
  assert.ok(curbs > asphalt);
});

test("broad city sidewalks and curb bands are painted above city roads", () => {
  const roads = app.indexOf('layer("city-roads", "roads"');
  const sidewalks = app.indexOf('id: "city-sidewalks"');
  const curbs = app.indexOf('id: "city-curb-edges"');
  assert.ok(sidewalks > roads);
  assert.ok(curbs > roads);
});

test("mapped bridges and tunnels receive distinct street treatments", () => {
  assert.match(app, /id: "pilot-bridge-deck-edges"/);
  assert.match(app, /id: "city-bridge-deck-edges"/);
  assert.match(app, /id: "pilot-tunnel-edge-casing"/);
  assert.match(app, /id: "pilot-tunnel-centerline"/);
  assert.match(app, /id: "city-tunnel-edge-casing"/);
  assert.match(app, /id: "city-tunnel-centerline"/);
  assert.match(app, /\["has", "bridge"\]/);
  assert.match(app, /\["has", "tunnel"\]/);
  for (const id of ["pilot-bridge-deck-edges", "pilot-tunnel-edge-casing", "city-bridge-deck-edges", "city-tunnel-edge-casing"]) {
    const start = app.indexOf('id: "' + id + '"');
    const nextLayer = app.indexOf("mapInstance.addLayer({", start + 1);
    const layer = app.slice(start, nextLayer === -1 ? app.length : nextLayer);
    assert.ok(layer.includes('"line-gap-width": roadPx'), id + " must preserve the road surface");
  }
});

test("two-sided sidewalk bands leave the carriageway visible and place curbs at the outside edge", () => {
  const sidewalkPaints = [...app.matchAll(/id: "(?:pilot|city)-sidewalks"[\s\S]*?paint: \{([\s\S]*?)\}/g)];
  const curbPaints = [...app.matchAll(/id: "(?:pilot|city)-curb-edges"[\s\S]*?paint: \{([\s\S]*?)\}/g)];
  assert.equal(sidewalkPaints.length, 2, "pilot and city sidewalk layers must both exist");
  assert.equal(curbPaints.length, 2, "pilot and city curb layers must both exist");
  for (const [, paint] of sidewalkPaints) {
    assert.match(paint, /"line-gap-width": roadPx/, "sidewalk bands must leave the asphalt center visible");
  }
  for (const [, paint] of curbPaints) {
    assert.match(paint, /"line-gap-width": \["\+", roadPx, bothSidewalkWidthPx\]/, "curb strokes must sit at the outside edge of the sidewalk band");
  }
});
test("citywide road widths use realistic lane-based estimates and visible initial markings", () => {
  const city = app.slice(app.indexOf("function addCityLayers"), app.indexOf("function addAerialTracedSurfaces"));
  assert.match(city, /\["\+", \["\*", \["to-number", \["get", "lanes"\]\], 3\.3\], 1\.4\]/);
  assert.match(city, /"residential", 6\.5/);
  assert.match(city, /id: "city-synthetic-centerline"[\s\S]*?minzoom: 13/);
  assert.match(city, /id: "city-synthetic-lane-divider-" \+ side[\s\S]*?minzoom: 14/);
  assert.match(app, /zoom: isCityMap \? 14 : 15\.8/);
});
test("mapped pedestrian crossings are visible from city zoom 15", () => {
  const city = app.slice(app.indexOf("function addCityLayers"), app.indexOf("function addAerialTracedSurfaces"));
  assert.ok(city.includes('id: "city-pedestrian-crossings", type: "line", source, "source-layer": "roads", minzoom: 15'));
  assert.ok(city.includes('"line-width": ["interpolate", ["linear"], ["zoom"], 15, 1.15, 19, 3.2]'));
});

test("city roundabouts and circular junctions use mapped geometry only", () => {
  const city = app.slice(app.indexOf("function addCityLayers"), app.indexOf("function addAerialTracedSurfaces"));
  assert.match(city, /const mappedRoundabout = \["in", \["get", "junction"\], \["literal", \["roundabout", "circular"\]\]\]/);
  assert.match(city, /id: "city-roundabout-way-edge"/);
  assert.match(city, /filter: \["all", line, mappedRoundabout\]/);
  assert.match(city, /line-gap-width": roadPx/);
  assert.doesNotMatch(city, /guessed island geometry/);
});

test("mapped zebra crossings have a contrasting paved bed and white markings", () => {
  const city = app.slice(app.indexOf("function addCityLayers"), app.indexOf("function addAerialTracedSurfaces"));
  assert.ok(city.includes('id: "city-pedestrian-crossings-bed"'));
  assert.ok(city.includes('id: "city-pedestrian-crossings", type: "line"'));
  assert.ok(city.includes('"line-color": "#f8f5e9"'));
  assert.ok(city.includes('"line-dasharray": [1.2, 1.2]'));
});


test("mapped crossing pavement bed is continuous beneath zebra stripes", () => {
  const city = app.slice(app.indexOf("function addCityLayers"), app.indexOf("function addAerialTracedSurfaces"));
  const bedStart = city.indexOf('id: "city-pedestrian-crossings-bed"');
  const whiteStart = city.indexOf('id: "city-pedestrian-crossings",');
  assert.ok(bedStart >= 0 && whiteStart > bedStart);
  const bed = city.slice(bedStart, whiteStart);
  assert.ok(bed.includes('"line-color": "#454b48"'));
  assert.ok(bed.includes('15, 3.8, 19, 8'));
  assert.ok(!bed.includes('"line-dasharray"'));
});

test("mapped directional sidewalk widths use OSM width tags with safe bounds", () => {
  const pilot = app.slice(app.indexOf("function addPilotStreetLayers"), app.indexOf("function addCityLayers"));
  const city = app.slice(app.indexOf("function addCityLayers"), app.indexOf("function addAerialTracedSurfaces"));
  for (const section of [pilot, city]) {
    assert.match(section, /const mappedSidewalkPx = \(side\) =>/);
    assert.match(section, /sidewalk:" \+ side \+ ":width/);
    assert.match(section, /"width:sidewalk:" \+ side/);
    assert.match(section, /"line-width": mappedSidewalkPx\(side\)/);
    assert.match(section, /mappedSidewalkPx\(side\), \["\*", 0\.175, metresToPixels\]/);
    assert.match(section, /\["min", 8, \["max", 0\.8/);
  }
});

test("sidewalks and curbs use rounded joins and caps for cleaner intersection connections", () => {
  const ids = [
    "pilot-estimated-sidewalk-", "pilot-estimated-curb-", "pilot-sidewalks", "pilot-curb-edges",
    "pilot-sidewalk-", "pilot-curb-", "city-estimated-sidewalk-", "city-estimated-curb-",
    "city-sidewalks", "city-curb-edges", "city-sidewalk-", "city-curb-"
  ];
  for (const id of ids) {
    const start = app.indexOf('id: "' + id);
    assert.ok(start >= 0, id + " layer must exist");
    const next = app.indexOf("mapInstance.addLayer({", start + 1);
    const block = app.slice(start, next < 0 ? app.length : next);
    assert.match(block, /"line-cap": "round"/, id + " must have rounded caps");
    assert.match(block, /"line-join": "round"/, id + " must have rounded joins");
  }
});


test("estimated curb edges sit just outside the sidewalk including curb half-width", () => {
  for (const [sectionStart, sectionEnd, prefix] of [
    ["function addPilotStreetLayers", "function addCityLayers", "pilot"],
    ["function addCityLayers", "function addAerialTracedSurfaces", "city"]
  ]) {
    const section = app.slice(app.indexOf(sectionStart), app.indexOf(sectionEnd));
    for (const side of ["left", "right"]) {
      const start = section.indexOf('id: "' + prefix + '-estimated-curb-" + side');
      const next = section.indexOf("mapInstance.addLayer({", start + 1);
      const block = section.slice(start, next < 0 ? section.length : next);
      assert.ok(start >= 0, prefix + " estimated " + side + " curb layer must exist");
      assert.ok(block.includes('"line-offset": ["*", sign, ["+", ["/", roadPx, 2], estimatedSidewalkPx, ["*", 0.175, metresToPixels]]]'));
    }
  }
});


test("paired sidewalks and outer curbs honor mapped sidewalk widths in pilot and city views", () => {
  for (const [start, end, sidewalkId, curbId] of [
    ["function addPilotStreetLayers", "function addCityLayers", "pilot-sidewalks", "pilot-curb-edges"],
    ["function addCityLayers", "function addAerialTracedSurfaces", "city-sidewalks", "city-curb-edges"]
  ]) {
    const section = app.slice(app.indexOf(start), app.indexOf(end));
    assert.match(section, /const bothSidewalkWidthPx = \["\*", 2, \["min", 8, \["max", 0\.8, \["coalesce",/);
    assert.match(section, /\["get", "sidewalk:both:width"\]/);
    assert.match(section, /\["get", "sidewalk:width"\]/);
    const sidewalk = section.slice(section.indexOf('id: "' + sidewalkId + '"'), section.indexOf('id: "' + curbId + '"'));
    assert.match(sidewalk, /"line-width": \["\+", roadPx, bothSidewalkWidthPx\]/);
    const curb = section.slice(section.indexOf('id: "' + curbId + '"'));
    assert.match(curb, /"line-width": \["\+", roadPx, bothSidewalkWidthPx, curbWidthPx\]/);
    assert.match(curb, /"line-gap-width": \["\+", roadPx, bothSidewalkWidthPx\]/);
  }
});

test("one-way multi-lane arterials receive separators without a false centerline", () => {
  const city = app.slice(app.indexOf("function addCityLayers"), app.indexOf("function addAerialTracedSurfaces"));
  assert.match(city, /const mappedOneWayMultiLane = \["all", line,[\s\S]*?\["get", "oneway"\]/);
  assert.match(city, /id: "city-oneway-lane-separators"[\s\S]*?filter: mappedOneWayMultiLane/);
  assert.match(city, /\["get", "lanes"\], 0\], 2\]/);
  assert.match(city, /"line-offset": 0/);
});

test("mapped below-grade roads without tunnel tags receive underpass treatment", () => {
  const city = app.slice(app.indexOf("function addCityLayers"), app.indexOf("function addAerialTracedSurfaces"));
  assert.match(city, /const mappedUnderpass = \["all", line,[\s\S]*?\["<", \["to-number", \["get", "layer"\], 0\], 0\]/);
  assert.match(city, /id: "city-underpass-shadow"[\s\S]*?filter: mappedUnderpass/);
  assert.match(city, /id: "city-underpass-edge-casing"[\s\S]*?filter: mappedUnderpass/);
  assert.match(city, /"line-gap-width": roadPx/);
  assert.match(city, /\["!", \["has", "bridge"\]\]/);
});

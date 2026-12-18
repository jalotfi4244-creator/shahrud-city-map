import { readFile, writeFile } from "node:fs/promises";

const input = process.argv[2] ?? "output/shahrud-roads.geojson";
const output = process.argv[3] ?? "output/shahrud-road-attributes-qa.json";
const collection = JSON.parse(await readFile(input, "utf8"));
if (collection.type !== "FeatureCollection" || !Array.isArray(collection.features)) {
  throw new Error("Road input must be a GeoJSON FeatureCollection");
}

const features = collection.features;
const countBy = (items) => Object.fromEntries(
  [...items.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0])))
);
const histogram = (items, key) => {
  const counts = new Map();
  for (const feature of items) {
    const value = feature.properties?.[key];
    if (value === undefined || value === null || value === "") continue;
    const label = String(value);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return countBy(counts);
};
const geometryCounts = histogram(features.map((f) => ({
  properties: { type: f.geometry?.type ?? "missing" }
})), "type");
const lineFeatures = features.filter((f) =>
  ["LineString", "MultiLineString"].includes(f.geometry?.type)
);
const has = (key) => lineFeatures.filter((f) => {
  const value = f.properties?.[key];
  return value !== undefined && value !== null && value !== "";
}).length;
const pct = (n, d) => d ? Number((100 * n / d).toFixed(2)) : 0;

// Attribute coverage is reported independently: related tags are not interchangeable.
// In particular, turn:lanes describes lane use, not painted lane-line geometry.
const attributeKeys = [
  "width", "width:carriageway", "lanes", "lanes:forward", "lanes:backward",
  "surface", "sidewalk", "sidewalk:left", "sidewalk:right", "sidewalk:both",
  "lane_markings", "centreline", "turn:lanes", "change:lanes",
  "parking:lane:left", "parking:lane:right", "crossing", "footway",
  "cycleway", "bridge", "tunnel", "layer", "junction", "traffic_calming",
  "lit", "maxspeed", "oneway"
];
const coverage = {};
for (const key of attributeKeys) {
  const count = has(key);
  coverage[key] = {
    taggedLineFeatures: count,
    untaggedLineFeatures: lineFeatures.length - count,
    coveragePercent: pct(count, lineFeatures.length),
    values: histogram(lineFeatures, key)
  };
}
const result = {
  schemaVersion: 2,
  source: "OpenStreetMap extract; tags describe mapped completeness, not surveyed ground truth",
  totals: {
    allHighwayFeatures: features.length,
    lineFeatures: lineFeatures.length,
    polygonFeatures: features.filter((f) => ["Polygon", "MultiPolygon"].includes(f.geometry?.type)).length,
    pointFeatures: features.filter((f) => f.geometry?.type === "Point").length,
    geometryTypes: geometryCounts
  },
  lineTagCoverage: coverage,
  interpretation: {
    width: "Explicit width tags are the only mapped width measurements; lane-count and highway-class fallbacks are estimates.",
    laneMarkings: "lane_markings and centreline are reported separately. turn:lanes and change:lanes describe lane semantics and do not prove painted markings.",
    sidewalks: "sidewalk and directional sidewalk tags are reported separately; missing tags do not prove a sidewalk is absent.",
    parking: "Parking-lane tags are not treated as sidewalk or carriageway width."
  },
  roundabouts: {
    taggedFeatures: features.filter((f) => f.properties?.junction === "roundabout").length,
    polygonFeatures: features.filter((f) => f.properties?.junction === "roundabout" && ["Polygon", "MultiPolygon"].includes(f.geometry?.type)).length,
    lineFeatures: features.filter((f) => f.properties?.junction === "roundabout" && ["LineString", "MultiLineString"].includes(f.geometry?.type)).length
  },
  bridgeFeatures: features.filter((f) => f.properties?.bridge && f.properties.bridge !== "no").length,
  tunnelFeatures: features.filter((f) => f.properties?.tunnel && f.properties.tunnel !== "no").length,
  warnings: [
    "Missing width tags must not be interpreted as measured road width.",
    "Missing sidewalk tags do not prove that a sidewalk is absent.",
    "turn:lanes and change:lanes are not lane-marking geometry.",
    "Bridge and tunnel counts reflect explicit OSM tags only.",
    "This report measures tag coverage, not positional accuracy or legal road boundaries."
  ]
};
await writeFile(output, JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify({
  output,
  totals: result.totals,
  coverage: Object.fromEntries(Object.entries(coverage).map(([k, v]) => [k, v.coveragePercent]))
}, null, 2));

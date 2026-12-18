#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";

const [inputPath, outputPath, reportPath] = process.argv.slice(2);
if (!inputPath || !outputPath || !reportPath) {
  throw new Error("Usage: node extract-pilot-from-city.mjs city.geojson pilot.geojson report.json");
}
const bounds = { west: 54.955, south: 36.415, east: 54.975, north: 36.430 };
const source = JSON.parse(await readFile(inputPath, "utf8"));
if (source.type !== "FeatureCollection" || !Array.isArray(source.features)) {
  throw new Error("Full-city input must be a GeoJSON FeatureCollection");
}
const stats = { input: source.features.length, outsideEnvelopeExcluded: 0, shopsExcluded: 0, shopTagsStripped: 0, output: 0 };
const features = [];
function visitCoordinates(value, callback) {
  if (!Array.isArray(value)) return;
  if (value.length >= 2 && typeof value[0] === "number" && typeof value[1] === "number") {
    callback(value[0], value[1]);
    return;
  }
  for (const child of value) visitCoordinates(child, callback);
}
function featureBounds(geometry) {
  if (!geometry || !geometry.coordinates) return null;
  const b = { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity };
  visitCoordinates(geometry.coordinates, (lon, lat) => {
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
    b.west = Math.min(b.west, lon);
    b.south = Math.min(b.south, lat);
    b.east = Math.max(b.east, lon);
    b.north = Math.max(b.north, lat);
  });
  return Number.isFinite(b.west) ? b : null;
}
function intersects(a, b) {
  return a.east >= b.west && a.west <= b.east && a.north >= b.south && a.south <= b.north;
}
for (const original of source.features) {
  const b = featureBounds(original?.geometry);
  if (!b || !intersects(b, bounds)) { stats.outsideEnvelopeExcluded++; continue; }
  const feature = { ...original, properties: { ...(original.properties ?? {}) } };
  if (feature.properties.shop != null) {
    const p = feature.properties;
    const hasBaseMapTag = p.building != null || p.highway != null || p.amenity != null ||
      p.waterway != null || p.leisure != null || p.landuse != null || p.natural != null ||
      p.public_transport != null || p.railway != null || p.man_made != null;
    if (!hasBaseMapTag) { stats.shopsExcluded++; continue; }
    delete p.shop;
    stats.shopTagsStripped++;
  }
  features.push(feature);
}
stats.output = features.length;
if (stats.output === 0) throw new Error("No features intersect the pilot envelope");
await writeFile(outputPath, JSON.stringify({ type: "FeatureCollection", features }) + "\n");
await writeFile(reportPath, JSON.stringify({ bounds, policy: "retain complete intersecting geometries without clipping; remove shop POIs and shop tags", ...stats }, null, 2) + "\n");
console.log(JSON.stringify({ bounds, ...stats }, null, 2));
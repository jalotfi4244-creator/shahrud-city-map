#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";

const [inputPath, outputPath, reportPath] = process.argv.slice(2);
if (!inputPath || !outputPath || !reportPath) {
  throw new Error("Usage: node prepare-pilot-tiles.mjs input.geojson output.ndjson report.json");
}
const collection = JSON.parse(await readFile(inputPath, "utf8"));
if (collection.type !== "FeatureCollection" || !Array.isArray(collection.features)) {
  throw new Error("Input must be a GeoJSON FeatureCollection");
}
const stats = { input: collection.features.length, shopsExcluded: 0, invalidGeometryExcluded: 0, output: 0 };
const output = [];
function position(value) {
  return Array.isArray(value) && value.length >= 2 && Number.isFinite(value[0]) && Number.isFinite(value[1]) &&
    value[0] >= -180 && value[0] <= 180 && value[1] >= -90 && value[1] <= 90;
}
function line(value) {
  return Array.isArray(value) && value.length >= 2 && value.every(position);
}
function ring(value) {
  return Array.isArray(value) && value.length >= 4 && value.every(position) &&
    value[0][0] === value[value.length - 1][0] && value[0][1] === value[value.length - 1][1];
}
function validGeometry(geometry) {
  if (!geometry || typeof geometry !== "object") return false;
  const c = geometry.coordinates;
  switch (geometry.type) {
    case "Point": return position(c);
    case "MultiPoint": return Array.isArray(c) && c.length > 0 && c.every(position);
    case "LineString": return line(c);
    case "MultiLineString": return Array.isArray(c) && c.length > 0 && c.every(line);
    case "Polygon": return Array.isArray(c) && c.length > 0 && c.every(ring);
    case "MultiPolygon": return Array.isArray(c) && c.length > 0 && c.every(p => Array.isArray(p) && p.length > 0 && p.every(ring));
    default: return false;
  }
}
for (const feature of collection.features) {
  if (feature?.properties?.shop != null) { stats.shopsExcluded++; continue; }
  if (!validGeometry(feature?.geometry)) { stats.invalidGeometryExcluded++; continue; }
  const normalized = { ...feature };
  delete normalized.id;
  output.push(JSON.stringify(normalized));
}
stats.output = output.length;
if (stats.output === 0) throw new Error("No valid non-shop features remain for the pilot map");
await writeFile(outputPath, output.join("\n") + "\n");
await writeFile(reportPath, JSON.stringify(stats, null, 2) + "\n");
console.log(JSON.stringify(stats, null, 2));
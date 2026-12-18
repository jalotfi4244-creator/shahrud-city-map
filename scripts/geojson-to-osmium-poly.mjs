#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import booleanValid from "@turf/boolean-valid";
import kinks from "@turf/kinks";

const input = process.argv[2] ?? "output/shahrud-city-boundary-candidate.geojson";
const output = process.argv[3] ?? "output/shahrud-city-boundary.poly";
const collection = JSON.parse(await readFile(input, "utf8"));
if (collection.type !== "FeatureCollection" || !Array.isArray(collection.features) || collection.features.length !== 1) {
  throw new Error("Expected a FeatureCollection containing exactly one boundary feature");
}
const feature = collection.features[0];
if (!["Polygon", "MultiPolygon"].includes(feature.geometry?.type)) {
  throw new Error("Boundary geometry must be Polygon or MultiPolygon");
}
if (!booleanValid(feature)) throw new Error("Boundary GeoJSON is not valid");
const selfIntersections = kinks(feature).features.length;
if (selfIntersections > 0) throw new Error(`Boundary contains ${selfIntersections} self-intersections`);

const polygons = feature.geometry.type === "Polygon"
  ? [feature.geometry.coordinates]
  : feature.geometry.coordinates;
const lines = ["shahrud-city-boundary"];
let ringIndex = 0;
for (const polygon of polygons) {
  if (!Array.isArray(polygon) || polygon.length !== 1) {
    throw new Error("Boundary holes are not supported by this extraction pipeline; review inner rings explicitly");
  }
  const ring = polygon[0];
  if (!Array.isArray(ring) || ring.length < 4) throw new Error("Outer ring has fewer than four coordinates");
  const first = ring[0];
  const last = ring.at(-1);
  if (!Array.isArray(first) || !Array.isArray(last) || first[0] !== last[0] || first[1] !== last[1]) {
    throw new Error("Outer ring is not explicitly closed");
  }
  ringIndex++;
  lines.push(String(ringIndex));
  for (const point of ring) {
    const [lon, lat] = point;
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < -180 || lon > 180 || lat < -90 || lat > 90) {
      throw new Error("Boundary contains an invalid WGS84 coordinate");
    }
    lines.push(`  ${lon} ${lat}`);
  }
  lines.push("END");
}
lines.push("END");
await writeFile(output, lines.join("\n") + "\n");
console.log(JSON.stringify({ output, geometryType: feature.geometry.type, polygonCount: polygons.length, ringCount: ringIndex, coordinateCount: polygons.reduce((sum, p) => sum + p[0].length, 0) }, null, 2));

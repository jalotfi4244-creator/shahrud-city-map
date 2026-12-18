#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";

const input = process.argv[2] ?? "output/shahrud-city-boundary-candidate.geojson";
const output = process.argv[3] ?? "output/shahrud-city-extract-bbox.json";
const bufferKm = Number(process.argv[4] ?? 1.5);
const qaPath = process.argv[5];
if (!Number.isFinite(bufferKm) || bufferKm < 0 || bufferKm > 20) {
  throw new Error("Buffer must be between 0 and 20 kilometres");
}
if (!qaPath) throw new Error("A validated boundary QA JSON path is required");
const [collectionText, qaText] = await Promise.all([
  readFile(input, "utf8"),
  readFile(qaPath, "utf8")
]);
const collection = JSON.parse(collectionText);
const qa = JSON.parse(qaText);
if (collection.type !== "FeatureCollection" || !Array.isArray(collection.features) || collection.features.length !== 1) {
  throw new Error("Expected a FeatureCollection containing exactly one boundary feature");
}
const feature = collection.features[0];
if (!["Polygon", "MultiPolygon"].includes(feature.geometry?.type)) {
  throw new Error("Boundary geometry must be Polygon or MultiPolygon");
}

// The boundary workflow already ran Turf validity/kinks checks and recorded
// their results in this QA artifact. Reuse those validated results here rather
// than running the same topology checks a second time during bbox derivation.
if (
  qa.status !== "candidate_geometry_assembled" ||
  qa.geometryTopologyValid !== true ||
  qa.turfBooleanValid !== true ||
  qa.allRingsClosed !== true ||
  qa.selfIntersectionCount !== 0 ||
  qa.innerMemberCount !== 0
) {
  throw new Error("Boundary QA does not certify a closed, valid, hole-free outer geometry");
}
const q = qa.bounds;
if (!q || ![q.minLon, q.minLat, q.maxLon, q.maxLat].every(Number.isFinite)) {
  throw new Error("Boundary QA is missing finite WGS84 bounds");
}

const bounds = { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity };
function visit(value) {
  if (!Array.isArray(value)) return;
  if (typeof value[0] === "number" && typeof value[1] === "number") {
    const [lon, lat] = value;
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < -180 || lon > 180 || lat < -90 || lat > 90) {
      throw new Error("Boundary contains an invalid WGS84 coordinate");
    }
    bounds.west = Math.min(bounds.west, lon);
    bounds.south = Math.min(bounds.south, lat);
    bounds.east = Math.max(bounds.east, lon);
    bounds.north = Math.max(bounds.north, lat);
    return;
  }
  value.forEach(visit);
}
visit(feature.geometry.coordinates);
if (!Number.isFinite(bounds.west)) throw new Error("Boundary has no coordinates");
const tolerance = 1e-7;
if (
  Math.abs(bounds.west - q.minLon) > tolerance ||
  Math.abs(bounds.south - q.minLat) > tolerance ||
  Math.abs(bounds.east - q.maxLon) > tolerance ||
  Math.abs(bounds.north - q.maxLat) > tolerance
) {
  throw new Error("Boundary GeoJSON bounds do not match the validated QA artifact");
}

const meanLat = (bounds.south + bounds.north) / 2;
const latBuffer = bufferKm / 110.574;
const lonBuffer = bufferKm / (111.320 * Math.cos(meanLat * Math.PI / 180));
const buffered = {
  west: Math.max(-180, bounds.west - lonBuffer),
  south: Math.max(-90, bounds.south - latBuffer),
  east: Math.min(180, bounds.east + lonBuffer),
  north: Math.min(90, bounds.north + latBuffer)
};
const result = {
  source: input,
  qaSource: qaPath,
  bufferKm,
  boundaryBounds: bounds,
  bufferedBounds: buffered,
  osmiumBbox: [buffered.west, buffered.south, buffered.east, buffered.north].join(","),
  note: "Buffered extraction envelope only; not a legal or cadastral city boundary."
};
await writeFile(output, JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));

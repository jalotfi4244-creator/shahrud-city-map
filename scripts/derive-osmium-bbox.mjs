#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import booleanValid from "@turf/boolean-valid";
import kinks from "@turf/kinks";

const input = process.argv[2] ?? "output/shahrud-city-boundary-candidate.geojson";
const output = process.argv[3] ?? "output/shahrud-city-extract-bbox.json";
const bufferKm = Number(process.argv[4] ?? 1.5);
if (!Number.isFinite(bufferKm) || bufferKm < 0 || bufferKm > 20) {
  throw new Error("Buffer must be between 0 and 20 kilometres");
}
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
  bufferKm,
  boundaryBounds: bounds,
  bufferedBounds: buffered,
  osmiumBbox: [buffered.west, buffered.south, buffered.east, buffered.north].join(","),
  note: "Buffered extraction envelope only; not a legal or cadastral city boundary."
};
await writeFile(output, JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));

#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export function deriveBufferedBbox(collection, bufferKm = 1.5) {
  if (!Number.isFinite(bufferKm) || bufferKm < 0 || bufferKm > 20) {
    throw new Error("Buffer must be between 0 and 20 kilometres");
  }
  if (collection?.type !== "FeatureCollection" || !Array.isArray(collection.features) || collection.features.length !== 1) {
    throw new Error("Expected a FeatureCollection containing exactly one boundary feature");
  }
  const geometry = collection.features[0]?.geometry;
  if (!geometry || !["Polygon", "MultiPolygon"].includes(geometry.type)) {
    throw new Error("Boundary geometry must be Polygon or MultiPolygon");
  }
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  if (!Array.isArray(polygons) || polygons.length === 0) throw new Error("Boundary has no polygon rings");
  const bounds = { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity };
  let coordinateCount = 0;
  for (const polygon of polygons) {
    if (!Array.isArray(polygon) || polygon.length === 0) throw new Error("Polygon has no rings");
    for (const ring of polygon) {
      if (!Array.isArray(ring) || ring.length < 4) throw new Error("Boundary ring has fewer than four coordinates");
      const first = ring[0], last = ring.at(-1);
      if (!Array.isArray(first) || !Array.isArray(last) || first[0] !== last[0] || first[1] !== last[1]) {
        throw new Error("Boundary ring is not explicitly closed");
      }
      for (const point of ring) {
        if (!Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1]) ||
            point[0] < -180 || point[0] > 180 || point[1] < -90 || point[1] > 90) {
          throw new Error("Boundary contains an invalid WGS84 coordinate");
        }
        const [lon, lat] = point;
        bounds.west = Math.min(bounds.west, lon);
        bounds.south = Math.min(bounds.south, lat);
        bounds.east = Math.max(bounds.east, lon);
        bounds.north = Math.max(bounds.north, lat);
        coordinateCount++;
      }
    }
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
  return {
    source: "validated-boundary-artifact",
    bufferKm,
    boundaryBounds: bounds,
    bufferedBounds: buffered,
    osmiumBbox: [buffered.west, buffered.south, buffered.east, buffered.north].join(","),
    coordinateCount,
    note: "Buffered extraction envelope only; not a legal or cadastral city boundary."
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const input = process.argv[2] ?? "output/shahrud-city-boundary-candidate.geojson";
  const output = process.argv[3] ?? "output/shahrud-city-extract-bbox.json";
  const bufferKm = Number(process.argv[4] ?? 1.5);
  const collection = JSON.parse(await readFile(input, "utf8"));
  const result = deriveBufferedBbox(collection, bufferKm);
  await writeFile(output, JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result, null, 2));
}

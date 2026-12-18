#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";

const input = process.argv[2] ?? "output/shahrud-market-pilot.geojson";
const output = process.argv[3] ?? "output/qa-report.json";
const envelopePath = process.argv[4] ?? null;
const envelope = envelopePath ? JSON.parse(await readFile(envelopePath, "utf8")).bufferedBounds : null;
if (envelope && !["west", "south", "east", "north"].every((key) => Number.isFinite(envelope[key]))) {
  throw new Error("Extraction envelope must contain finite west/south/east/north bounds");
}

const collection = JSON.parse(await readFile(input, "utf8"));
if (collection.type !== "FeatureCollection" || !Array.isArray(collection.features)) {
  throw new Error("Input is not a valid GeoJSON FeatureCollection");
}

const features = collection.features;
const counts = {
  total: features.length,
  roads: 0,
  buildings: 0,
  shops: 0,
  amenities: 0,
  landuse: 0,
  natural: 0,
  waterways: 0,
  named: 0,
  missingGeometry: 0,
  unsupportedGeometry: 0,
  invalidCoordinate: 0,
  emptyCoordinates: 0,
  shortLines: 0,
  shortPolygonRings: 0,
  unclosedPolygonRings: 0
};
const geometryTypes = {};
const tagValues = { highway: {}, building: {}, shop: {}, amenity: {}, landuse: {}, natural: {}, waterway: {} };
const ids = new Map();
const bounds = { minLon: Infinity, minLat: Infinity, maxLon: -Infinity, maxLat: -Infinity };
const extentQA = {
  envelope,
  outsideCoordinateCount: 0,
  featuresWithOutsideCoordinates: 0,
  outsideFeatureCount: 0,
  featuresWithBoundingBoxOverlappingEnvelopeAndOutsideCoordinates: 0,
  featuresWithBoundingBoxDisjointFromEnvelope: 0,
  untaggedDependencyPointsOutside: 0,
  taggedMapPointsOutside: 0,
  boundingBoxDisjointFeaturesByGeometryType: {},
  disjointNonPointFeatureSamples: [],
  outsideFeatureSamples: []
};

function visitCoordinates(value, callback) {
  if (!Array.isArray(value)) return;
  if (value.length >= 2 && typeof value[0] === "number" && typeof value[1] === "number") {
    callback(value);
    return;
  }
  for (const child of value) visitCoordinates(child, callback);
}
function samePosition(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length >= 2 && b.length >= 2 && a[0] === b[0] && a[1] === b[1];
}
function inspectLine(line) {
  if (!Array.isArray(line) || line.length < 2) counts.shortLines++;
}
function inspectRing(ring) {
  if (!Array.isArray(ring) || ring.length < 4) counts.shortPolygonRings++;
  if (Array.isArray(ring) && ring.length >= 2 && !samePosition(ring[0], ring[ring.length - 1])) counts.unclosedPolygonRings++;
}
function containsEmptyArray(value) {
  if (!Array.isArray(value)) return false;
  if (value.length === 0) return true;
  return value.some(containsEmptyArray);
}
function inspectGeometry(g) {
  if (!Array.isArray(g.coordinates) || containsEmptyArray(g.coordinates)) counts.emptyCoordinates++;
  if (g.type === "LineString") inspectLine(g.coordinates);
  if (g.type === "MultiLineString") g.coordinates.forEach(inspectLine);
  if (g.type === "Polygon") g.coordinates.forEach(inspectRing);
  if (g.type === "MultiPolygon") g.coordinates.forEach((polygon) => polygon.forEach(inspectRing));
}
function countTag(key, value) {
  if (value === undefined || value === null || value === false || value === "") return;
  const label = String(value);
  tagValues[key][label] = (tagValues[key][label] ?? 0) + 1;
}

for (const feature of features) {
  const p = feature?.properties ?? {};
  const g = feature?.geometry;
  if (p.highway != null) counts.roads++;
  if (p.building != null) counts.buildings++;
  if (p.shop != null) counts.shops++;
  if (p.amenity != null) counts.amenities++;
  if (p.landuse != null) counts.landuse++;
  if (p.natural != null) counts.natural++;
  if (p.waterway != null) counts.waterways++;
  if (p.name || p["name:fa"] || p["name:en"]) counts.named++;
  for (const key of Object.keys(tagValues)) countTag(key, p[key]);

  const id = p.type_id ?? (p.type && p.id != null ? `${p.type}/${p.id}` : feature.id);
  if (id !== undefined && id !== null) ids.set(String(id), (ids.get(String(id)) ?? 0) + 1);

  if (!g || !g.type || !g.coordinates) {
    counts.missingGeometry++;
    continue;
  }
  geometryTypes[g.type] = (geometryTypes[g.type] ?? 0) + 1;
  inspectGeometry(g);
  if (!["Point", "LineString", "Polygon", "MultiPoint", "MultiLineString", "MultiPolygon"].includes(g.type)) {
    counts.unsupportedGeometry++;
  }
  let featureOutsideEnvelope = false;
  const geometryBounds = { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity };
  visitCoordinates(g.coordinates, (coord) => {
    const [lon, lat] = coord;
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < -180 || lon > 180 || lat < -90 || lat > 90) {
      counts.invalidCoordinate++;
      return;
    }
    bounds.minLon = Math.min(bounds.minLon, lon);
    bounds.minLat = Math.min(bounds.minLat, lat);
    bounds.maxLon = Math.max(bounds.maxLon, lon);
    bounds.maxLat = Math.max(bounds.maxLat, lat);
    geometryBounds.west = Math.min(geometryBounds.west, lon);
    geometryBounds.south = Math.min(geometryBounds.south, lat);
    geometryBounds.east = Math.max(geometryBounds.east, lon);
    geometryBounds.north = Math.max(geometryBounds.north, lat);
    if (envelope && (lon < envelope.west || lon > envelope.east || lat < envelope.south || lat > envelope.north)) {
      extentQA.outsideCoordinateCount++;
      featureOutsideEnvelope = true;
    }
  });
  if (featureOutsideEnvelope && envelope) {
    extentQA.featuresWithOutsideCoordinates++;
    extentQA.outsideFeatureCount++;
    const hasValidBounds = Number.isFinite(geometryBounds.west);
    const intersectsEnvelope = hasValidBounds &&
      geometryBounds.east >= envelope.west &&
      geometryBounds.west <= envelope.east &&
      geometryBounds.north >= envelope.south &&
      geometryBounds.south <= envelope.north;
    const isTaggedMapPoint = g.type === "Point" && [
      "name", "name:fa", "name:en", "shop", "amenity", "tourism",
      "leisure", "public_transport", "place", "historic", "healthcare",
      "office", "craft", "emergency"
    ].some((key) => p[key] !== undefined && p[key] !== null && p[key] !== "");
    if (intersectsEnvelope) {
      extentQA.featuresWithBoundingBoxOverlappingEnvelopeAndOutsideCoordinates++;
    } else {
      extentQA.featuresWithBoundingBoxDisjointFromEnvelope++;
      if (g.type === "Point" && !isTaggedMapPoint) {
        extentQA.untaggedDependencyPointsOutside++;
      } else if (g.type === "Point") {
        extentQA.taggedMapPointsOutside++;
      }
      extentQA.boundingBoxDisjointFeaturesByGeometryType[g.type] =
        (extentQA.boundingBoxDisjointFeaturesByGeometryType[g.type] ?? 0) + 1;
      if (g.type !== "Point" && extentQA.disjointNonPointFeatureSamples.length < 25) {
        const diagnosticTagKeys = [
          "highway", "building", "shop", "amenity", "landuse", "natural",
          "waterway", "leisure", "tourism", "place", "name", "name:fa", "name:en",
          "type", "route", "boundary", "water", "man_made", "railway"
        ];
        const diagnosticTags = Object.fromEntries(
          diagnosticTagKeys
            .filter((key) => p[key] !== undefined && p[key] !== null && p[key] !== "")
            .map((key) => [key, p[key]])
        );
        extentQA.disjointNonPointFeatureSamples.push({
          id: p.type_id ?? (p.type && p.id != null ? p.type + "/" + p.id : feature.id ?? null),
          geometryType: g.type,
          bounds: geometryBounds,
          tags: diagnosticTags
        });
      }
    }
    if (extentQA.outsideFeatureSamples.length < 25) {
      extentQA.outsideFeatureSamples.push({
        id: p.type_id ?? (p.type && p.id != null ? `${p.type}/${p.id}` : feature.id ?? null),
        geometryType: g.type,
        relationToEnvelope: intersectsEnvelope ? "bounding_box_overlaps_envelope" : "bounding_box_disjoint_from_envelope",
        taggedMapPoint: isTaggedMapPoint,
        highway: p.highway ?? null,
        building: p.building ?? null,
        shop: p.shop ?? null,
        amenity: p.amenity ?? null,
        name: p.name ?? p["name:fa"] ?? p["name:en"] ?? null
      });
    }
  }
}
const duplicateIdCount = [...ids.values()].filter((n) => n > 1).length;
const report = {
  generatedAt: new Date().toISOString(),
  source: input,
  counts,
  geometryTypes,
  duplicateIdCount,
  bounds: Number.isFinite(bounds.minLon) ? bounds : null,
  extentQA,
  tagValues
};
await writeFile(output, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ counts, geometryTypes, duplicateIdCount, bounds: report.bounds, extentQA }, null, 2));

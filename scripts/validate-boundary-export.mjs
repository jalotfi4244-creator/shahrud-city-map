#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import booleanValid from "@turf/boolean-valid";
import kinks from "@turf/kinks";

const input = process.argv[2] ?? "output/shahrud-city-relation-detail.geojson";
const geojsonPath = process.argv[3] ?? "output/shahrud-city-boundary-candidate.geojson";
const qaPath = process.argv[4] ?? "output/shahrud-city-boundary-qa.json";
const relationId = 11506311;

const data = JSON.parse(await readFile(input, "utf8"));
if (data.type !== "FeatureCollection" || !Array.isArray(data.features)) {
  throw new Error("Fallback input is not a GeoJSON FeatureCollection");
}
const matches = data.features.filter((feature) => {
  const p = feature.properties ?? {};
  return (p.type === "relation" && Number(p.id) === relationId) ||
    (p["@type"] === "relation" && Number(p["@id"]) === relationId) ||
    p.type_id === `relation/${relationId}` ||
    feature.id === `relation/${relationId}`;
});
if (matches.length !== 1) {
  throw new Error(`Expected exactly one exported relation/${relationId}; found ${matches.length}`);
}
const feature = matches[0];
if (!["Polygon", "MultiPolygon"].includes(feature.geometry?.type)) {
  throw new Error("The exported city relation is not Polygon or MultiPolygon geometry");
}
const valid = booleanValid(feature);
const selfIntersectionCount = kinks(feature).features.length;
if (!valid || selfIntersectionCount > 0) throw new Error("Turf rejected the exported boundary or found self-intersections");

function visit(value, fn) {
  if (!Array.isArray(value)) return;
  if (typeof value[0] === "number" && typeof value[1] === "number") {
    fn(value);
    return;
  }
  value.forEach((child) => visit(child, fn));
}
const bounds = { minLon: Infinity, minLat: Infinity, maxLon: -Infinity, maxLat: -Infinity };
let coordinateCount = 0;
visit(feature.geometry.coordinates, ([lon, lat]) => {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < -180 || lon > 180 || lat < -90 || lat > 90) {
    throw new Error("Invalid coordinate in exported city boundary");
  }
  coordinateCount++;
  bounds.minLon = Math.min(bounds.minLon, lon);
  bounds.minLat = Math.min(bounds.minLat, lat);
  bounds.maxLon = Math.max(bounds.maxLon, lon);
  bounds.maxLat = Math.max(bounds.maxLat, lat);
});
if (coordinateCount < 4) throw new Error("Exported boundary has too few coordinates");

const outputFeature = {
  ...feature,
  properties: {
    ...(feature.properties ?? {}),
    boundary_status: "candidate_not_legally_verified",
    source_dataset: "OpenStreetMap via Geofabrik Iran PBF",
    osm_type: "relation",
    osm_id: relationId
  }
};
const collection = {
  type: "FeatureCollection",
  name: "Shahrud city boundary candidate",
  features: [outputFeature]
};
const qa = {
  source: input,
  relationId,
  geometryType: feature.geometry.type,
  turfBooleanValid: valid,
  selfIntersectionCount,
  geometryTopologyValid: valid && selfIntersectionCount === 0,
  coordinateCount,
  bounds,
  status: "candidate_geometry_validated",
  limitations: [
    "Geofabrik/Osmium-exported OSM candidate; not independently verified as a legal municipal or cadastral boundary.",
    "This validation checks GeoJSON polygon validity and coordinates, not survey accuracy or authoritative municipal status."
  ]
};
await writeFile(geojsonPath, JSON.stringify(collection, null, 2) + "\n");
await writeFile(qaPath, JSON.stringify(qa, null, 2) + "\n");
console.log(JSON.stringify({ relationId, geometryType: feature.geometry.type, turfBooleanValid: valid, selfIntersectionCount, geometryTopologyValid: valid && selfIntersectionCount === 0, coordinateCount, bounds }, null, 2));

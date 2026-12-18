#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import booleanValid from "@turf/boolean-valid";
import kinks from "@turf/kinks";

const input = process.argv[2] ?? "output/shahrud-city-relation-detail.json";
const geojsonPath = process.argv[3] ?? "output/shahrud-city-boundary-candidate.geojson";
const qaPath = process.argv[4] ?? "output/shahrud-city-boundary-qa.json";
const relationId = 11506311;

const data = JSON.parse(await readFile(input, "utf8"));
if (!Array.isArray(data.elements)) throw new Error("Input is not an Overpass JSON response");
const relations = data.elements.filter((item) => item.type === "relation" && item.id === relationId);
if (relations.length !== 1) throw new Error(`Expected exactly one relation/${relationId}; found ${relations.length}`);
const relation = relations[0];
if (relation.tags?.boundary !== "administrative" || relation.tags?.place !== "city") {
  throw new Error("Relation tags do not match the expected administrative city candidate");
}
const members = relation.members ?? [];
const innerMembers = members.filter((member) => member.role === "inner");
if (innerMembers.length) throw new Error("Inner rings are present; hole assembly requires explicit review");
const outer = members.filter((member) => member.type === "way" && (member.role === "outer" || member.role === ""));
if (!outer.length) throw new Error("No outer way members found");

function positionKey(position) {
  if (!Array.isArray(position) || position.length < 2 ||
      !Number.isFinite(position[0]) || !Number.isFinite(position[1])) {
    throw new Error("Invalid endpoint coordinate");
  }
  return `${position[0]},${position[1]}`;
}
const segments = outer.map((member) => {
  const coordinates = member.geometry?.map((point) => [point.lon, point.lat]);
  if (!coordinates || coordinates.length < 2) throw new Error(`Way ${member.ref} has no complete geometry`);
  for (const point of coordinates) positionKey(point);
  return { id: member.ref, coordinates, start: positionKey(coordinates[0]), end: positionKey(coordinates.at(-1)) };
});
const endpointDegree = new Map();
for (const segment of segments) {
  endpointDegree.set(segment.start, (endpointDegree.get(segment.start) ?? 0) + 1);
  endpointDegree.set(segment.end, (endpointDegree.get(segment.end) ?? 0) + 1);
}
const badEndpoints = [...endpointDegree].filter(([, degree]) => degree !== 2);
if (badEndpoints.length) throw new Error(`Outer ways are not unbranched closed rings; ${badEndpoints.length} endpoints have degree other than 2`);

const unused = new Set(segments.map((_, index) => index));
const rings = [];
while (unused.size) {
  const firstIndex = unused.values().next().value;
  const first = segments[firstIndex];
  unused.delete(firstIndex);
  const chain = [...first.coordinates];
  const startKey = first.start;
  let endKey = first.end;
  let guard = 0;
  while (endKey !== startKey) {
    if (++guard > segments.length) throw new Error("Ring assembly exceeded segment limit");
    const nextIndex = [...unused].find((index) =>
      segments[index].start === endKey || segments[index].end === endKey
    );
    if (nextIndex === undefined) throw new Error(`Open outer ring at endpoint ${endKey}`);
    const next = segments[nextIndex];
    unused.delete(nextIndex);
    const forward = next.start === endKey;
    const points = forward ? next.coordinates : [...next.coordinates].reverse();
    chain.push(...points.slice(1));
    endKey = forward ? next.end : next.start;
  }
  if (positionKey(chain[0]) !== positionKey(chain.at(-1))) throw new Error("Assembled ring is not closed");
  if (chain.length < 4) throw new Error("Assembled polygon ring has fewer than four positions");
  rings.push(chain);
}

const geometry = rings.length === 1
  ? { type: "Polygon", coordinates: [rings[0]] }
  : { type: "MultiPolygon", coordinates: rings.map((ring) => [ring]) };
const feature = {
  type: "Feature",
  id: `relation/${relationId}`,
  properties: {
    ...relation.tags,
    osm_type: "relation",
    osm_id: relationId,
    boundary_status: "candidate_not_legally_verified",
    outer_member_count: outer.length,
    outer_ring_count: rings.length,
    source_dataset: "OpenStreetMap"
  },
  geometry
};
const collection = {
  type: "FeatureCollection",
  name: "Shahrud city boundary candidate",
  features: [feature]
};
const turfValidity = booleanValid(feature);
const selfIntersectionCount = kinks(feature).features.length;
const geometryTopologyValid = turfValidity && selfIntersectionCount === 0;
const coordinates = rings.flat();
const bounds = coordinates.reduce((result, point) => ({
  minLon: Math.min(result.minLon, point[0]),
  minLat: Math.min(result.minLat, point[1]),
  maxLon: Math.max(result.maxLon, point[0]),
  maxLat: Math.max(result.maxLat, point[1])
}), { minLon: Infinity, minLat: Infinity, maxLon: -Infinity, maxLat: -Infinity });
const qa = {
  source: input,
  relation: { id: relationId, tags: relation.tags },
  status: "candidate_geometry_assembled",
  outerMemberCount: outer.length,
  innerMemberCount: innerMembers.length,
  outerRingCount: rings.length,
  endpointDegreeHistogram: Object.fromEntries(
    [...endpointDegree.values()].reduce((counts, degree) => counts.set(degree, (counts.get(degree) ?? 0) + 1), new Map())
  ),
  allOuterSegmentsConnectedIntoClosedRings: true,
  allRingsClosed: rings.every((ring) => positionKey(ring[0]) === positionKey(ring.at(-1))),
  turfBooleanValid: turfValidity,
  selfIntersectionCount,
  geometryTopologyValid,
  coordinateCount: coordinates.length,
  bounds,
  limitations: [
    "Turf boolean-valid and kinks checks are library-level GeoJSON geometry checks, not legal boundary verification or cadastral survey.",
    "OSM city-boundary candidate; not independently verified as a legal municipal or cadastral boundary.",
    "No inner rings were accepted by this build; the workflow fails if inner members are present."
  ]
};
await writeFile(geojsonPath, JSON.stringify(collection, null, 2) + "\n");
await writeFile(qaPath, JSON.stringify(qa, null, 2) + "\n");
console.log(JSON.stringify({
  relation: relationId,
  outerMemberCount: outer.length,
  outerRingCount: rings.length,
  coordinateCount: coordinates.length,
  bounds,
  output: geojsonPath,
  qa: qaPath
}, null, 2));

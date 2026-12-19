// Pure geometry helpers for the 20 m editing grid.
// Projection intentionally matches the current map overlay. It is a local
// equirectangular approximation, not a cadastral/UTM survey coordinate system.
export const EDIT_TILE_SIZE_M = 20;
export const EDIT_GRID_ORIGIN = Object.freeze({ longitude: 55.0, latitude: 36.4 });
const METRES_PER_DEGREE_LAT = 111320;
const METRES_PER_DEGREE_LON =
  111320 * Math.cos(EDIT_GRID_ORIGIN.latitude * Math.PI / 180);

export function editGridProject(longitude, latitude) {
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) {
    throw new TypeError("Coordinates must be finite longitude/latitude values");
  }
  return {
    x: (longitude - EDIT_GRID_ORIGIN.longitude) * METRES_PER_DEGREE_LON,
    y: (latitude - EDIT_GRID_ORIGIN.latitude) * METRES_PER_DEGREE_LAT
  };
}

export function editTileId(eastIndex, northIndex) {
  if (!Number.isSafeInteger(eastIndex) || !Number.isSafeInteger(northIndex)) {
    throw new TypeError("Tile indices must be safe integers");
  }
  return "T20-E" + eastIndex + "-N" + northIndex;
}

function signedRingArea(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

function clipEdge(points, inside, intersect) {
  if (!points.length) return [];
  const output = [];
  let previous = points[points.length - 1];
  let previousInside = inside(previous);
  for (const current of points) {
    const currentInside = inside(current);
    if (currentInside) {
      if (!previousInside) output.push(intersect(previous, current));
      output.push(current);
    } else if (previousInside) {
      output.push(intersect(previous, current));
    }
    previous = current;
    previousInside = currentInside;
  }
  return output;
}

function clipRingToTile(ring, west, south, east, north) {
  let points = ring.slice(0, -1).map(([longitude, latitude]) =>
    editGridProject(longitude, latitude)
  );
  const vertical = (x) => (a, b) => {
    const t = (x - a.x) / (b.x - a.x);
    return { x, y: a.y + (b.y - a.y) * t };
  };
  const horizontal = (y) => (a, b) => {
    const t = (y - a.y) / (b.y - a.y);
    return { x: a.x + (b.x - a.x) * t, y };
  };
  points = clipEdge(points, p => p.x >= west, vertical(west));
  points = clipEdge(points, p => p.x <= east, vertical(east));
  points = clipEdge(points, p => p.y >= south, horizontal(south));
  points = clipEdge(points, p => p.y <= north, horizontal(north));
  return points.length >= 3 ? Math.abs(signedRingArea(points)) : 0;
}

function polygonTileArea(polygon, west, south, east, north) {
  if (!Array.isArray(polygon) || !polygon.length) return 0;
  let area = clipRingToTile(polygon[0], west, south, east, north);
  for (let i = 1; i < polygon.length; i++) {
    area -= clipRingToTile(polygon[i], west, south, east, north);
  }
  return Math.max(0, area);
}

function polygonsOf(geometry) {
  if (!geometry || typeof geometry !== "object") {
    throw new TypeError("A GeoJSON Polygon or MultiPolygon geometry is required");
  }
  if (geometry.type === "Polygon") return [geometry.coordinates];
  if (geometry.type === "MultiPolygon") return geometry.coordinates;
  throw new TypeError("Only Polygon and MultiPolygon geometries are supported");
}

/**
 * Return positive-area tile memberships for a complete building footprint.
 * Mere edge/point contact is excluded. A single building can yield many rows.
 */
export function deriveBuildingTileMembership(geometry, options = {}) {
  const polygons = polygonsOf(geometry);
  const maxTiles = options.maxTiles ?? 10000;
  if (!Number.isSafeInteger(maxTiles) || maxTiles < 1) {
    throw new TypeError("maxTiles must be a positive safe integer");
  }

  const projected = [];
  for (const polygon of polygons) {
    for (const ring of polygon) {
      for (const coordinate of ring) {
        if (!Array.isArray(coordinate) || coordinate.length < 2) {
          throw new TypeError("Invalid GeoJSON coordinate");
        }
        projected.push(editGridProject(coordinate[0], coordinate[1]));
      }
    }
  }
  if (!projected.length) throw new TypeError("Building footprint is empty");

  const minEast = Math.floor(Math.min(...projected.map(p => p.x)) / EDIT_TILE_SIZE_M);
  const maxEast = Math.floor(Math.max(...projected.map(p => p.x)) / EDIT_TILE_SIZE_M);
  const minNorth = Math.floor(Math.min(...projected.map(p => p.y)) / EDIT_TILE_SIZE_M);
  const maxNorth = Math.floor(Math.max(...projected.map(p => p.y)) / EDIT_TILE_SIZE_M);
  const candidateCount = (maxEast - minEast + 1) * (maxNorth - minNorth + 1);
  if (!Number.isSafeInteger(candidateCount) || candidateCount > maxTiles) {
    throw new RangeError("Building footprint spans too many candidate edit tiles");
  }

  const memberships = [];
  const epsilon = 1e-8;
  for (let northIndex = minNorth; northIndex <= maxNorth; northIndex++) {
    for (let eastIndex = minEast; eastIndex <= maxEast; eastIndex++) {
      const west = eastIndex * EDIT_TILE_SIZE_M;
      const south = northIndex * EDIT_TILE_SIZE_M;
      let area = 0;
      for (const polygon of polygons) {
        area += polygonTileArea(
          polygon, west, south, west + EDIT_TILE_SIZE_M, south + EDIT_TILE_SIZE_M
        );
      }
      if (area > epsilon) {
        memberships.push({
          tile_id: editTileId(eastIndex, northIndex),
          east_index: eastIndex,
          north_index: northIndex,
          intersection_area_m2: area
        });
      }
    }
  }
  return memberships;
}

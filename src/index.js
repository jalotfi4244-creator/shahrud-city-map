function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}

const SHAHRUD_BOUNDS = Object.freeze({ west: 54.900623, south: 36.3619429, east: 55.040287, north: 36.460161 });

function isInsideShahrud(longitude, latitude) {
  return Number.isFinite(longitude) && Number.isFinite(latitude) &&
    longitude >= SHAHRUD_BOUNDS.west && longitude <= SHAHRUD_BOUNDS.east &&
    latitude >= SHAHRUD_BOUNDS.south && latitude <= SHAHRUD_BOUNDS.north;
}

function parseBuildingFootprint(value) {
  try {
    const geometry = JSON.parse(value);
    if (!geometry || !["Polygon", "MultiPolygon"].includes(geometry.type)) return null;
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    if (!Array.isArray(polygons) || polygons.length === 0) return null;
    for (const polygon of polygons) {
      if (!Array.isArray(polygon) || polygon.length === 0) return null;
      for (const ring of polygon) {
        if (!Array.isArray(ring) || ring.length < 4) return null;
        for (const coordinate of ring) {
          if (!Array.isArray(coordinate) || coordinate.length < 2) return null;
          const [longitude, latitude] = coordinate;
          if (!isInsideShahrud(longitude, latitude)) return null;
        }
        const first = ring[0];
        const last = ring[ring.length - 1];
        if (first[0] !== last[0] || first[1] !== last[1]) return null;
      }
    }
    return geometry;
  } catch {
    return null;
  }
}

async function serveApprovedBuildings(request, env) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return json({ error: "Method Not Allowed" }, 405);
  }
  const result = await env.DB.prepare(
    "SELECT id, geometry_json, anchor_longitude, anchor_latitude, asset_path, scale, rotation, sprite_anchor, height_m, updated_at FROM public_approved_custom_buildings ORDER BY id"
  ).all();
  const features = (result.results || []).flatMap((row) => {
    const footprint = parseBuildingFootprint(row.geometry_json);
    if (!footprint ||
        !isInsideShahrud(row.anchor_longitude, row.anchor_latitude) ||
        typeof row.asset_path !== "string" ||
        !/^\/assets\/buildings\/[a-z0-9][a-z0-9_-]{0,63}\.png$/i.test(row.asset_path) ||
        !Number.isFinite(row.scale) || row.scale <= 0 || row.scale > 20 ||
        !Number.isFinite(row.rotation) || row.rotation < -360 || row.rotation > 360 ||
        !["bottom", "center"].includes(row.sprite_anchor)) return [];
    const filename = row.asset_path.split("/").pop();
    const sprite = filename.replace(/\.png$/i, "").toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(sprite)) return [];
    return [{
      type: "Feature",
      id: row.id,
      geometry: {
        type: "Point",
        coordinates: [row.anchor_longitude, row.anchor_latitude]
      },
      properties: {
        id: row.id,
        footprint,
        sprite,
        asset_url: row.asset_path,
        scale: row.scale,
        rotation: row.rotation,
        sprite_anchor: row.sprite_anchor,
        height_m: row.height_m,
        updated_at: row.updated_at
      }
    }];
  });
  const response = json({
    type: "FeatureCollection",
    features,
    count: features.length
  });
  const headers = new Headers(response.headers);
  headers.set("cache-control", "public, max-age=60, stale-while-revalidate=300");
  return new Response(request.method === "HEAD" ? null : response.body, {
    status: 200,
    headers
  });
}

async function servePmtiles(request, env) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }

  // Workers Cache removes Range before invoking this Worker and slices the
  // cached full response at the edge. Never return our own 206: Worker-generated
  // partial responses are not cacheable and would force a full asset read per tile.
  const headers = new Headers(request.headers);
  headers.delete("range");
  headers.delete("if-range");
  const assetRequest = new Request(request.url, { method: "GET", headers });
  const asset = await env.ASSETS.fetch(assetRequest);
  if (!asset.ok) return asset;

  const responseHeaders = new Headers(asset.headers);
  responseHeaders.set("content-type", "application/vnd.pmtiles");
  responseHeaders.set("accept-ranges", "bytes");
  responseHeaders.set("cache-control", "public, max-age=3600");

  // Keep the asset stream intact. Buffering the full archive in an ArrayBuffer
  // for every range request is unnecessary and scales poorly for citywide data.
  return new Response(request.method === "HEAD" ? null : asset.body, {
    status: 200,
    headers: responseHeaders
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return json({
        ok: true,
        service: "shahrud-city-map",
        stage: "foundation",
        mapDataReady: false
      });
    }

    if (url.pathname === "/api/buildings") {
      return serveApprovedBuildings(request, env);
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "API route not found" }, 404);
    }

    const isPmtilesPath = url.pathname.startsWith("/data/") &&
      url.pathname.endsWith(".pmtiles") &&
      !url.pathname.slice("/data/".length).includes("/");
    if (isPmtilesPath) {
      return servePmtiles(request, env);
    }

    return env.ASSETS.fetch(request);
  }
};

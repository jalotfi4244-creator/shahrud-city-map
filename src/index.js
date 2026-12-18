function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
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

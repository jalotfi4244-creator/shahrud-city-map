function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}

function parseByteRange(value, size) {
  const match = /^bytes=(\\d*)-(\\d*)$/.exec(value || "");
  if (!match || (!match[1] && !match[2]) || size <= 0) return null;
  let start;
  let end;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || end < start) return null;
    end = Math.min(end, size - 1);
  }
  return { start, end };
}

async function servePmtiles(request, env) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const headers = new Headers(request.headers);
  headers.delete("range");
  headers.delete("if-range");
  const assetRequest = new Request(request.url, { method: "GET", headers });
  const asset = await env.ASSETS.fetch(assetRequest);
  if (!asset.ok) return asset;
  const bytes = await asset.arrayBuffer();
  const responseHeaders = new Headers(asset.headers);
  responseHeaders.set("content-type", "application/vnd.pmtiles");
  responseHeaders.set("accept-ranges", "bytes");
  responseHeaders.set("cache-control", "public, max-age=3600");
  if (request.method === "HEAD") {
    responseHeaders.set("content-length", String(bytes.byteLength));
    return new Response(null, { status: 200, headers: responseHeaders });
  }
  const rangeHeader = request.headers.get("range");
  if (!rangeHeader) {
    responseHeaders.set("content-length", String(bytes.byteLength));
    return new Response(bytes, { status: 200, headers: responseHeaders });
  }
  const range = parseByteRange(rangeHeader, bytes.byteLength);
  if (!range) {
    return new Response(null, {
      status: 416,
      headers: { "content-range": `bytes */${bytes.byteLength}`, "accept-ranges": "bytes" }
    });
  }
  const body = bytes.slice(range.start, range.end + 1);
  responseHeaders.set("content-range", `bytes ${range.start}-${range.end}/${bytes.byteLength}`);
  responseHeaders.set("content-length", String(body.byteLength));
  return new Response(body, { status: 206, headers: responseHeaders });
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

    if (/^\\/data\\/[^/]+\\.pmtiles$/.test(url.pathname)) {
      return servePmtiles(request, env);
    }

    return env.ASSETS.fetch(request);
  }
};

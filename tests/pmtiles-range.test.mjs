// Cloudflare Workers Cache performs byte slicing after this Worker returns a full 200.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const payload = Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
let assetRequestHeaders;
const env = {
  ASSETS: {
    async fetch(request) {
      assetRequestHeaders = new Headers(request.headers);
      return new Response(payload, {
        status: 200,
        headers: {
          "content-type": "application/octet-stream",
          "content-length": String(payload.length),
          etag: '"fixture"'
        }
      });
    }
  }
};

test("PMTiles Range requests return a cacheable full response for edge slicing", async () => {
  const request = new Request("https://map.example/data/test.pmtiles", {
    headers: { Range: "bytes=2-5", "If-Range": '"fixture"' }
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-range"), null);
  assert.equal(response.headers.get("accept-ranges"), "bytes");
  assert.equal(response.headers.get("cache-control"), "public, max-age=3600");
  assert.equal(assetRequestHeaders.has("range"), false);
  assert.equal(assetRequestHeaders.has("if-range"), false);
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [...payload]);
});

test("PMTiles without Range returns the complete archive", async () => {
  const response = await worker.fetch(new Request("https://map.example/data/test.pmtiles"), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-length"), "10");
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [...payload]);
});

test("PMTiles HEAD returns headers without a body", async () => {
  const response = await worker.fetch(new Request("https://map.example/data/test.pmtiles", {
    method: "HEAD"
  }), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-length"), "10");
  assert.equal(await response.text(), "");
});

test("PMTiles endpoint rejects unsupported methods", async () => {
  const response = await worker.fetch(new Request("https://map.example/data/test.pmtiles", {
    method: "POST"
  }), env);
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("allow"), "GET, HEAD");
});

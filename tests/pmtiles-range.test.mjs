import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const payload = Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
const env = {
  ASSETS: {
    async fetch() {
      return new Response(payload, {
        status: 200,
        headers: { "content-type": "application/octet-stream", etag: '"fixture"' }
      });
    }
  }
};

test("PMTiles byte range returns 206 and the requested bytes", async () => {
  const request = new Request("https://map.example/data/test.pmtiles", {
    headers: { Range: "bytes=2-5" }
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("content-range"), "bytes 2-5/10");
  assert.equal(response.headers.get("accept-ranges"), "bytes");
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [2, 3, 4, 5]);
});

test("PMTiles suffix byte range returns the final bytes", async () => {
  const request = new Request("https://map.example/data/test.pmtiles", {
    headers: { Range: "bytes=-3" }
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("content-range"), "bytes 7-9/10");
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [7, 8, 9]);
});

test("PMTiles without Range returns the complete archive", async () => {
  const response = await worker.fetch(new Request("https://map.example/data/test.pmtiles"), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-length"), "10");
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [...payload]);
});

test("unsatisfiable PMTiles range returns 416", async () => {
  const request = new Request("https://map.example/data/test.pmtiles", {
    headers: { Range: "bytes=20-25" }
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 416);
  assert.equal(response.headers.get("content-range"), "bytes */10");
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

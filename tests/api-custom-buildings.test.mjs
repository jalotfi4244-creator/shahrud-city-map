import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

function makeEnv(rows) {
  const calls = [];
  return {
    calls,
    DB: {
      prepare(sql) {
        calls.push(sql);
        return {
          async all() {
            return { results: rows };
          }
        };
      }
    },
    ASSETS: { fetch: async () => new Response("asset") }
  };
}

test("public building API reads only the approved view and returns anchored GeoJSON", async () => {
  const env = makeEnv([{
    id: "BLD-001",
    geometry_json: JSON.stringify({
      type: "Polygon",
      coordinates: [[[54.989, 36.419], [54.991, 36.419], [54.991, 36.421], [54.989, 36.419]]]
    }),
    anchor_longitude: 54.99,
    anchor_latitude: 36.42,
    asset_path: "/assets/buildings/city-hall.png",
    scale: 1.25,
    rotation: 12,
    sprite_anchor: "bottom",
    height_m: 18,
    updated_at: "2026-12-19T00:00:00Z"
  }]);
  const response = await worker.fetch(new Request("https://map.example/api/buildings"), env);
  assert.equal(response.status, 200);
  assert.match(env.calls[0], /geometry_json[\s\S]*FROM public_approved_custom_buildings/);
  const body = await response.json();
  assert.equal(body.type, "FeatureCollection");
  assert.equal(body.count, 1);
  assert.deepEqual(body.features[0].geometry, {
    type: "Point",
    coordinates: [54.99, 36.42]
  });
  assert.equal(body.features[0].properties.sprite, "city-hall");
  assert.equal(body.features[0].properties.footprint.type, "Polygon");
  assert.equal(body.features[0].properties.asset_url, "/assets/buildings/city-hall.png");
});

test("public building API rejects write methods", async () => {
  const env = makeEnv([]);
  const response = await worker.fetch(new Request("https://map.example/api/buildings", {
    method: "POST",
    body: "{}",
    headers: { "content-type": "application/json" }
  }), env);
  assert.equal(response.status, 405);
  assert.deepEqual(env.calls, []);
});

test("public building API returns an empty collection when no approved buildings exist", async () => {
  const env = makeEnv([]);
  const response = await worker.fetch(new Request("https://map.example/api/buildings"), env);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.features, []);
  assert.equal(body.count, 0);
});

test("public building API omits invalid footprint geometry", async () => {
  const env = makeEnv([{
    id: "BLD-BAD",
    geometry_json: JSON.stringify({ type: "Point", coordinates: [54.99, 36.42] }),
    anchor_longitude: 54.99,
    anchor_latitude: 36.42,
    asset_path: "/assets/buildings/invalid.png",
    scale: 1,
    rotation: 0,
    sprite_anchor: "bottom",
    height_m: null,
    updated_at: "2026-12-19T00:00:00Z"
  }]);
  const response = await worker.fetch(new Request("https://map.example/api/buildings"), env);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.features, []);
});


test("public building API omits approved rows with anchors outside the city extent", async () => {
  const env = makeEnv([{
    id: "BLD-OUTSIDE",
    geometry_json: JSON.stringify({
      type: "Polygon",
      coordinates: [[[54.989, 36.419], [54.991, 36.419], [54.991, 36.421], [54.989, 36.419]]]
    }),
    anchor_longitude: 55.15,
    anchor_latitude: 36.42,
    asset_path: "/assets/buildings/outside.png",
    scale: 1,
    rotation: 0,
    sprite_anchor: "bottom",
    height_m: 12,
    updated_at: "2026-12-19T00:00:00Z"
  }]);
  const response = await worker.fetch(new Request("https://map.example/api/buildings"), env);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.features, []);
});

test("public building API omits rows with unsafe asset paths or invalid sprite settings", async () => {
  const base = {
    id: "BLD-UNSAFE",
    geometry_json: JSON.stringify({
      type: "Polygon",
      coordinates: [[[54.989, 36.419], [54.991, 36.419], [54.991, 36.421], [54.989, 36.419]]]
    }),
    anchor_longitude: 54.99,
    anchor_latitude: 36.42,
    scale: 1,
    rotation: 0,
    sprite_anchor: "bottom",
    height_m: 12,
    updated_at: "2026-12-19T00:00:00Z"
  };
  for (const row of [
    { ...base, asset_path: "/assets/buildings/../secret.png" },
    { ...base, asset_path: "/assets/buildings/valid.png", scale: 0 },
    { ...base, asset_path: "/assets/buildings/valid.png", rotation: 999 },
    { ...base, asset_path: "/assets/buildings/valid.png", sprite_anchor: "top" }
  ]) {
    const env = makeEnv([row]);
    const response = await worker.fetch(new Request("https://map.example/api/buildings"), env);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(body.features, []);
  }
});

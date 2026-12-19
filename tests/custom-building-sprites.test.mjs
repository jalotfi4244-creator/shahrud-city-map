import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
const placements = JSON.parse(await readFile(new URL("../public/data/custom-buildings.geojson", import.meta.url), "utf8"));
const sprites = JSON.parse(await readFile(new URL("../public/data/building-sprites.json", import.meta.url), "utf8"));

test("custom 2.5D building placements are an independent GeoJSON layer", () => {
  assert.equal(placements.type, "FeatureCollection");
  assert.deepEqual(placements.features, []);
  assert.match(app, /addSource\("custom-building-sprites"[\s\S]*?custom-buildings\.geojson/);
  assert.match(app, /id: "city-custom-building-sprites"/);
  assert.match(app, /"icon-image": \["get", "sprite"\]/);
  assert.match(app, /"icon-anchor": "bottom"/);
});

test("transparent PNG assets are loaded from the controlled building asset directory", () => {
  assert.equal(sprites.version, 1);
  assert.deepEqual(sprites.assets, []);
  assert.match(app, /startsWith\("\/assets\/buildings\/"\)/);
  assert.match(app, /endsWith\("\.png"\)/);
  assert.match(app, /mapInstance\.addImage\(asset\.id, image\)/);
});

test("custom PNG building layer is drawn after the fixed street layers", () => {
  assert.ok(app.indexOf('id: "city-custom-building-sprites"') > app.indexOf('id: "city-pedestrian-crossings"'));
});

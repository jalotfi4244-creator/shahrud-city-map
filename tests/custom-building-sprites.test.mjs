import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const placements = JSON.parse(await readFile(new URL("../public/data/custom-buildings.geojson", import.meta.url), "utf8"));
const sprites = JSON.parse(await readFile(new URL("../public/data/building-sprites.json", import.meta.url), "utf8"));

test("custom 2.5D building placements use a live GeoJSON source populated by the approved-buildings API", () => {
  assert.equal(placements.type, "FeatureCollection");
  assert.deepEqual(placements.features, []);
  assert.equal(sprites.version, 1);
  assert.equal(sprites.assets.length, 3);
  assert.deepEqual(sprites.assets.map((asset) => asset.id).sort(), [
    "apartment-5floor", "commercial-2floor", "residential-3floor"
  ]);
  assert.match(app, /addSource\("custom-building-sprites"[\s\S]*?data: \{ type: "FeatureCollection", features: \[\] \}/);
  assert.match(app, /fetch\("\/api\/buildings"/);
  assert.match(app, /source\.setData\(collection\)/);
  assert.match(app, /id: "city-custom-building-sprites"/);
  assert.match(app, /"icon-image": \["get", "sprite"\]/);
  assert.match(app, /"icon-anchor": \["match", \["get", "sprite_anchor"\]/);
});

test("approved transparent PNG assets are loaded from the controlled building asset directory", () => {
  assert.match(worker, /FROM public_approved_custom_buildings/);
  assert.match(worker, /asset_path/);
  assert.match(app, /startsWith\("\/assets\/buildings\/"\)/);
  assert.ok(app.includes('/\\.(png|svg)$/i.test(properties.asset_url)'));
  assert.match(app, /mapInstance\.addImage\(id, image\)/);
  assert.match(app, /properties\.sprite/);
  assert.match(app, /properties\.asset_url/);
});

test("custom PNG building layer is drawn after the fixed street layers", () => {
  assert.ok(app.indexOf('id: "city-custom-building-sprites"') > app.indexOf('id: "city-pedestrian-crossings"'));
});


test("approved custom footprints mask fully covered OSM building extrusions", () => {
  assert.match(app, /approvedFootprints/);
  assert.match(app, /\["within", geometry\]/);
  assert.match(app, /mapInstance\.setFilter\("city-building-blocks"/);
  assert.match(app, /Partial intersections need source-side clipping/);
});

test("footprint preview supports undo and local GeoJSON export without server writes", () => {
  assert.match(app, /footprint-undo-button/);
  assert.match(app, /coordinates\.pop\(\)/);
  assert.match(app, /footprint-export-button/);
  assert.match(app, /type: "FeatureCollection",[\s\S]*?name: "shahrud-building-footprint-preview"/);
  assert.match(app, /type: "application\/geo\+json;charset=utf-8"/);
  assert.match(app, /link\.download = "shahrud-building-footprint\.geojson"/);
  assert.match(app, /این فایل هنوز به سرور یا پایگاه داده ارسال نشده است/);
});

test("the first transparent 2.5D sprite is registered and can be previewed on a locally drawn footprint", () => {
  assert.equal(sprites.assets.length, 1);
  assert.equal(sprites.assets[0].id, "residential-3floor");
  assert.equal(sprites.assets[0].floors, 3);
  assert.equal(sprites.assets[0].url.endsWith(".svg"), true);
  assert.ok(app.includes('fetch("/data/building-sprites.json"'));
  assert.match(app, /const image = new Image\(\)/);
  assert.match(app, /image\.onload = \(\) =>/);
  assert.match(app, /mapInstance\.addImage\(id, image\)/);
  assert.match(app, /building-sprite-preview/);
  assert.match(app, /footprint-sprite-preview-button/);
  assert.match(app, /spriteSelect\.value/);
  assert.match(app, /footprint-sprite-select/);
  assert.match(app, /نمونهٔ سه‌طبقه روی محدوده قرار گرفت/);
  assert.match(app, /در پایگاه داده ذخیره نمی‌شود/);
});

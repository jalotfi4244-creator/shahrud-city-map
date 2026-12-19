import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { resolve, sep } from "node:path";

const config = JSON.parse(await readFile(
  new URL("../public/map-config.json", import.meta.url),
  "utf8"
));
const maxStaticAssetBytes = 25 * 1024 * 1024;

test("citywide PMTiles cannot be activated before its reviewed asset is present", async () => {
  const url = config.cityPmtilesUrl;

  if (!url) {
    assert.equal(config.coverage, "market-pilot-only");
    assert.equal(config.citywideBuild.status, "qa-artifact-only");
    return;
  }

  assert.match(url, /^\/data\/[A-Za-z0-9._-]+\.pmtiles$/);
  const publicRoot = resolve(new URL("../public", import.meta.url).pathname);
  const assetPath = resolve(publicRoot, `.${url}`);
  assert.ok(assetPath.startsWith(publicRoot + sep), "citywide asset must stay inside public/");
  const info = await stat(assetPath);

  assert.ok(info.isFile(), "citywide PMTiles asset must exist");
  assert.ok(info.size > 0, "citywide PMTiles asset must not be empty");
  assert.ok(info.size <= maxStaticAssetBytes, `citywide PMTiles asset exceeds the 25 MiB Cloudflare limit: ${info.size} bytes`);
  assert.equal(config.publishedRoadOnly.status, "published-worker-asset");
  assert.equal(config.coverage, "citywide-roads-and-buildings");
});

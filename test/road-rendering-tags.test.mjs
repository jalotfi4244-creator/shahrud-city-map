import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../public/app.js", import.meta.url), "utf8");

test("road width renderer prefers explicit carriageway width", () => {
  assert.equal((source.match(/get", "width:carriageway"/g) ?? []).length, 2);
});

test("road width renderer can estimate from directional lane counts", () => {
  assert.equal((source.match(/get", "lanes:forward"/g) ?? []).length, 2);
  assert.equal((source.match(/get", "lanes:backward"/g) ?? []).length, 2);
});

test("directional sidewalk tags are considered independently for both map sources", () => {
  assert.equal((source.match(/get", "sidewalk:" \\+ side/g) ?? []).length, 2);
  assert.equal((source.match(/sidewalkOnSide\\(side\\)/g) ?? []).length, 4);
  assert.match(source, /"yes", "separate", "raised", "flush", "lane"/);
});

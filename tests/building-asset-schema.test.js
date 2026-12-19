import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const schema = JSON.parse(await readFile(
  new URL("../docs/schemas/building-asset.schema.json", import.meta.url), "utf8"
));
const model = await readFile(new URL("../docs/building-asset-data-model.md", import.meta.url), "utf8");

test("building schema keeps one logical building independent from edit tiles", () => {
  assert.equal(schema.type, "object");
  assert.ok(schema.required.includes("id"));
  assert.ok(schema.required.includes("geometry"));
  assert.ok(schema.required.includes("anchor"));
  assert.ok(schema.required.includes("asset"));
  assert.ok(schema.required.includes("display"));
  assert.ok(schema.properties.tile_ids.description.includes("recompute"));
  assert.match(schema.properties.id.pattern, /BLD/);
  assert.match(schema.properties.asset.properties.url.pattern, /assets\/buildings/);
  assert.match(model, /یک رکورد و یک دارایی گرافیکی اصلی/);
  assert.match(model, /PNG یکپارچه/);
});

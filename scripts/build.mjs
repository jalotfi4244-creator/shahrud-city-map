import { access, readFile } from "node:fs/promises";

const required = [
  "wrangler.jsonc",
  "src/index.js",
  "public/index.html",
  "public/styles.css",
  "public/app.js"
];

for (const file of required) {
  await access(file);
  console.log("OK", file);
}

const pkg = JSON.parse(await readFile("package.json", "utf8"));
if (pkg.name !== "shahrud-city-map") {
  throw new Error("Unexpected package name");
}

console.log("Build validation passed. No GIS data is bundled yet.");

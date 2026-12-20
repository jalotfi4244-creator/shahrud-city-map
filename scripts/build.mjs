import { access, readFile } from "node:fs/promises";
import { build } from "esbuild";

const required = [
  "wrangler.jsonc",
  "src/index.js",
  "public/index.html",
  "public/styles.css",
  "public/app.js",
  "public/manifest.webmanifest",
  "public/sw.js",
  "public/icon.svg",
  "public/offline.html"
];

for (const file of required) {
  await access(file);
  console.log("OK", file);
}

const pkg = JSON.parse(await readFile("package.json", "utf8"));
if (pkg.name !== "shahrud-city-map") {
  throw new Error("Unexpected package name");
}

await build({ entryPoints: ["public/city-3d.js"], outfile: "public/city-3d-runtime-v11.js", bundle: true, format: "esm", platform: "browser", target: ["es2022"], minify: true, sourcemap: false });
console.log("3D runtime bundled locally.");
console.log("Build validation passed.");

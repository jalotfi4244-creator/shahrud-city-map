import { access, readFile, mkdir, cp } from "node:fs/promises";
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
await mkdir("public/vendor", { recursive: true });
await cp("node_modules/leaflet/dist/leaflet.js", "public/vendor/leaflet.js");
await cp("node_modules/leaflet/dist/leaflet.css", "public/vendor/leaflet.css");
await cp("node_modules/leaflet/dist/images", "public/vendor/images", { recursive: true });
console.log("Leaflet bundled locally for identical static-SVG map rendering.");
if (pkg.name !== "shahrud-city-map") {
  throw new Error("Unexpected package name");
}

await build({ entryPoints: ["public/city-3d.js"], outfile: "public/city-3d-runtime-v21.js", bundle: true, format: "esm", platform: "browser", target: ["es2022"], minify: true, sourcemap: false });
console.log("3D runtime bundled locally.");
console.log("Build validation passed.");

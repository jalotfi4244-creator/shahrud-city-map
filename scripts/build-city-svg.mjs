#!/usr/bin/env node
/**
 * Build one self-contained SVG illustration from the actual Shahrud OSM road geometries.
 * No basemap tiles, remote styles, building footprints, shops, or POI layers are used.
 * Road widths are cartographic estimates unless explicit OSM width/lanes tags exist.
 */
import fs from "node:fs/promises";

const ROAD_WIDTHS = {
  motorway: 19, motorway_link: 11, trunk: 16, trunk_link: 10,
  primary: 13, primary_link: 9, secondary: 10, secondary_link: 8,
  tertiary: 8, tertiary_link: 7, unclassified: 7,
  residential: 6, living_street: 5.5, service: 4.5, track: 3.5,
  pedestrian: 3.2, footway: 2, path: 1.8, cycleway: 2.2, steps: 1.8
};
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));
function widthFor(p = {}) {
  const explicit = Number.parseFloat(p["width:carriageway"] ?? p.width);
  if (Number.isFinite(explicit) && explicit >= 2 && explicit <= 45) return explicit;
  const lanes = Number.parseFloat(p.lanes);
  if (Number.isFinite(lanes) && lanes > 0 && lanes <= 12) return lanes * 3.25 + 1.2;
  return ROAD_WIDTHS[p.highway] ?? 5;
}
function lineParts(g) {
  if (!g) return [];
  if (g.type === "LineString") return [g.coordinates];
  if (g.type === "MultiLineString") return g.coordinates;
  if (g.type === "GeometryCollection") return g.geometries.flatMap(lineParts);
  return [];
}
function mercator([lon, lat]) {
  const r = Math.max(-85, Math.min(85, lat)) * Math.PI / 180;
  return [lon * Math.PI / 180, Math.log(Math.tan(Math.PI / 4 + r / 2))];
}
export function buildSvg(collection, { width = 6000, padding = 100 } = {}) {
  if (collection?.type !== "FeatureCollection" || !Array.isArray(collection.features)) {
    throw new Error("Expected a GeoJSON FeatureCollection");
  }
  const roads = collection.features.filter(f =>
    f?.properties?.highway && lineParts(f.geometry).length
  );
  if (!roads.length) throw new Error("No road LineString geometries found");
  const points = roads.flatMap(f => lineParts(f.geometry).flatMap(line => line.map(mercator)));
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const aspect = (maxX - minX) / Math.max(1e-12, maxY - minY);
  const height = Math.round((width - padding * 2) / aspect + padding * 2);
  const scale = Math.min((width - 2 * padding) / (maxX - minX), (height - 2 * padding) / (maxY - minY));
  const project = ([x, y]) => [padding + (x - minX) * scale, height - padding - (y - minY) * scale];
  const dFor = coords => coords.map((c, i) => {
    const [x,y] = project(mercator(c));
    return (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
  }).join(" ");
  const sorted = [...roads].sort((a,b) => widthFor(b.properties)-widthFor(a.properties));
  const paths = [];
  for (const f of sorted) {
    const p = f.properties || {};
    const w = widthFor(p) * scale * 0.0000085;
    const cls = ["motorway","trunk","primary","secondary"].includes(p.highway) ? "major" :
      ["tertiary","unclassified"].includes(p.highway) ? "collector" :
      ["footway","path","pedestrian","cycleway","steps"].includes(p.highway) ? "walk" : "local";
    const bridge = p.bridge && p.bridge !== "no";
    const tunnel = p.tunnel && p.tunnel !== "no";
    for (const line of lineParts(f.geometry)) {
      if (line.length < 2) continue;
      const d = dFor(line);
      paths.push({ d, w, cls, bridge, tunnel, oneway: ["yes","1","true"].includes(String(p.oneway).toLowerCase()), lanes: Number(p.lanes)||0 });
    }
  }
  const path = (p, stroke, sw, extra = "") =>
    `<path d="${p.d}" fill="none" stroke="${stroke}" stroke-width="${Math.max(0.7,sw).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  const layers = [];
  // One SVG drawing: soft ground shadows, raised sidewalk/curb rim, asphalt top surface.
  for (const p of paths) layers.push(path(p, "#8b887c", p.w + 8.5, 'opacity=".32" transform="translate(0 5.5)"'));
  for (const p of paths) layers.push(path(p, "#b8b5a8", p.w + 6.2));
  for (const p of paths) layers.push(path(p, "#e1ddce", p.w + 2.8));
  for (const p of paths) {
    const color = p.tunnel ? "#454b4d" : p.bridge ? "#515a5c" :
      p.cls === "major" ? "#50585a" : p.cls === "collector" ? "#62696a" :
      p.cls === "walk" ? "#c8c6ba" : "#707675";
    layers.push(path(p, color, p.w));
  }
  // Restrained lane dashes only on larger roads; all remain part of the same SVG image.
  for (const p of paths) if (p.cls === "major" && !p.oneway && p.w > 2.1) {
    layers.push(path(p, "#e9e5d8", Math.max(0.65, p.w * 0.035), 'stroke-dasharray="7 9" opacity=".82"'));
  }
  // OSM bridge/tunnel geometry is distinguished in the vector artwork itself.
  for (const p of paths) if (p.bridge) {
    layers.push(path(p, "#d0c8b7", p.w + 1.8, 'opacity=".9" transform="translate(0 -2.2)"'));
  }
  const title = "هندسهٔ واقعی شبکهٔ معابر شهر شاهرود — برگرفته از OpenStreetMap";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">
<title id="title">${esc(title)}</title>
<desc id="desc">یک تصویر وکتوری واحد از هندسهٔ معابر استخراج‌شدهٔ شاهرود. ساختمان‌ها، فروشگاه‌ها و نقاط خدماتی عمداً حذف شده‌اند. ضخامت برخی معابر بر اساس برچسب‌های عرض و تعداد خطوط و در غیر این صورت برآورد نقشه‌نگاری است.</desc>
<rect width="100%" height="100%" fill="#d9dfcf"/>
<g id="shahrud-road-network">${layers.join("\n")}</g>
<metadata>Source: OpenStreetMap contributors. © OpenStreetMap contributors. Road geometry is mapped source data; untagged widths are cartographic estimates. Buildings and POIs excluded.</metadata>
</svg>`;
}
async function main() {
  const input = process.argv[2] || "input/shahrud-roads.geojson";
  const output = process.argv[3] || "output/shahrud-city-base.svg";
  const data = JSON.parse(await fs.readFile(input, "utf8"));
  const svg = buildSvg(data);
  await fs.mkdir(new URL(".", `file://${process.cwd()}/${output}`).pathname, { recursive: true }).catch(() => {});
  await fs.writeFile(output, svg, "utf8");
  console.log(JSON.stringify({ output, roadFeatures: data.features.filter(f => f?.properties?.highway && lineParts(f.geometry).length).length, bytes: Buffer.byteLength(svg), width: 6000, height: Number(svg.match(/height="(\\d+)"/)?.[1]) || null }));
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });
